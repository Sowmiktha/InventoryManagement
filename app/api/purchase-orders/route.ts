import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";

class PurchaseOrderError extends Error {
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

function readText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string") {
    throw new PurchaseOrderError(`Please enter a valid ${label}`, 400);
  }

  const text = value.trim();
  if (!text) throw new PurchaseOrderError(`Please enter a ${label}`, 400);
  if (text.length > maxLength) {
    throw new PurchaseOrderError(`${label} is too long`, 400);
  }
  return text;
}

function optionalText(value: unknown, label: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new PurchaseOrderError(`Please enter a valid ${label}`, 400);
  }

  const text = value.trim();
  if (!text) return null;
  if (text.length > maxLength) {
    throw new PurchaseOrderError(`${label} is too long`, 400);
  }
  return text;
}

function optionalDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new PurchaseOrderError("Please enter a valid expected date", 400);
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new PurchaseOrderError("Please enter a valid expected date", 400);
  }
  return value;
}

type NewItem = { productId: number; quantity: number; unitCost: number };

function readItems(value: unknown): NewItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new PurchaseOrderError("Add at least one product to the order", 400);
  }
  if (value.length > 100) {
    throw new PurchaseOrderError("An order can contain at most 100 lines", 400);
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new PurchaseOrderError(`Line ${index + 1} is invalid`, 400);
    }

    const productId = Number(entry.productId);
    const quantity = Number(entry.quantity);
    const unitCost = entry.unitCost === undefined || entry.unitCost === "" ? 0 : Number(entry.unitCost);

    if (!Number.isInteger(productId) || productId <= 0) {
      throw new PurchaseOrderError(`Line ${index + 1}: choose a product`, 400);
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new PurchaseOrderError(
        `Line ${index + 1}: enter a whole quantity of at least 1`,
        400
      );
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new PurchaseOrderError(`Line ${index + 1}: enter a valid unit cost`, 400);
    }

    return { productId, quantity, unitCost };
  });
}

type OrderRow = {
  id: string;
  supplierName: string;
  status: string;
  expectedDate: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  receivedAt: string | null;
  totalUnits: number;
  totalCost: number;
  lineCount: number;
};

type ItemRow = {
  purchaseOrderId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
};

export async function GET(request: Request) {
  try {
    authorize(request, "products:read");

    const [orderResult, itemResult] = await Promise.all([
      pool.query<OrderRow>(`
        SELECT
          po.id,
          po.supplier_name AS "supplierName",
          po.status,
          po.expected_date::text AS "expectedDate",
          po.notes,
          po.created_by AS "createdBy",
          po.created_at AS "createdAt",
          po.received_at AS "receivedAt",
          COALESCE(SUM(poi.quantity), 0)::int AS "totalUnits",
          COALESCE(SUM(poi.quantity * poi.unit_cost), 0)::float8 AS "totalCost",
          COUNT(poi.id)::int AS "lineCount"
        FROM purchase_orders po
        LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
        GROUP BY po.id
        ORDER BY po.created_at DESC, po.id DESC
      `),
      pool.query<ItemRow>(`
        SELECT
          purchase_order_id AS "purchaseOrderId",
          product_id AS "productId",
          product_name AS "productName",
          quantity,
          unit_cost::float8 AS "unitCost"
        FROM purchase_order_items
        ORDER BY id
      `),
    ]);

    const itemsByOrder = new Map<number, ItemRow[]>();
    for (const item of itemResult.rows) {
      const orderId = Number(item.purchaseOrderId);
      const existing = itemsByOrder.get(orderId) ?? [];
      existing.push(item);
      itemsByOrder.set(orderId, existing);
    }

    return NextResponse.json(
      orderResult.rows.map((order) => ({
        ...order,
        id: Number(order.id),
        totalUnits: Number(order.totalUnits),
        totalCost: Number(order.totalCost),
        lineCount: Number(order.lineCount),
        items: (itemsByOrder.get(Number(order.id)) ?? []).map((item) => ({
          productId: Number(item.productId),
          productName: item.productName,
          quantity: Number(item.quantity),
          unitCost: Number(item.unitCost),
        })),
      }))
    );
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;

    console.error("Purchase order fetch error:", error);
    return NextResponse.json(
      { error: "Could not fetch purchase orders" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let user;
  try {
    user = authorize(request, "stock:write");
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    throw error;
  }

  let client: PoolClient | null = null;
  let transactionStarted = false;

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      throw new PurchaseOrderError("Invalid purchase order details", 400);
    }

    const supplierName = readText(body.supplierName, "supplier name", 150);
    const expectedDate = optionalDate(body.expectedDate);
    const notes = optionalText(body.notes, "notes", 500);
    const items = readItems(body.items);

    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const productResult = await client.query<{ id: string; name: string }>(
      `SELECT id, name
       FROM products
       WHERE id = ANY($1::bigint[]) AND is_active = TRUE`,
      [items.map((item) => item.productId)]
    );

    const productsById = new Map(
      productResult.rows.map((row) => [Number(row.id), row.name])
    );
    for (const item of items) {
      if (!productsById.has(item.productId)) {
        throw new PurchaseOrderError("One of the products no longer exists", 400);
      }
    }

    const orderResult = await client.query<{ id: string; createdAt: string }>(
      `INSERT INTO purchase_orders (supplier_name, status, expected_date, notes, created_by)
       VALUES ($1, 'ORDERED', $2, $3, $4)
       RETURNING id, created_at AS "createdAt"`,
      [supplierName, expectedDate, notes, user.name || user.email]
    );

    const orderId = Number(orderResult.rows[0].id);
    for (const item of items) {
      await client.query(
        `INSERT INTO purchase_order_items
           (purchase_order_id, product_id, product_name, quantity, unit_cost)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          orderId,
          item.productId,
          productsById.get(item.productId),
          item.quantity,
          item.unitCost,
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json(
      {
        id: orderId,
        supplierName,
        status: "ORDERED",
        expectedDate,
        notes,
        createdBy: user.name || user.email,
        createdAt: orderResult.rows[0].createdAt,
        totalUnits: items.reduce((sum, item) => sum + item.quantity, 0),
        totalCost: items.reduce(
          (sum, item) => sum + item.quantity * item.unitCost,
          0
        ),
        lineCount: items.length,
      },
      { status: 201 }
    );
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // The transaction may already have ended.
      }
    }

    if (error instanceof PurchaseOrderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("Purchase order create error:", error);
    return NextResponse.json(
      { error: "Could not create purchase order" },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}
