import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import { notifyStockChange } from "@/lib/integrations";

class ReceiveError extends Error {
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

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = authorize(request, "stock:write");
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    throw error;
  }

  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid purchase order" }, { status: 400 });
  }

  let client: PoolClient | null = null;
  let transactionStarted = false;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const orderResult = await client.query<{
      id: string;
      supplierName: string;
      status: string;
    }>(
      `SELECT id, supplier_name AS "supplierName", status
       FROM purchase_orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId]
    );

    const order = orderResult.rows[0];
    if (!order) {
      throw new ReceiveError("Purchase order not found", 404);
    }
    if (order.status !== "ORDERED") {
      throw new ReceiveError(
        `This purchase order is already ${order.status.toLowerCase()}`,
        400
      );
    }

    const itemResult = await client.query<{
      productId: string;
      productName: string;
      quantity: number;
    }>(
      `SELECT product_id AS "productId", product_name AS "productName", quantity
       FROM purchase_order_items
       WHERE purchase_order_id = $1
       ORDER BY id`,
      [orderId]
    );

    if (itemResult.rows.length === 0) {
      throw new ReceiveError("This purchase order has no items", 400);
    }

    const batchNumber = `PO-${orderId}`;

    for (const item of itemResult.rows) {
      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      await client.query(
        `UPDATE products SET quantity = quantity + $1 WHERE id = $2`,
        [quantity, productId]
      );

      await client.query(
        `INSERT INTO inventory_movements
           (product_id, movement_type, quantity, performed_by)
         VALUES ($1, 'ADD', $2, $3)`,
        [productId, quantity, user.name || user.email]
      );

      await client.query(
        `INSERT INTO product_batches
           (product_id, batch_number, supplier, quantity, initial_quantity)
         VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (product_id, batch_number) DO UPDATE
         SET quantity = product_batches.quantity + EXCLUDED.quantity,
             initial_quantity = product_batches.initial_quantity + EXCLUDED.quantity`,
        [productId, batchNumber, order.supplierName, quantity]
      );
    }

    const receivedResult = await client.query<{ receivedAt: string }>(
      `UPDATE purchase_orders
       SET status = 'RECEIVED', received_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING received_at AS "receivedAt"`,
      [orderId]
    );

    const stockResult = await client.query<{
      id: string;
      name: string;
      quantity: number;
    }>(
      `SELECT id, name, quantity
       FROM products
       WHERE id = ANY($1::bigint[])`,
      [itemResult.rows.map((item) => Number(item.productId))]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    for (const product of stockResult.rows) {
      void notifyStockChange(Number(product.id), product.name, Number(product.quantity));
    }

    return NextResponse.json({
      id: orderId,
      status: "RECEIVED",
      receivedAt: receivedResult.rows[0]?.receivedAt ?? null,
      unitsReceived: itemResult.rows.reduce(
        (sum, item) => sum + Number(item.quantity),
        0
      ),
      products: stockResult.rows.map((product) => ({
        id: Number(product.id),
        name: product.name,
        quantity: Number(product.quantity),
      })),
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // The transaction may already have ended.
      }
    }

    if (error instanceof ReceiveError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("Purchase order receive error:", error);
    return NextResponse.json(
      { error: "Could not receive purchase order" },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}
