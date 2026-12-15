import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { env } from "../config/env";

async function runSetup() {
  const connectionString = env.DATABASE_ADMIN_URL || env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Set DATABASE_ADMIN_URL or DATABASE_URL in server/.env before running db:setup"
    );
  }

  const schemaPath = path.resolve(__dirname, "../../../schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");

  const pool = new Pool({
    connectionString,
    ssl: !isLocal ? { rejectUnauthorized: false } : false,
  });

  try {
    await pool.query(schemaSql);
    console.log("Applied schema.sql successfully.");
  } finally {
    await pool.end();
  }
}

runSetup().catch((err) => {
  console.error("Failed to apply schema.sql:", err);
  process.exit(1);
});
