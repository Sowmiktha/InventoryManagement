
import { NextResponse } from "next/server";
import pool from "@/lib/db";

// GET: Retrieve all active suppliers
export async function GET() {
  try {
    const result = await pool.query(`
      SELECT
        s.id,
        s.name,
        s.company_name AS "companyName",
        s.phone,
        s.email,
        s.address,
        s.created_at AS "createdAt",
        (
          SELECT COUNT(*)::int
          FROM products p
          WHERE p.supplier_id = s.id
          AND p.is_active = TRUE
        ) AS "productCount"
      FROM suppliers s
      WHERE s.is_active = TRUE
      ORDER BY s.id DESC
    `);

    return NextResponse.json(result.rows);

  } catch (error) {
    console.error("Fetch suppliers error:", error);

    return NextResponse.json(
      { error: "Could not fetch suppliers" },
      { status: 500 }
    );
  }
}

// POST: Register a new supplier
export async function POST(request: Request) {
  try {
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const companyName = String(body.companyName ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const email = String(body.email ?? "").trim();
    const address = String(body.address ?? "").trim();

    if (
      !name ||
      name.length > 150 ||
      companyName.length > 150 ||
      phone.length > 20 ||
      email.length > 150 ||
      address.length > 2000 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      return NextResponse.json(
        { error: "Please enter valid supplier details" },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `INSERT INTO suppliers
        (name, company_name, phone, email, address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
         id,
         name,
         company_name AS "companyName",
         phone,
         email,
         address,
         created_at AS "createdAt"`,
      [
        name,
        companyName || null,
        phone || null,
        email || null,
        address || null,
      ]
    );

    return NextResponse.json(
      result.rows[0],
      { status: 201 }
    );

  } catch (error) {
    console.error("Create supplier error:", error);

    return NextResponse.json(
      { error: "Could not register supplier" },
      { status: 500 }
    );
  }
}
