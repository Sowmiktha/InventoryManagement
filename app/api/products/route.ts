import { NextResponse } from "next/server";
import pool from "@/lib/db";

const PRODUCT_COLUMNS = `
  id,
  name,
  category,
  price,
  quantity,
  minimum_stock AS "minimumStock",
  barcode,
  created_at AS "createdAt"
`;

type ProductRow = Record<string, unknown>;

type EditableProduct = {
  name: string;
  category: string;
  price: number;
  minimumStock: number;
  barcode: string | null;
};

function normalizeProduct(product: ProductRow) {
  return {
    ...product,
    id: Number(product.id),
    price: Number(product.price),
  };
}

function hasField(input: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(input, key);
}

function readProductInput(input: Record<string, unknown>) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const category =
    typeof input.category === "string" ? input.category.trim() : "Other";
  const barcode =
    typeof input.barcode === "string" ? input.barcode.trim() : "";

  return {
    name,
    category,
    barcode,
    price: Number(input.price),
    quantity: Number(input.quantity),
    minimumStock: Number(input.minimumStock),
  };
}

function isValidProductInput(input: {
  name: string;
  category: string;
  barcode: string;
  price: number;
  quantity: number;
  minimumStock: number;
}) {
  return (
    Boolean(input.name) &&
    input.name.length <= 150 &&
    Boolean(input.category) &&
    input.category.length <= 100 &&
    input.barcode.length <= 100 &&
    Number.isFinite(input.price) &&
    input.price >= 0 &&
    Number.isInteger(input.quantity) &&
    input.quantity >= 0 &&
    Number.isInteger(input.minimumStock) &&
    input.minimumStock >= 0
  );
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

// GET: Retrieve all products
export async function GET() {
  try {
    const result = await pool.query<ProductRow>(`
      SELECT ${PRODUCT_COLUMNS}
      FROM products
      WHERE is_active = TRUE
      ORDER BY id DESC
    `);

    return NextResponse.json(result.rows.map(normalizeProduct));
  } catch (error) {
    console.error("Fetch products error:", error);

    return NextResponse.json(
      { error: "Could not fetch products" },
      { status: 500 }
    );
  }
}

// POST: Add a new product
export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Please enter valid product details" },
        { status: 400 }
      );
    }

    const input = readProductInput(body as Record<string, unknown>);
    if (!isValidProductInput(input)) {
      return NextResponse.json(
        { error: "Please enter valid product details" },
        { status: 400 }
      );
    }

    const result = await pool.query<ProductRow>(
      `INSERT INTO products
         (name, category, price, quantity, minimum_stock, barcode)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${PRODUCT_COLUMNS}`,
      [
        input.name,
        input.category,
        input.price,
        input.quantity,
        input.minimumStock,
        input.barcode || null,
      ]
    );

    return NextResponse.json(normalizeProduct(result.rows[0]), { status: 201 });
  } catch (error) {
    console.error("Create product error:", error);

    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "This barcode is already assigned to another product" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Could not create product" },
      { status: 500 }
    );
  }
}

async function updateProduct(request: Request, requireAllFields: boolean) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const editableFields: (keyof EditableProduct)[] = [
      "name",
      "category",
      "price",
      "minimumStock",
      "barcode",
    ];
    const hasUpdates = editableFields.some((field) => hasField(input, field));
    if (!hasUpdates) {
      return NextResponse.json(
        { error: "No product details were provided" },
        { status: 400 }
      );
    }

    if (
      requireAllFields &&
      editableFields.some((field) => !hasField(input, field))
    ) {
      return NextResponse.json(
        { error: "Please enter all product details" },
        { status: 400 }
      );
    }

    const existingResult = await pool.query<ProductRow>(
      `SELECT name, category, price, minimum_stock AS "minimumStock", barcode
       FROM products
       WHERE id = $1 AND is_active = TRUE`,
      [id]
    );

    if (existingResult.rowCount === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const existing = existingResult.rows[0];
    const next: EditableProduct = {
      name: typeof existing.name === "string" ? existing.name : "",
      category: typeof existing.category === "string" ? existing.category : "Other",
      price: Number(existing.price),
      minimumStock: Number(existing.minimumStock),
      barcode: typeof existing.barcode === "string" ? existing.barcode : null,
    };

    if (hasField(input, "name")) {
      if (typeof input.name !== "string" || !input.name.trim()) {
        return NextResponse.json(
          { error: "Please enter a valid product name" },
          { status: 400 }
        );
      }
      next.name = input.name.trim();
    }

    if (hasField(input, "category")) {
      if (typeof input.category !== "string" || !input.category.trim()) {
        return NextResponse.json(
          { error: "Please enter a valid category" },
          { status: 400 }
        );
      }
      next.category = input.category.trim();
    }

    if (hasField(input, "price")) {
      const price = Number(input.price);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json(
          { error: "Please enter a valid price" },
          { status: 400 }
        );
      }
      next.price = price;
    }

    if (hasField(input, "minimumStock")) {
      const minimumStock = Number(input.minimumStock);
      if (!Number.isInteger(minimumStock) || minimumStock < 0) {
        return NextResponse.json(
          { error: "Please enter a valid minimum stock" },
          { status: 400 }
        );
      }
      next.minimumStock = minimumStock;
    }

    if (hasField(input, "barcode")) {
      if (input.barcode !== null && typeof input.barcode !== "string") {
        return NextResponse.json(
          { error: "Please enter a valid barcode" },
          { status: 400 }
        );
      }
      const barcode =
        typeof input.barcode === "string" ? input.barcode.trim() : "";
      if (barcode.length > 100) {
        return NextResponse.json(
          { error: "Barcode is too long" },
          { status: 400 }
        );
      }
      next.barcode = barcode || null;
    }

    if (
      !next.name ||
      next.name.length > 150 ||
      !next.category ||
      next.category.length > 100
    ) {
      return NextResponse.json(
        { error: "Please enter valid product details" },
        { status: 400 }
      );
    }

    const result = await pool.query<ProductRow>(
      `UPDATE products
       SET name = $1,
           category = $2,
           price = $3,
           minimum_stock = $4,
           barcode = $5
       WHERE id = $6 AND is_active = TRUE
       RETURNING ${PRODUCT_COLUMNS}`,
      [
        next.name,
        next.category,
        next.price,
        next.minimumStock,
        next.barcode,
        id,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json(normalizeProduct(result.rows[0]));
  } catch (error) {
    console.error("Update product error:", error);

    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "This barcode is already assigned to another product" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Could not update product" },
      { status: 500 }
    );
  }
}

// PATCH: Update one or more editable product details
export async function PATCH(request: Request) {
  return updateProduct(request, false);
}

// PUT: Replace all editable product details
export async function PUT(request: Request) {
  return updateProduct(request, true);
}

export async function DELETE(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const id = Number((body as Record<string, unknown>).id);
    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const result = await pool.query<{ id: number; name: string }>(
      `UPDATE products
       SET is_active = FALSE
       WHERE id = $1 AND is_active = TRUE
       RETURNING id, name`,
      [id]
    );

    if (result.rowCount === 0) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }

    return Response.json({
      message: "Product removed successfully",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Delete product error:", error);

    return Response.json(
      { error: "Failed to remove product" },
      { status: 500 }
    );
  }
}
