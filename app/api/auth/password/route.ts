import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  const user = getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to continue" }, { status: 401 });
  }

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      return NextResponse.json({ error: "Invalid password details" }, { status: 400 });
    }

    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!currentPassword || newPassword.length < 8) {
      return NextResponse.json(
        { error: "Enter your current password and a new password of at least 8 characters" },
        { status: 400 }
      );
    }

    const result = await pool.query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE id = $1 AND is_active = TRUE`,
      [user.id]
    );
    const row = result.rows[0];
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 401 }
      );
    }

    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      hashPassword(newPassword),
      user.id,
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Password change error:", error);
    return NextResponse.json(
      { error: "Could not change password" },
      { status: 500 }
    );
  }
}
