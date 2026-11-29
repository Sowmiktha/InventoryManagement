import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";

type SaleItemRow = {
  saleItemId: number;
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
};

type SaleRow = Record<string, unknown> & { id: number; items: SaleItemRow[] };

export async function GET(request: Request) {
  try {
    authorize(request, "sales:read");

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
        si.cost_at_sale AS "costAtSale",
        si.subtotal
      FROM sales s
      LEFT JOIN sale_items si ON si.sale_id = s.id
      ORDER BY s.created_at DESC NULLS LAST, s.id DESC, si.id
    `);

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
        costAtSale:
          row.costAtSale === null || row.costAtSale === undefined
            ? null
            : Number(row.costAtSale),
        subtotal: Number(row.subtotal),
        batches: [],
      });
    }

    const saleItemIds = sales.flatMap((sale) =>
      sale.items.map((item) => item.saleItemId)
    );
    const itemsById = new Map(
      sales.flatMap((sale) =>
        sale.items.map((item) => [item.saleItemId, item] as const)
      )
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
          costAtSale: item.costAtSale,
          subtotal: item.subtotal,
          batches: item.batches,
        })),
      }))
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Sales history error:", error);
    return NextResponse.json(
      { error: "Could not fetch sales history" },
      { status: 500 }
    );
  }
}
