import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { env } from "../config/env";
import * as schema from "./schema";

if (!env.DATABASE_URL) {
  console.warn(
    "[db] DATABASE_URL is not set. Database queries will fail until configured in server/.env."
  );
}

const isLocalDb =
  env.DATABASE_URL.includes("localhost") ||
  env.DATABASE_URL.includes("127.0.0.1");

export const pool = new Pool({
  connectionString: env.DATABASE_URL || undefined,
  ssl: env.DATABASE_URL && !isLocalDb ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 30_000,
  keepAlive: true,
});

pool.on("error", (err) => {
  console.error("[db] Unexpected idle client error:", err.message);
});

pool.on("connect", (client) => {
  client.on("error", (err) => {
    console.error("[db] Client connection error:", err.message);
  });
});

export const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Runs a Drizzle transaction with PostgreSQL RLS session context (`app.user_id`)
 * scoped strictly to the current transaction via `set_config(..., true)`.
 */
export async function withUserTx<T>(
  userId: string,
  fn: (tx: DbTx) => Promise<T>
): Promise<T> {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured");
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}

export async function checkDbHealth(): Promise<boolean> {
  if (!env.DATABASE_URL) return false;
  await pool.query("SELECT 1");
  return true;
}
