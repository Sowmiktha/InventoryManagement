import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = {};

for (const fileName of [".env.local", ".env"]) {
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
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        value = value.slice(1, -1);
      }
    }
    env[key] = value;
  }
}

const pool = new pg.Pool({
  host: env.DB_HOST,
  port: Number(env.DB_PORT),
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

const commonPassword = env.SEED_USER_PASSWORD || "StockPilot@2026!";
const users = [
  {
    email: env.SEED_ADMIN_EMAIL || "admin@stockpilot.local",
    fullName: "StockPilot Admin",
    role: "ADMIN",
    password: env.SEED_ADMIN_PASSWORD || commonPassword,
  },
  {
    email: env.SEED_SUPERVISOR_EMAIL || "supervisor@stockpilot.local",
    fullName: "Store Supervisor",
    role: "SUPERVISOR",
    password: commonPassword,
  },
  {
    email: env.SEED_STAFF_EMAIL || "staff@stockpilot.local",
    fullName: "Store Staff",
    role: "STAFF",
    password: commonPassword,
  },
];

try {
  for (const user of users) {
    await pool.query(
      `INSERT INTO users (email, full_name, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role,
           is_active = TRUE`,
      [user.email, user.fullName, hashPassword(user.password), user.role]
    );
  }
  console.log(`Seeded ${users.length} users.`);
} finally {
  await pool.end();
}
