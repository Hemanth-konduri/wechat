import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./config/env";
import { pool } from "./db";
import { b2, digest } from "./services/b2";
import { prepareCloud, UploadBatch, usage } from "./services/cloudMedia";

async function migrate() {
  const { rows } = await pool.query(`
    SELECT id, 'media' AS kind FROM media_blobs b
    WHERE (expires_at IS NULL OR expires_at>now())
      AND NOT EXISTS(SELECT FROM breev_objects WHERE media_id=b.id)
    UNION ALL
    SELECT id,'letter' FROM little_letters l WHERE NOT cancelled
      AND EXISTS(SELECT FROM letter_attachments WHERE letter_id=l.id)
      AND NOT EXISTS(SELECT FROM breev_objects WHERE letter_id=l.id)`);
  let migrated = 0, missing = 0;
  for (const {id,kind} of rows) {
    const tx = await pool.connect();
    const batch = new UploadBatch();
    try {
      await tx.query("BEGIN");
      if (kind === "media") {
        const {rows:[blob]} = await tx.query(`
          SELECT * FROM media_blobs WHERE id=$1 AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE`, [id]);
        if (!blob || (await tx.query("SELECT 1 FROM breev_objects WHERE media_id=$1", [id])).rowCount) {
          await tx.query("ROLLBACK");
          continue;
        }
        if (blob.storage_path !== id + ".bin") throw new Error("Unexpected storage path");
        const file = path.join(env.MEDIA_STORAGE_DIR, blob.storage_path);
        const bytes = await readFile(file).catch(e => {
          if (e.code === "ENOENT") return null;
          throw e;
        });
        if (!bytes) {
          missing++;
          console.warn("Missing local source, reference unchanged:", blob.storage_path);
          await tx.query("ROLLBACK");
          continue;
        }
        if (bytes.length !== Number(blob.size_bytes) || !digest(bytes).equals(blob.ciphertext_sha256))
          throw new Error("Local file does not match database checksum");
        await batch.store(tx, { media:id }, [bytes], true);
        migrated++;
      } else {
        const letter = await tx.query("SELECT id FROM little_letters WHERE id=$1 AND NOT cancelled FOR UPDATE", [id]);
        if (!letter.rowCount || (await tx.query("SELECT 1 FROM breev_objects WHERE letter_id=$1",[id])).rowCount) {
          await tx.query("ROLLBACK");
          continue;
        }
        const files = await tx.query("SELECT payload FROM letter_attachments WHERE letter_id=$1 ORDER BY position", [id]);
        await batch.store(tx, { letter:id }, files.rows.map(f => f.payload), true);
        migrated += files.rows.length;
      }
      await batch.commit(tx);
    } catch (error) {
      await batch.rollback(tx);
      throw error;
    } finally { tx.release(); }
  }
  console.log({ migrated, missing });
}

async function main() {
  if (!b2) throw new Error("Configure B2 first");
  await b2.verifyPrivate();
  await prepareCloud();
  if (process.argv.includes("--migrate")) await migrate();
  if (process.argv.includes("--verify")) {
    const {rows} = await pool.query("SELECT * FROM breev_objects WHERE bucket=$1 AND (media_id IS NOT NULL OR letter_id IS NOT NULL)", [b2.config.bucket]);
    for (const row of rows) await b2.read(row);
    console.log({ verified: rows.length });
  }
  console.log(await usage());
}
main().catch(err => {
  console.error("Storage check failed:", err.name, err.code, err.$metadata?.httpStatusCode,
    err.constructor === Error ? err.message : "");
  process.exitCode = 1;
}).finally(async () => {
  b2?.client.destroy();
  await pool.end();
});
