
import { NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET() {
  try {
    const result = await pool.query(`
      SELECT
        p.id AS "productId",
        p.name AS "productName",
        p.barcode,
        p.quantity,
        p.minimum_stock AS "minimumStock",

        CASE
          WHEN p.quantity = 0 THEN 'OUT_OF_STOCK'
          ELSE 'LOW_STOCK'
        END AS severity,

        GREATEST(
          p.minimum_stock * 2 - p.quantity,
          1
        ) AS "suggestedQuantity",

        s.id AS "supplierId",
        s.name AS "supplierName",
        s.company_name AS "companyName",
        s.email AS "supplierEmail",
        s.phone AS "supplierPhone"

      FROM products p

      LEFT JOIN suppliers s
        ON p.supplier_id = s.id
        AND s.is_active = TRUE

      WHERE p.is_active = TRUE
        AND p.quantity <= p.minimum_stock

      ORDER BY p.quantity ASC, p.name ASC
    `);

    return NextResponse.json({
      count: result.rows.length,
      notifications: result.rows,
    });

  } catch (error) {
    console.error("Notifications error:", error);

    return NextResponse.json(
      { error: "Could not fetch notifications" },
      { status: 500 }
    );
  }
}
