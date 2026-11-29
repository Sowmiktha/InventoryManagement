import { NextResponse } from "next/server";
import pool from "@/lib/db";
import {
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyPassword,
  type SessionUser,
} from "@/lib/auth";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: "Invalid login details" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Enter your email and password" },
      { status: 400 }
    );
  }

  try {
    const result = await pool.query<{
      id: string;
      email: string;
      full_name: string;
      password_hash: string;
      role: SessionUser["role"];
    }>(
      `SELECT id, email, full_name, password_hash, role
       FROM users
       WHERE is_active = TRUE AND lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const row = result.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const user: SessionUser = {
      id: Number(row.id),
      email: row.email,
      name: row.full_name,
      role: row.role,
    };

    await pool.query(`UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1`, [
      user.id,
    ]);

    const response = NextResponse.json({ user });
    response.cookies.set(
      SESSION_COOKIE,
      createSessionToken(user),
      sessionCookieOptions
    );
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Could not sign in" }, { status: 500 });
  }
}
