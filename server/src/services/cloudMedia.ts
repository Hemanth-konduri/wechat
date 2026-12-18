import type { PoolClient } from "pg";
import { pool } from "../db";
import { preparePostOffice } from "./postOffice";
import { b2, type StoredObject } from "./b2";

let ready: Promise<void> | undefined;
export function prepareCloud() {
  if (!b2) return Promise.resolve();
  return ready ??= (async () => {
    await preparePostOffice();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS breev_objects (
        object_key text PRIMARY KEY, bucket text NOT NULL, version_id text NOT NULL,
        byte_count integer NOT NULL CHECK(byte_count>0), digest bytea NOT NULL,
        media_id uuid UNIQUE REFERENCES media_blobs(id) ON DELETE SET NULL,
        letter_id uuid REFERENCES little_letters(id) ON DELETE SET NULL,
        position integer, UNIQUE(letter_id,position)
      );
      CREATE INDEX IF NOT EXISTS breev_orphans ON breev_objects(bucket)
        WHERE media_id IS NULL AND letter_id IS NULL;
    `);
  })().catch(err => { ready = undefined; throw err; });
}

export class StorageFull extends Error {
  constructor() { super("Media storage is full. Please contact support."); }
}

export async function usage(tx: Pick<PoolClient, "query"> = pool) {
  const { rows } = await tx.query(`SELECT count(*) AS objects, coalesce(sum(byte_count),0) AS bytes,
    count(*) FILTER (WHERE media_id IS NULL AND letter_id IS NULL) AS pending
    FROM breev_objects WHERE bucket=$1`, [b2!.config.bucket]);
  return { objects: Number(rows[0].objects), bytes: Number(rows[0].bytes),
    pendingDeletes: Number(rows[0].pending), limit: b2!.config.limit };
}

export function assertCapacity(used: number, added: number, limit: number) {
  if (used + added > limit) throw new StorageFull();
}

// Upload immutable, random object versions. Publish their references atomically
// with the message/letter and compensate on a confirmed transaction rollback.
export class UploadBatch {
  private staged: StoredObject[] = [];
  private committing = false;

  async store(tx: PoolClient, target: { media: string } | { letter: string }, files: Buffer[], verify = false) {
    if (!files.length) return;
    const cloud = b2!;
    const size = files.reduce((n, f) => n + f.length, 0);
    assertCapacity((await usage(tx)).bytes, size, cloud.config.limit);
    for (let i = 0; i < files.length; i += 4) {
      const results = await Promise.allSettled(files.slice(i, i + 4).map(async data => {
        const row = await cloud.put(data, "media" in target ? "media" : "letters");
        this.staged.push(row);
        if (verify) await cloud.read(row);
        return row;
      }));
      for (const [offset, result] of results.entries()) {
        if (result.status === "rejected") throw result.reason;
        const row = result.value;
        await tx.query(`INSERT INTO breev_objects
          (object_key,bucket,version_id,byte_count,digest,media_id,letter_id,position)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [
          row.object_key, cloud.config.bucket, row.version_id, row.byte_count, row.digest,
          "media" in target ? target.media : null, "letter" in target ? target.letter : null,
          "letter" in target ? i + offset : null,
        ]);
      }
    }
    // Serialize only the final check, so concurrent servers cannot exceed the cap.
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('breev-object-quota'))");
    assertCapacity((await usage(tx)).bytes, 0, cloud.config.limit);
  }

  async commit(tx: PoolClient) {
    this.committing = true;
    await tx.query("COMMIT");
    this.staged = [];
  }

  async rollback(tx: PoolClient) {
    await tx.query("ROLLBACK");
    for (const row of this.staged) {
      try {
        if (this.committing && (await tx.query("SELECT 1 FROM breev_objects WHERE object_key=$1", [row.object_key])).rowCount) continue;
        await b2!.remove(row);
      } catch {
        console.warn("Check uncommitted B2 object", row.object_key);
      }
    }
  }
}

export async function cloudMedia(id: string) {
  if (!b2) return null;
  await prepareCloud();
  const { rows } = await pool.query<StoredObject & {bucket:string}>(
    "SELECT * FROM breev_objects WHERE media_id=$1", [id]);
  if (rows[0] && rows[0].bucket !== b2.config.bucket) throw new Error("Wrong storage bucket");
  return rows[0] ?? null;
}

export async function readLetterFiles(tx: PoolClient, id: string): Promise<string[]> {
  const cloud = b2;
  if (cloud) {
    const { rows } = await tx.query<StoredObject & {bucket:string}>(
      "SELECT * FROM breev_objects WHERE letter_id=$1 ORDER BY position", [id]);
    if (rows.length) {
      const files: string[] = [];
      for (let i = 0; i < rows.length; i += 4) {
        files.push(...await Promise.all(rows.slice(i,i+4).map(async row => {
          if (row.bucket !== cloud.config.bucket) throw new Error("Wrong storage bucket");
          return (await cloud.read(row)).toString("base64");
        })));
      }
      return files;
    }
  }
  const files = await tx.query("SELECT payload FROM letter_attachments WHERE letter_id=$1 ORDER BY position", [id]);
  return files.rows.map(f => f.payload.toString("base64"));
}

let cleaning = false;
export async function purgeUnlinked() {
  if (!b2 || cleaning) return;
  cleaning = true;
  try {
    await prepareCloud();
    // FK cascades leave a durable deletion queue, including account removals.
    await pool.query(`UPDATE breev_objects o SET letter_id=NULL FROM little_letters l
      WHERE o.letter_id=l.id AND l.cancelled AND o.bucket=$1`, [b2.config.bucket]);
    const { rows } = await pool.query<StoredObject>(`SELECT * FROM breev_objects
      WHERE bucket=$1 AND media_id IS NULL AND letter_id IS NULL LIMIT 50`, [b2.config.bucket]);
    for (const row of rows) {
      await b2.remove(row);
      await pool.query("DELETE FROM breev_objects WHERE object_key=$1 AND version_id=$2", [row.object_key,row.version_id]);
    }
  } finally { cleaning = false; }
}
