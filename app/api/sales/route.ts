import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import { calculateGst, invoiceNumberForSale } from "@/lib/compliance";
import { notifyStockChange } from "@/lib/integrations";

type SaleItemInput = {
  productId: number;
  quantity: number;
  batchNumber: string | null;
  serialNumbers: string[];
};

type BatchAllocation = {
  batchId: number;
  batchNumber: string;
  quantity: number;
  serials: string[];
};

class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function optionalText(
  value: unknown,
  label: string,
  maxLength = 150
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new CheckoutError(`Please enter a valid ${label}`, 400);
  }

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new CheckoutError(`${label} is too long`, 400);
  }
  return trimmed;
}

function optionalTimestamp(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new CheckoutError(`Please enter a valid ${label}`, 400);
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    throw new CheckoutError(`Please enter a valid ${label}`, 400);
  }
  return date.toISOString();
}

function optionalDate(value: unknown, label: string): string | null {
  const text = optionalText(value, label, 10);
  if (!text) return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new CheckoutError(`Please enter a valid ${label}`, 400);
  }

  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new CheckoutError(`Please enter a valid ${label}`, 400);
  }

  return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function authFailure(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}

function readSerialNumbers(value: unknown, label: string): string[] {
  if (value === undefined || value === null || value === "") return [];

  if (!Array.isArray(value)) {
    throw new CheckoutError(`Please provide valid ${label}`, 400);
  }

  const serials = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  if (serials.length !== value.length || serials.some((item) => item.length > 150)) {
    throw new CheckoutError(`Please provide valid ${label}`, 400);
  }

  if (new Set(serials).size !== serials.length) {
    throw new CheckoutError(`${label} must be unique`, 400);
  }

  return serials;
}

async function allocateBatches(
  client: PoolClient,
  saleId: number,
  productId: number,
  quantity: number,
  batchNumber: string | null,
  serialNumbers: string[]
): Promise<BatchAllocation[]> {
  const conditions = [
    "product_id = $1",
    "quantity > 0",
    "(expiry_date IS NULL OR expiry_date >= CURRENT_DATE)",
  ];
  const params: unknown[] = [productId];

  if (batchNumber) {
    params.push(batchNumber);
    conditions.push(`batch_number = $${params.length}`);
  }

  const batchResult = await client.query<{
    id: string;
    batchNumber: string;
    quantity: string;
  }>(
    `SELECT id, batch_number AS "batchNumber", quantity
     FROM product_batches
     WHERE ${conditions.join(" AND ")}
     ORDER BY expiry_date ASC NULLS LAST, id ASC
     FOR UPDATE`,
    params
  );

  if (serialNumbers.length > 0 && batchResult.rows.length === 0) {
    throw new CheckoutError(
      "This product has no tracked batches for the supplied serial numbers",
      400
    );
  }

  if (batchResult.rows.length === 0) return [];

  let remaining = quantity;
  const allocations: BatchAllocation[] = [];

  for (const row of batchResult.rows) {
    if (remaining === 0) break;
    const available = Number(row.quantity);
    const take = Math.min(remaining, available);
    if (take <= 0) continue;

    await client.query(
      `UPDATE product_batches SET quantity = quantity - $1 WHERE id = $2`,
      [take, row.id]
    );
    allocations.push({
      batchId: Number(row.id),
      batchNumber: row.batchNumber,
      quantity: take,
      serials: [],
    });
    remaining -= take;
  }

  if (remaining > 0) {
    throw new CheckoutError(
      batchNumber
        ? `Not enough stock in batch ${batchNumber}. Only ${quantity - remaining} available.`
        : "Not enough tracked batch stock available",
      400
    );
  }

  if (serialNumbers.length > 0) {
    if (serialNumbers.length !== quantity) {
      throw new CheckoutError(
        "Provide one serial number for each unit being sold",
        400
      );
    }

    const serialResult = await client.query<{
      id: string;
      batchId: string;
      serialNumber: string;
    }>(
      `SELECT id, batch_id AS "batchId", serial_number AS "serialNumber"
       FROM product_serials
       WHERE product_id = $1
         AND status = 'IN_STOCK'
         AND serial_number = ANY($2::text[])
       FOR UPDATE`,
      [productId, serialNumbers]
    );

    if (serialResult.rows.length !== serialNumbers.length) {
      throw new CheckoutError(
        "One or more serial numbers are invalid or already sold",
        400
      );
    }

    const allocatedBatchIds = new Set(allocations.map((item) => item.batchId));
    const serialsByBatch = new Map<number, string[]>();

    for (const row of serialResult.rows) {
      const batchId = Number(row.batchId);
      if (!allocatedBatchIds.has(batchId)) {
        throw new CheckoutError(
          "A serial number belongs to a batch that was not selected",
          400
        );
      }
      serialsByBatch.set(batchId, [
        ...(serialsByBatch.get(batchId) ?? []),
        row.serialNumber,
      ]);
    }

    for (const allocation of allocations) {
      allocation.serials = serialsByBatch.get(allocation.batchId) ?? [];
    }

    await client.query(
      `UPDATE product_serials
       SET status = 'SOLD', sold_sale_id = $1
       WHERE id = ANY($2::bigint[])`,
      [saleId, serialResult.rows.map((row) => row.id)]
    );
  }

  return allocations;
}

