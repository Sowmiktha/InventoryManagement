import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import { notifyStockChange } from "@/lib/integrations";

class BatchError extends Error {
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

function optionalText(value: unknown, label: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new BatchError(`Please enter a valid ${label}`, 400);
  const text = value.trim();
  if (!text) return null;
  if (text.length > maxLength) throw new BatchError(`${label} is too long`, 400);
  return text;
}

function optionalDate(value: unknown, label: string): string | null {
  const text = optionalText(value, label, 10);
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new BatchError(`Please enter a valid ${label}`, 400);
  }

  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BatchError(`Please enter a valid ${label}`, 400);
  }
  return text;
}

function readSerialNumbers(value: unknown): string[] {
  if (value === undefined || value === null || value === "") return [];
  if (!Array.isArray(value)) throw new BatchError("Please enter valid serial numbers", 400);

  const serials = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  if (serials.length !== value.length || serials.some((item) => item.length > 150)) {
    throw new BatchError("Please enter valid serial numbers", 400);
  }
  if (new Set(serials).size !== serials.length) {
    throw new BatchError("Serial numbers must be unique", 400);
  }
  return serials;
}

function expiryStatus(expiryDate: string | null): "EXPIRED" | "EXPIRING" | "OK" {
  if (!expiryDate) return "OK";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(`${expiryDate}T00:00:00`);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);

  if (days < 0) return "EXPIRED";
  if (days <= 30) return "EXPIRING";
  return "OK";
}

export async function GET(request: Request) {
  try {
    authorize(request, "batches:read");

    const result = await pool.query(`
      SELECT
        pb.id,
        pb.product_id AS "productId",
        p.name AS "productName",
        p.barcode,
        pb.batch_number AS "batchNumber",
        pb.expiry_date::text AS "expiryDate",
        pb.received_date::text AS "receivedDate",
        pb.supplier,
        pb.quantity,
        pb.initial_quantity AS "initialQuantity",
        pb.created_at AS "createdAt"
      FROM product_batches pb
      JOIN products p ON p.id = pb.product_id
      ORDER BY pb.expiry_date ASC NULLS LAST, pb.id DESC
    `);

    const serialResult = await pool.query(`
      SELECT id, batch_id AS "batchId", serial_number AS "serialNumber", status
      FROM product_serials
      ORDER BY id
    `);

    const serialsByBatch = new Map<number, { serialNumber: string; status: string }[]>();
    for (const row of serialResult.rows) {
      const batchId = Number(row.batchId);
      serialsByBatch.set(batchId, [
        ...(serialsByBatch.get(batchId) ?? []),
        { serialNumber: row.serialNumber, status: row.status },
      ]);
    }

    return NextResponse.json(
      result.rows.map((row) => {
        const expiryDate = row.expiryDate;
        return {
          ...row,
          id: Number(row.id),
          productId: Number(row.productId),
          quantity: Number(row.quantity),
          initialQuantity: Number(row.initialQuantity),
          expiryStatus: expiryStatus(expiryDate),
          serials: serialsByBatch.get(Number(row.id)) ?? [],
        };
      })
    );
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    console.error("Batch fetch error:", error);
    return NextResponse.json(
      { error: "Could not fetch batches" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let user;
  try {
    user = authorize(request, "batches:write");
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    throw error;
  }

  let client: PoolClient | null = null;
  let transactionStarted = false;

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new BatchError("Invalid batch details", 400);

    const barcode = optionalText(body.barcode, "barcode", 100);
    const productIdInput = body.productId === undefined || body.productId === null || body.productId === ""
      ? null
      : Number(body.productId);

    if (!barcode && (!Number.isInteger(productIdInput) || Number(productIdInput) <= 0)) {
      throw new BatchError("Choose a product or scan its barcode", 400);
    }

    const batchNumber = optionalText(body.batchNumber, "batch number", 100);
    if (!batchNumber) throw new BatchError("Enter a batch number", 400);

    const expiryDate = optionalDate(body.expiryDate, "expiry date");
    const receivedDate = optionalDate(body.receivedDate, "received date");
    const supplier = optionalText(body.supplier, "supplier", 150);
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new BatchError("Enter a whole quantity of at least 1", 400);
    }

    const serialNumbers = readSerialNumbers(body.serialNumbers);
    if (serialNumbers.length > 0 && serialNumbers.length !== quantity) {
      throw new BatchError("Provide one serial number for each unit received", 400);
    }

    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const productResult = await client.query<{
      id: number;
      name: string;
      barcode: string;
    }>(
      `SELECT id, name, barcode
       FROM products
       WHERE is_active = TRUE AND ($1::text IS NOT NULL AND barcode = $1 OR id = $2)
       ORDER BY id
       LIMIT 1
       FOR UPDATE`,
      [barcode, productIdInput]
    );

    const product = productResult.rows[0];
    if (!product) throw new BatchError("Product not found", 404);

    const batchResult = await client.query<{ id: number }>(
      `INSERT INTO product_batches
         (product_id, batch_number, expiry_date, received_date, supplier, quantity, initial_quantity)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $6)
       RETURNING id`,
      [product.id, batchNumber, expiryDate, receivedDate, supplier, quantity]
    );

    const batchId = Number(batchResult.rows[0].id);
    for (const serial of serialNumbers) {
      await client.query(
        `INSERT INTO product_serials (batch_id, product_id, serial_number)
         VALUES ($1, $2, $3)`,
        [batchId, product.id, serial]
      );
    }

    await client.query(`UPDATE products SET quantity = quantity + $1 WHERE id = $2`, [
      quantity,
      product.id,
    ]);

    const quantityResult = await client.query<{ quantity: number }>(
      `SELECT quantity FROM products WHERE id = $1`,
      [product.id]
    );

    await client.query(
      `INSERT INTO inventory_movements
         (product_id, movement_type, quantity, performed_by)
       VALUES ($1, 'ADD', $2, $3)`,
      [product.id, quantity, user.email]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    void notifyStockChange(
      product.id,
      product.name,
      Number(quantityResult.rows[0].quantity)
    );

    return NextResponse.json(
      {
        id: batchId,
        productId: Number(product.id),
        productName: product.name,
        batchNumber,
        quantity,
        serialNumbers,
        expiryStatus: expiryStatus(expiryDate),
      },
      { status: 201 }
    );
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Transaction already closed.
      }
    }

    if (error instanceof BatchError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return NextResponse.json(
        { error: "That batch or serial number already exists" },
        { status: 409 }
      );
    }

    console.error("Create batch error:", error);
    return NextResponse.json({ error: "Could not receive batch" }, { status: 500 });
  } finally {
    client?.release();
  }
}
