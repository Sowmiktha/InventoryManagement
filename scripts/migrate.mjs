import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFiles = [".env.local", ".env"];

function loadEnvFiles() {
  for (const fileName of envFiles) {
    const filePath = path.join(projectRoot, fileName);
    if (!fs.existsSync(filePath)) continue;

    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const separator = trimmed.indexOf("=");
      if (separator < 1) continue;

      const key = trimmed.slice(0, separator).trim();
      let value = trimmed.slice(separator + 1).trim();

      if (value.length >= 2) {
        const first = value[0];
        const last = value[value.length - 1];
        if (
          (first === '"' && last === '"') ||
          (first === "'" && last === "'")
        ) {
          value = value.slice(1, -1);
        }
      }

      if (!process.env[key]) process.env[key] = value;
    }
  }
}

loadEnvFiles();

function sslConfig(databaseUrl, flag) {
  if (flag === "true" || flag === "1") return { rejectUnauthorized: false };
  if (!databaseUrl) return undefined;

  try {
    return new URL(databaseUrl).searchParams.get("sslmode") === "require"
      ? { rejectUnauthorized: false }
      : undefined;
  } catch {
    return undefined;
  }
}

function poolConfig() {
  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig(process.env.DATABASE_URL, process.env.DB_SSL),
    };
  }

  const required = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`Missing database environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }

  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: sslConfig(undefined, process.env.DB_SSL),
  };
}

const pool = new pg.Pool(poolConfig());

async function migrate() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('stockpilot_schema_migrations'))"
    );
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const appliedResult = await client.query(
      "SELECT name FROM schema_migrations"
    );
    const applied = new Set(appliedResult.rows.map((row) => row.name));

    const migrationsDir = path.join(projectRoot, "db", "migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    let count = 0;
    for (const file of files) {
      if (applied.has(file)) continue;

      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
        file,
      ]);
      count += 1;
    }

    await client.query("COMMIT");
    console.log(
      count === 0
        ? "No pending migrations."
        : `Applied ${count} migration${count === 1 ? "" : "s"}.`
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error(
    `Migration failed: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
});