export async function GET(request: Request) {
  const denied = authFailure(
    (() => {
      try {
        authorize(request, "sales:read");
        return null;
      } catch (error) {
        return error;
      }
    })()
  );
  if (denied) return denied;

  try {
    const result = await pool.query(`
      WITH recent_sales AS (
        SELECT
          id, total_amount, payment_method, created_at,
          order_date, customer, ship_date, created_by, bank_account,
          invoice_number, gstin, gst_rate, taxable_amount,
          cgst, sgst, igst, eway_bill_number, place_of_supply, invoice_date
        FROM sales
        ORDER BY created_at DESC NULLS LAST, id DESC
        LIMIT 50
      )
      SELECT
        s.id,
        s.total_amount AS "totalAmount",
        s.payment_method AS "paymentMethod",
        s.created_at AS "createdAt",
        s.order_date AS "orderDate",
        s.customer,
        s.ship_date::text AS "shipDate",
        s.created_by AS "createdBy",
        s.bank_account AS "bankAccount",
        s.invoice_number AS "invoiceNumber",
        s.gstin,
        s.gst_rate AS "gstRate",
        s.taxable_amount AS "taxableAmount",
        s.cgst,
        s.sgst,
        s.igst,
        s.eway_bill_number AS "ewayBillNumber",
        s.place_of_supply AS "placeOfSupply",
        s.invoice_date::text AS "invoiceDate",
        si.id AS "saleItemId",
        si.product_name AS "productName",
        si.quantity,
        si.price_at_sale AS "priceAtSale",
        si.subtotal
      FROM recent_sales s
      LEFT JOIN sale_items si ON si.sale_id = s.id
      ORDER BY s.created_at DESC NULLS LAST, s.id DESC, si.id
    `);

    type SaleItemRow = {
      saleItemId: number;
      productName: string;
      quantity: number;
      priceAtSale: number;
      subtotal: number;
      batches: {
        batchNumber: string;
        quantity: number;
        serialNumbers: string[];
        expiryDate: string | null;
      }[];
    };

    type SaleRow = {
      id: number;
      [key: string]: unknown;
      items: SaleItemRow[];
    };

    const sales: SaleRow[] = [];
    const salesById = new Map<number, SaleRow>();

    for (const row of result.rows) {
      let sale: SaleRow | undefined = salesById.get(Number(row.id));
      if (!sale) {
        const created: SaleRow = { ...row, id: Number(row.id), items: [] };
        salesById.set(created.id, created);
        sales.push(created);
        sale = created;
      }
      if (!sale || row.productName === null) continue;

      sale.items.push({
        saleItemId: Number(row.saleItemId),
        productName: row.productName,
        quantity: Number(row.quantity),
        priceAtSale: Number(row.priceAtSale),
        subtotal: Number(row.subtotal),
        batches: [],
      });
    }

    const saleItemIds = sales.flatMap((sale) =>
      sale.items.map((item) => item.saleItemId)
    );
    const itemsById = new Map(
      sales.flatMap((sale) => sale.items.map((item) => [item.saleItemId, item] as const))
    );

    if (saleItemIds.length > 0) {
      const batchResult = await pool.query(
        `SELECT
           sib.sale_item_id AS "saleItemId",
           pb.batch_number AS "batchNumber",
           pb.expiry_date::text AS "expiryDate",
           sib.quantity,
           sib.serial_numbers AS "serialNumbers"
         FROM sale_item_batches sib
         JOIN product_batches pb ON pb.id = sib.batch_id
         WHERE sib.sale_item_id = ANY($1::bigint[])
         ORDER BY pb.batch_number`,
        [saleItemIds]
      );

      for (const row of batchResult.rows) {
        itemsById.get(Number(row.saleItemId))?.batches.push({
          batchNumber: row.batchNumber,
          quantity: Number(row.quantity),
          serialNumbers: Array.isArray(row.serialNumbers) ? row.serialNumbers : [],
          expiryDate: row.expiryDate,
        });
      }
    }

    return NextResponse.json(
      sales.map((sale) => ({
        ...sale,
        items: sale.items.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          priceAtSale: item.priceAtSale,
          subtotal: item.subtotal,
          batches: item.batches,
        })),
      }))
    );
  } catch (error) {
    console.error("Fetch sales error:", error);
    return NextResponse.json(
      { error: "Could not fetch sales history" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let user;
  try {
    user = authorize(request, "sales:write");
  } catch (error) {
    const denied = authFailure(error);
    if (denied) return denied;
    throw error;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: "Invalid sale details" }, { status: 400 });
  }

  const paymentMethod = body.paymentMethod;
  if (
    paymentMethod !== "CASH" &&
    paymentMethod !== "UPI" &&
    paymentMethod !== "CARD"
  ) {
    return NextResponse.json(
      { error: "Choose Cash, UPI or Card as the payment method" },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: "Add at least one product to the sale" },
      { status: 400 }
    );
  }

  const items: SaleItemInput[] = [];
  const seenProductIds = new Set<number>();

  try {
    for (const value of body.items) {
      if (!isRecord(value)) {
        throw new CheckoutError("Invalid product in sale", 400);
      }

      const productId = Number(value.productId);
      const quantity = Number(value.quantity);

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        seenProductIds.has(productId)
      ) {
        throw new CheckoutError(
          "Each product must have a unique ID and a valid quantity",
          400
        );
      }

      seenProductIds.add(productId);
      items.push({
        productId,
        quantity,
        batchNumber: optionalText(value.batchNumber, "batch number", 100),
        serialNumbers: readSerialNumbers(value.serialNumbers, "serial numbers"),
      });
    }
  } catch (error) {
    if (error instanceof CheckoutError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  let client: PoolClient | null = null;
  let transactionStarted = false;

  try {
    const orderDate = optionalTimestamp(body.orderDate, "order date");
    const customer = optionalText(body.customer, "customer");
    const shipDate = optionalDate(body.shipDate, "ship date");
    const createdBy = optionalText(body.createdBy, "created by") || user.name;
    const bankAccount = optionalText(body.bankAccount, "bank account");
    const invoiceNumberInput = optionalText(body.invoiceNumber, "invoice number", 50);
    const gstinInput = optionalText(body.gstin, "GSTIN", 20)?.toUpperCase() ?? null;
    const ewayBillNumber = optionalText(body.ewayBillNumber, "e-way bill number", 50);
    const placeOfSupply = optionalText(body.placeOfSupply, "place of supply", 100)?.toUpperCase() ?? null;
    const invoiceDate = optionalDate(body.invoiceDate, "invoice date");

    if (gstinInput && !/^[0-9]{2}[A-Z0-9]{1,20}$/.test(gstinInput)) {
      throw new CheckoutError("Please enter a valid GSTIN", 400);
    }

    const rawGstRate = body.gstRate === undefined || body.gstRate === null || body.gstRate === ""
      ? 0
      : Number(body.gstRate);
    if (!Number.isFinite(rawGstRate) || rawGstRate < 0 || rawGstRate > 100) {
      throw new CheckoutError("Please enter a valid GST rate", 400);
    }

    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const productIds = items.map((item) => item.productId).sort((a, b) => a - b);
    const productResult = await client.query<{
      id: number;
      name: string;
      price: string;
      quantity: number;
      costPrice: string | null;
    }>(
      `SELECT id, name, price::text AS price, quantity, cost_price::text AS "costPrice"
       FROM products
       WHERE id = ANY($1::int[]) AND is_active = TRUE
       ORDER BY id
       FOR UPDATE`,
      [productIds]
    );

    if (productResult.rows.length !== items.length) {
      throw new CheckoutError("One or more products could not be found", 404);
    }

    const productsById = new Map(
      productResult.rows.map((product) => {
        const id = Number(product.id);
        return [id, { ...product, id }] as const;
      })
    );

    for (const item of items) {
      const product = productsById.get(item.productId);
      if (!product) {
        throw new CheckoutError("One or more products could not be found", 404);
      }
      if (product.quantity < item.quantity) {
        throw new CheckoutError(
          `Insufficient stock for ${product.name}. Only ${product.quantity} available.`,
          409
        );
      }
    }

    const saleResult = await client.query<{
      id: number;
      createdAt: Date | null;
    }>(
      `INSERT INTO sales
         (total_amount, payment_method, order_date, customer, ship_date, created_by, bank_account,
          invoice_number, gstin, gst_rate, eway_bill_number, place_of_supply, invoice_date)
       VALUES (0, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id, created_at AS "createdAt"`,
      [
        paymentMethod,
        orderDate,
        customer,
        shipDate,
        createdBy,
        bankAccount,
        invoiceNumberInput,
        gstinInput,
        rawGstRate,
        ewayBillNumber,
        placeOfSupply,
        invoiceDate,
      ]
    );
    const sale = {
      id: Number(saleResult.rows[0].id),
      createdAt: saleResult.rows[0].createdAt,
    };

    const saleItems: {
      productName: string;
      quantity: number;
      priceAtSale: number;
      costAtSale: number | null;
      subtotal: number;
      batches: {
        batchNumber: string;
        quantity: number;
        serialNumbers: string[];
        expiryDate: string | null;
      }[];
    }[] = [];
    const changedProducts: { id: number; name: string; quantity: number }[] = [];

    for (const item of items) {
      const product = productsById.get(item.productId)!;

      const saleItemResult = await client.query<{
        id: number;
        productName: string;
        quantity: number;
        priceAtSale: string;
        costAtSale: string | null;
        subtotal: string;
      }>(
        `INSERT INTO sale_items
           (sale_id, product_id, product_name, quantity, price_at_sale, cost_at_sale, subtotal)
         VALUES ($1, $2, $3, $4::integer, $5::numeric, $6::numeric, ($5::numeric * $4::integer))
         RETURNING
           id,
           product_name AS "productName",
           quantity,
           price_at_sale AS "priceAtSale",
           cost_at_sale AS "costAtSale",
           subtotal`,
        [
          sale.id,
          product.id,
          product.name,
          item.quantity,
          product.price,
          product.costPrice ?? null,
        ]
      );
      const saleItem = saleItemResult.rows[0];

      const allocations = await allocateBatches(
        client,
        sale.id,
        product.id,
        item.quantity,
        item.batchNumber,
        item.serialNumbers
      );

      if (saleItem.id) {
        for (const allocation of allocations) {
          await client.query(
            `INSERT INTO sale_item_batches (sale_item_id, batch_id, quantity, serial_numbers)
             VALUES ($1, $2, $3, $4::text[])`,
            [
              saleItem.id,
              allocation.batchId,
              allocation.quantity,
              allocation.serials,
            ]
          );
        }
      }

      saleItems.push({
        productName: saleItem.productName,
        quantity: Number(saleItem.quantity),
        priceAtSale: Number(saleItem.priceAtSale),
        costAtSale:
          saleItem.costAtSale === null || saleItem.costAtSale === undefined
            ? null
            : Number(saleItem.costAtSale),
        subtotal: Number(saleItem.subtotal),
        batches: allocations.map((allocation) => ({
          batchNumber: allocation.batchNumber,
          quantity: allocation.quantity,
          serialNumbers: allocation.serials,
          expiryDate: null,
        })),
      });

      const newQuantity = product.quantity - item.quantity;
      await client.query(`UPDATE products SET quantity = $1 WHERE id = $2`, [
        newQuantity,
        product.id,
      ]);

      await client.query(
        `INSERT INTO inventory_movements
           (product_id, movement_type, quantity, sale_id, performed_by)
         VALUES ($1, 'REMOVE', $2, $3, $4)`,
        [product.id, item.quantity, sale.id, user.email]
      );

      changedProducts.push({ id: product.id, name: product.name, quantity: newQuantity });
    }

    const totalResult = await client.query<{ totalAmount: string }>(
      `SELECT COALESCE(SUM(subtotal), 0)::text AS "totalAmount"
       FROM sale_items WHERE sale_id = $1`,
      [sale.id]
    );
    const totalAmount = Number(totalResult.rows[0].totalAmount);
    const gst = calculateGst(totalAmount, rawGstRate, placeOfSupply);
    const invoiceNumber =
      invoiceNumberInput || invoiceNumberForSale(sale.id, new Date(invoiceDate || Date.now()));

    await client.query(
      `UPDATE sales
       SET total_amount = $1::numeric,
           invoice_number = $2,
           taxable_amount = $3::numeric,
           cgst = $4::numeric,
           sgst = $5::numeric,
           igst = $6::numeric
       WHERE id = $7`,
      [
        totalAmount,
        invoiceNumber,
        gst.taxableAmount,
        gst.cgst,
        gst.sgst,
        gst.igst,
        sale.id,
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    void Promise.all(
      changedProducts.map((product) =>
        notifyStockChange(product.id, product.name, product.quantity)
      )
    );

    return NextResponse.json(
      {
        sale: {
          id: sale.id,
          totalAmount,
          paymentMethod,
          createdAt: sale.createdAt,
          orderDate,
          customer,
          shipDate,
          createdBy,
          bankAccount,
          invoiceNumber,
          gstin: gstinInput,
          gstRate: rawGstRate,
          taxableAmount: gst.taxableAmount,
          cgst: gst.cgst,
          sgst: gst.sgst,
          igst: gst.igst,
          ewayBillNumber,
          placeOfSupply,
          invoiceDate,
          items: saleItems,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Sale rollback error:", rollbackError);
      }
    }

    if (error instanceof CheckoutError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("Complete sale error:", error);
    return NextResponse.json(
      { error: "Could not complete the sale" },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}
