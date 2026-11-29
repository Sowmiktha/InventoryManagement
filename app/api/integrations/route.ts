import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";

const KINDS = ["STOREFRONT", "MARKETPLACE", "POS", "COURIER", "ACCOUNTING"] as const;
type IntegrationKind = (typeof KINDS)[number];

class IntegrationError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function authFailure(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, label: string, maxLength: number, required: boolean): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new IntegrationError(`Enter a ${label}`, 400);
    return null;
  }
  if (typeof value !== "string") throw new IntegrationError(`Invalid ${label}`, 400);
  const text = value.trim();
  if (!text) {
    if (required) throw new IntegrationError(`Enter a ${label}`, 400);
    return null;
  }
  if (text.length > maxLength) throw new IntegrationError(`${label} is too long`, 400);
  return text;
}

function readWebhook(value: unknown): string | null {
  const text = readText(value, "webhook URL", 2000, false);
  if (!text) return null;

  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("unsupported protocol");
    }
  } catch {
    throw new IntegrationError("Webhook URL must be a valid http(s) URL", 400);
  }
  return text;
}

function readKind(value: unknown, required: boolean): IntegrationKind | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new IntegrationError("Choose an integration type", 400);
    return null;
  }
  if (typeof value !== "string" || !KINDS.includes(value as IntegrationKind)) {
    throw new IntegrationError("Choose a valid integration type", 400);
  }
  return value as IntegrationKind;
}

export async function GET(request: Request) {
  try {
    authorize(request, "integrations:write");

    const result = await pool.query(`
      SELECT
        id,
        name,
        kind,
        webhook_url AS "webhookUrl",
        api_key_hint AS "apiKeyHint",
        enabled,
        status,
        last_sync_at AS "lastSyncAt",
        created_at AS "createdAt"
      FROM integrations
      ORDER BY kind, name
    `);

    return NextResponse.json(
      result.rows.map((row) => ({ ...row, id: Number(row.id) }))
    );
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    console.error("Integrations fetch error:", error);
    return NextResponse.json(
      { error: "Could not load integrations" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    authorize(request, "integrations:write");
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new IntegrationError("Invalid integration details", 400);

    const name = readText(body.name, "name", 150, true)!;
    const kind = readKind(body.kind, true)!;
    const webhookUrl = readWebhook(body.webhookUrl);
    const apiKeyHint = readText(body.apiKeyHint, "API key hint", 100, false);
    const enabled = body.enabled === true;

    const result = await pool.query<{ id: number }>(
      `INSERT INTO integrations (name, kind, webhook_url, api_key_hint, enabled, status)
       VALUES ($1, $2, $3, $4, $5, 'CONFIGURED')
       RETURNING id`,
      [name, kind, webhookUrl, apiKeyHint, enabled]
    );

    return NextResponse.json({ id: Number(result.rows[0].id) }, { status: 201 });
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    if (error instanceof IntegrationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return NextResponse.json(
        { error: "An integration with that name already exists" },
        { status: 409 }
      );
    }
    console.error("Create integration error:", error);
    return NextResponse.json(
      { error: "Could not save integration" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    authorize(request, "integrations:write");
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new IntegrationError("Invalid integration details", 400);

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new IntegrationError("Invalid integration ID", 400);
    }

    const updates: string[] = [];
    const values: unknown[] = [id];

    function add(field: string, value: unknown) {
      values.push(value);
      updates.push(`${field} = $${values.length}`);
    }

    if (body.name !== undefined) add("name", readText(body.name, "name", 150, true));
    if (body.kind !== undefined) add("kind", readKind(body.kind, true));
    if (body.webhookUrl !== undefined) add("webhook_url", readWebhook(body.webhookUrl));
    if (body.apiKeyHint !== undefined) add("api_key_hint", readText(body.apiKeyHint, "API key hint", 100, false));
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") throw new IntegrationError("Invalid enabled state", 400);
      add("enabled", body.enabled);
    }
    if (body.status !== undefined) {
      const status = readText(body.status, "status", 20, true)!;
      if (!["CONFIGURED", "ACTIVE", "PAUSED", "ERROR"].includes(status)) {
        throw new IntegrationError("Invalid status", 400);
      }
      add("status", status);
    }

    if (updates.length === 0) throw new IntegrationError("Nothing to update", 400);
    updates.push("updated_at = CURRENT_TIMESTAMP");

    const result = await pool.query(
      `UPDATE integrations SET ${updates.join(", ")} WHERE id = $1`,
      values
    );
    if (result.rowCount === 0) throw new IntegrationError("Integration not found", 404);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    if (error instanceof IntegrationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Update integration error:", error);
    return NextResponse.json(
      { error: "Could not update integration" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    authorize(request, "integrations:write");
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new IntegrationError("Invalid integration ID", 400);
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) throw new IntegrationError("Invalid integration ID", 400);

    await pool.query(`DELETE FROM integrations WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    if (error instanceof IntegrationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Delete integration error:", error);
    return NextResponse.json(
      { error: "Could not delete integration" },
      { status: 500 }
    );
  }
}
