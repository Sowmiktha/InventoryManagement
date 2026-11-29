import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import { buildInvoiceExport } from "@/lib/compliance";
import { normalizeSales } from "@/lib/format";

export async function GET(request: Request) {
  try {
    authorize(request, "sales:read");

    const url = new URL(request.url);
    const id = Number(url.searchParams.get("id"));
    const format = (url.searchParams.get("format") || "csv").toLowerCase();

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid sale ID" }, { status: 400 });
    }
    if (format !== "csv" && format !== "json") {
      return NextResponse.json({ error: "Choose csv or json format" }, { status: 400 });
    }

    const result = await pool.query(`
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
      FROM sales s
      LEFT JOIN sale_items si ON si.sale_id = s.id
      WHERE s.id = $1
      ORDER BY si.id`,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    const saleItemIds = result.rows
      .filter((row) => row.saleItemId !== null)
      .map((row) => Number(row.saleItemId));
    let batchesByItem = new Map<number, unknown[]>();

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
      batchesByItem = new Map();
      for (const row of batchResult.rows) {
        const key = Number(row.saleItemId);
        batchesByItem.set(key, [
          ...(batchesByItem.get(key) ?? []),
          {
            batchNumber: row.batchNumber,
            quantity: Number(row.quantity),
            serialNumbers: Array.isArray(row.serialNumbers) ? row.serialNumbers : [],
            expiryDate: row.expiryDate,
          },
        ]);
      }
    }

    const normalized = normalizeSales([
      {
        ...result.rows[0],
        items: result.rows
          .filter((row) => row.saleItemId !== null)
          .map((row) => ({
            productName: row.productName,
            quantity: Number(row.quantity),
            priceAtSale: Number(row.priceAtSale),
            subtotal: Number(row.subtotal),
            batches: batchesByItem.get(Number(row.saleItemId)) ?? [],
          })),
      },
    ])[0];

    if (!normalized) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    const exported = buildInvoiceExport(normalized);
    const body = format === "json" ? exported.json : exported.csv;
    const fileName = format === "json" ? exported.fileName.replace(/\.csv$/, ".json") : exported.fileName;

    return new NextResponse(body, {
      headers: {
        "Content-Type": format === "json" ? "application/json" : "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Invoice export error:", error);
    return NextResponse.json(
      { error: "Could not export invoice" },
      { status: 500 }
    );
  }
}
