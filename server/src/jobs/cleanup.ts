import { purgeUnlinked } from "../services/cloudMedia";
import { Pool } from "pg";
import { lt } from "drizzle-orm";
import { env } from "../config/env";
import { db } from "../db";
import { emailOtps, mediaBlobs, stories } from "../db/schema";
import { mediaStorage } from "../services/storage";

let adminPool: Pool | null = null;

function getAdminPool(): Pool | null {
  if (!env.DATABASE_ADMIN_URL) return null;
  if (!adminPool) {
    const isLocal =
      env.DATABASE_ADMIN_URL.includes("localhost") ||
      env.DATABASE_ADMIN_URL.includes("127.0.0.1");
    adminPool = new Pool({
      connectionString: env.DATABASE_ADMIN_URL,
      ssl: !isLocal ? { rejectUnauthorized: false } : false,
      max: 4,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 30_000,
      keepAlive: true,
    });
    adminPool.on("error", (err) => {
      console.error("[cleanup] Admin pool error:", err.message);
    });
  }
  return adminPool;
}

export async function runMinuteCleanup(): Promise<void> {
  if (!env.DATABASE_URL) return;
  const now = new Date();

  try {
    await db.delete(stories).where(lt(stories.expiresAt, now));

    const expiredMedia = await db
      .delete(mediaBlobs)
      .where(lt(mediaBlobs.expiresAt, now))
      .returning({ storagePath: mediaBlobs.storagePath });

    for (const row of expiredMedia) {
      await mediaStorage.deleteBlob(row.storagePath).catch((err) => {
        console.error("Failed to delete expired media file:", err);
      });
    }

    await purgeUnlinked().catch(() => console.warn("B2 cleanup deferred until next tick"));
    const admin = getAdminPool();
    if (admin) {
      await admin.query("DELETE FROM messages WHERE expires_at < now()");
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("Minute cleanup job skipped (transient DB error):", msg);
  }
}

export async function runHourlyCleanup(): Promise<void> {
  if (env.DATABASE_URL) {
    try {
      const otpCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await db.delete(emailOtps).where(lt(emailOtps.createdAt, otpCutoff));
    } catch (err) {
      console.error("OTP cleanup error:", err);
    }
  }

  const admin = getAdminPool();
  if (!admin) return;

  try {
    await admin.query(
      "DELETE FROM sessions WHERE expires_at < now() OR revoked_at < now() - interval '30 days'"
    );
  } catch (err) {
    console.error("Hourly cleanup job error:", err);
  }
}

export function startCleanupJobs(): () => void {
  const minuteTimer = setInterval(() => {
    void runMinuteCleanup();
  }, 60 * 1000);
  minuteTimer.unref();

  const hourlyTimer = setInterval(() => {
    void runHourlyCleanup();
  }, 60 * 60 * 1000);
  hourlyTimer.unref();

  return () => {
    clearInterval(minuteTimer);
    clearInterval(hourlyTimer);
  };
}
