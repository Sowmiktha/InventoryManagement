import { Pool } from "pg";

function shouldUseSsl(): boolean {
  if (process.env.DB_SSL === "true" || process.env.DB_SSL === "1") return true;

  if (process.env.DATABASE_URL) {
    try {
      const url = new URL(process.env.DATABASE_URL);
      return url.searchParams.get("sslmode") === "require";
    } catch {
      return false;
    }
  }

  return false;
}

const ssl = shouldUseSsl() ? { rejectUnauthorized: false } : undefined;

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl })
  : new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl,
    });

export default pool;
