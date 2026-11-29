import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { AuthError, authorize } from "@/lib/auth";
import {
  calculateForecasts,
  lowStockCount,
  type ForecastProduct,
  type ForecastSale,
} from "@/lib/forecast";

export async function GET(request: Request) {
  try {
    authorize(request, "products:read");

    const [productResult, salesResult] = await Promise.all([
      pool.query(`
        SELECT
          id,
          name,
          quantity,
          minimum_stock AS "minimumStock",
          reorder_point AS "reorderPoint",
          max_stock AS "maxStock",
          lead_time_days AS "leadTimeDays"
        FROM products
        WHERE is_active = TRUE
        ORDER BY name
      `),
      pool.query(`
        SELECT
          s.created_at AS "createdAt",
          si.product_id AS "productId",
          si.product_name AS "productName",
          si.quantity
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        WHERE s.created_at >= CURRENT_DATE - INTERVAL '30 days'
      `),
    ]);

    const products: ForecastProduct[] = productResult.rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      quantity: Number(row.quantity),
      minimumStock: Number(row.minimumStock),
      reorderPoint: Number(row.reorderPoint),
      maxStock: Number(row.maxStock),
      leadTimeDays: Number(row.leadTimeDays),
    }));

    const sales: ForecastSale[] = salesResult.rows.map((row) => ({
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      items: [
        {
          productId: Number(row.productId),
          productName: row.productName,
          quantity: Number(row.quantity),
        },
      ],
    }));

    const forecasts = calculateForecasts(products, sales);

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      lowStockCount: lowStockCount(forecasts),
      watchCount: forecasts.filter((item) => item.status === "WATCH").length,
      forecasts,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Alert forecast error:", error);
    return NextResponse.json(
      { error: "Could not build low-stock alerts" },
      { status: 500 }
    );
  }
}
