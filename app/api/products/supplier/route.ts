
import { NextResponse } from "next/server";
import pool from "@/lib/db";

// GET: Retrieve products and their assigned suppliers
export async function GET() {
  try {
    const result = await pool.query(`
      SELECT
        p.id,
        p.name,
        p.barcode,
        p.quantity,
        p.minimum_stock AS "minimumStock",
        p.supplier_id AS "supplierId",
        s.name AS "supplierName",
        s.company_name AS "companyName"
      FROM products p
      LEFT JOIN suppliers s
        ON p.supplier_id = s.id
        AND s.is_active = TRUE
      WHERE p.is_active = TRUE
      ORDER BY p.name ASC
    `);

    return NextResponse.json(result.rows);

  } catch (error) {
    console.error("Fetch product suppliers error:", error);

    return NextResponse.json(
      { error: "Could not fetch product suppliers" },
      { status: 500 }
    );
  }
}

// PATCH: Assign or remove a supplier
export async function PATCH(request: Request) {
  try {
    const body = await request.json();

    const productId = body.productId;
    const supplierId = body.supplierId;

    if (
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      (
        supplierId !== null &&
        (
          !Number.isSafeInteger(supplierId) ||
          supplierId <= 0
        )
      )
    ) {
      return NextResponse.json(
        { error: "Invalid product or supplier ID" },
        { status: 400 }
      );
    }

    if (supplierId !== null) {
      const supplier = await pool.query(
        `SELECT id FROM suppliers
         WHERE id = $1 AND is_active = TRUE`,
        [supplierId]
      );

      if (supplier.rowCount === 0) {
        return NextResponse.json(
          { error: "Supplier not found" },
          { status: 404 }
        );
      }
    }

    const result = await pool.query(
      `UPDATE products
       SET supplier_id = $1
       WHERE id = $2 AND is_active = TRUE
       RETURNING
         id,
         name,
         supplier_id AS "supplierId"`,
      [supplierId, productId]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message:
        supplierId === null
          ? "Supplier removed successfully"
          : "Supplier assigned successfully",
      product: result.rows[0],
    });

  } catch (error) {
    console.error("Assign supplier error:", error);

    return NextResponse.json(
      { error: "Could not assign supplier" },
      { status: 500 }
    );
  }
}
