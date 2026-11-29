import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authorize, hashPassword, type Role } from "@/lib/auth";
import { AuthError } from "@/lib/auth";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRole(value: unknown): value is Role {
  return value === "STAFF" || value === "SUPERVISOR" || value === "ADMIN";
}

export async function GET(request: Request) {
  try {
    authorize(request, "users:read");

    const result = await pool.query(
      `SELECT id, email, full_name, role, is_active, created_at, last_login_at
       FROM users
       ORDER BY role, email`
    );

    return NextResponse.json(
      result.rows.map((row) => ({
        id: Number(row.id),
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        isActive: row.is_active,
        lastLoginAt: row.last_login_at,
      }))
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Users fetch error:", error);
    return NextResponse.json({ error: "Could not load users" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    authorize(request, "users:write");
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json({ error: "Invalid user details" }, { status: 400 });
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role;

    if (!/^\S+@\S+\.\S+$/.test(email) || !fullName || password.length < 8 || !isRole(role)) {
      return NextResponse.json(
        { error: "Provide a valid email, name, role and password of at least 8 characters" },
        { status: 400 }
      );
    }

    const result = await pool.query<{ id: string }>(
      `INSERT INTO users (email, full_name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [email, fullName, hashPassword(password), role]
    );

    return NextResponse.json({ id: Number(result.rows[0].id) }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message.includes("duplicate key")) {
      return NextResponse.json({ error: "That email is already in use" }, { status: 409 });
    }
    console.error("Create user error:", error);
    return NextResponse.json({ error: "Could not create user" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    authorize(request, "users:write");
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json({ error: "Invalid user details" }, { status: 400 });
    }

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    const updates: string[] = [];
    const values: unknown[] = [id];

    if (body.role !== undefined) {
      if (!isRole(body.role)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      values.push(body.role);
      updates.push(`role = $${values.length}`);
    }

    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json({ error: "Invalid active state" }, { status: 400 });
      }
      values.push(body.isActive);
      updates.push(`is_active = $${values.length}`);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    await pool.query(`UPDATE users SET ${updates.join(", ")} WHERE id = $1`, values);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Update user error:", error);
    return NextResponse.json({ error: "Could not update user" }, { status: 500 });
  }
}
