import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import { notifyStockChange } from "@/lib/integrations";

type BatchAllocation = {
  batchId: number;
  batchNumber: string;
  quantity: number;
};

class InventoryError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly extra?: Record<string, unknown>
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

function readStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function readDate(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InventoryError(`Please enter a valid ${label}`, 400);
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new InventoryError(`Please enter a valid ${label}`, 400);
  }
  return value;
}

async function allocateBatchStock(
  client: PoolClient,
  productId: number,
  quantity: number,
  batchNumber?: string
): Promise<BatchAllocation[]> {
  const params: unknown[] = [productId];
  let batchFilter = "";

  if (batchNumber) {
    params.push(batchNumber);
    batchFilter = "AND batch_number = $2";
  }

  const result = await client.query<{
    id: string;
    batch_number: string;
    quantity: number;
  }>(
    `SELECT id, batch_number, quantity
     FROM product_batches
     WHERE product_id = $1
       AND quantity > 0
       AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
       ${batchFilter}
     ORDER BY expiry_date ASC NULLS LAST, id ASC
     FOR UPDATE`,
    params
  );

  let remaining = quantity;
  const allocations: BatchAllocation[] = [];

  for (const row of result.rows) {
    if (remaining === 0) break;
    const take = Math.min(remaining, Number(row.quantity));
    if (take <= 0) continue;

    await client.query(
      `UPDATE product_batches SET quantity = quantity - $1 WHERE id = $2`,
      [take, row.id]
    );
    allocations.push({
      batchId: Number(row.id),
      batchNumber: row.batch_number,
      quantity: take,
    });
    remaining -= take;
  }

  if (remaining > 0) {
    throw new InventoryError(
      batchNumber
        ? `Not enough stock in batch ${batchNumber}`
        : "Not enough tracked batch stock available",
      400,
      { available: quantity - remaining }
    );
  }

  return allocations;
}

// POST: Add or remove stock using a barcode
export async function POST(request: Request) {
  let user;
  try {
    user = authorize(request, "stock:write");
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    throw error;
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const barcode = typeof body.barcode === "string" ? body.barcode.trim() : "";
    const productId =
      body.productId === undefined || body.productId === null
        ? null
        : Number(body.productId);
    const movementType = body.movementType;
    const quantity = Number(body.quantity);

    if (
      (!barcode && productId === null) ||
      barcode.length > 100 ||
      (productId !== null &&
        (!Number.isInteger(productId) || productId <= 0)) ||
      (movementType !== "ADD" && movementType !== "REMOVE") ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      throw new InventoryError("Invalid product, movement type or quantity", 400);
    }

    const batchNumber =
      typeof body.batchNumber === "string" ? body.batchNumber.trim() : "";
    if (batchNumber.length > 100) {
      throw new InventoryError("Batch number is too long", 400);
    }

    const expiryDate = readDate(body.expiryDate, "expiry date");
    const supplier =
      typeof body.supplier === "string" ? body.supplier.trim().slice(0, 150) : null;
    const serialNumbers = readStrings(body.serialNumbers);
    if (serialNumbers.some((serial) => serial.length > 150)) {
      throw new InventoryError("A serial number is too long", 400);
    }
    if (movementType === "ADD" && serialNumbers.length > 0 && !batchNumber) {
      throw new InventoryError(
        "Enter a batch number when adding serial numbers",
        400
      );
    }

    await client.query("BEGIN");
    transactionStarted = true;

    const productResult = await client.query<{
      id: number;
      name: string;
      barcode: string;
      quantity: number;
    }>(
      `SELECT id, name, barcode, quantity
       FROM products
       WHERE ${productId !== null ? "id = $1" : "barcode = $1"}
       FOR UPDATE`,
      [productId ?? barcode]
    );

    if (productResult.rows.length === 0) {
      throw new InventoryError(
        productId !== null
          ? "Product not found"
          : "No product found with this barcode",
        404
      );
    }

    const product = productResult.rows[0];
    const currentQuantity = Number(product.quantity);
    const newQuantity =
      movementType === "ADD"
        ? currentQuantity + quantity
        : currentQuantity - quantity;

    if (newQuantity < 0) {
      throw new InventoryError("Insufficient stock", 400, {
        available: currentQuantity,
      });
    }

    if (movementType === "ADD" && batchNumber) {
      const batchResult = await client.query<{ id: string }>(
        `INSERT INTO product_batches
           (product_id, batch_number, expiry_date, supplier, quantity, initial_quantity)
         VALUES ($1, $2, $3, $4, $5, $5)
         ON CONFLICT (product_id, batch_number) DO UPDATE
         SET expiry_date = COALESCE(EXCLUDED.expiry_date, product_batches.expiry_date),
             supplier = COALESCE(EXCLUDED.supplier, product_batches.supplier),
             quantity = product_batches.quantity + EXCLUDED.quantity,
             initial_quantity = product_batches.initial_quantity + EXCLUDED.quantity
         RETURNING id`,
        [product.id, batchNumber, expiryDate, supplier, quantity]
      );

      const batchId = Number(batchResult.rows[0].id);
      for (const serial of serialNumbers) {
        await client.query(
          `INSERT INTO product_serials (batch_id, product_id, serial_number)
           VALUES ($1, $2, $3)`,
          [batchId, product.id, serial]
        );
      }
    }

    if (movementType === "REMOVE") {
      const hasTrackedStock = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM product_batches
         WHERE product_id = $1 AND quantity > 0`,
        [product.id]
      );

      if (Number(hasTrackedStock.rows[0].count) > 0) {
        await allocateBatchStock(client, product.id, quantity, batchNumber || undefined);
      } else if (serialNumbers.length > 0) {
        throw new InventoryError("No tracked batch stock for the supplied serial numbers", 400);
      }
    }

    await client.query(`UPDATE products SET quantity = $1 WHERE id = $2`, [
      newQuantity,
      product.id,
    ]);

    await client.query(
      `INSERT INTO inventory_movements
       (product_id, movement_type, quantity, performed_by)
       VALUES ($1, $2, $3, $4)`,
      [product.id, movementType, quantity, user.email]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    void notifyStockChange(product.id, product.name, newQuantity);

    return NextResponse.json({
      message: "Stock updated successfully",
      product: product.name,
      barcode: product.barcode,
      movementType,
      previousQuantity: currentQuantity,
      changedBy: quantity,
      newQuantity,
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // The transaction may already have ended.
      }
    }

    if (error instanceof InventoryError) {
      return NextResponse.json(
        { error: error.message, ...(error.extra ?? {}) },
        { status: error.status }
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return NextResponse.json(
        { error: "That serial number already exists" },
        { status: 409 }
      );
    }

    console.error("Inventory update error:", error);
    return NextResponse.json({ error: "Could not update inventory" }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function GET(request: Request) {
  try {
    authorize(request, "products:read");

    const result = await pool.query(`
      SELECT
        im.id,
        p.name AS "productName",
        p.barcode,
        im.movement_type AS "movementType",
        im.quantity,
        im.performed_by AS "performedBy",
        im.created_at AS "createdAt"
      FROM inventory_movements im
      JOIN products p ON p.id = im.product_id
      ORDER BY im.created_at DESC, im.id DESC
    `);

    return NextResponse.json(result.rows);
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;

    console.error("History fetch error:", error);
    return NextResponse.json(
      { error: "Could not fetch inventory history" },
      { status: 500 }
    );
  }
}
