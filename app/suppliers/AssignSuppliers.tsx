
"use client";

import { useEffect, useState } from "react";

type Supplier = {
  id: number;
  name: string;
  companyName: string | null;
};

type Product = {
  id: number;
  name: string;
  barcode: string | null;
  quantity: number;
  minimumStock: number;
  supplierId: number | null;
  supplierName: string | null;
};

export default function AssignSuppliers({
  suppliers,
  onAssigned,
}: {
  suppliers: Supplier[];
  onAssigned: () => Promise<void>;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [saving, setSaving] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadProducts() {
    try {
      const response = await fetch(
        "/api/products/supplier",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setProducts(data);

    } catch {
      setError("Could not load inventory products.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function assignSupplier(
    productId: number,
    value: string
  ) {
    if (saving !== null) return;

    setSaving(productId);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/products/supplier",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            productId,
            supplierId: value === "" ? null : Number(value),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setMessage(data.message);

      await Promise.all([
        loadProducts(),
        onAssigned(),
      ]);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not assign supplier."
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">

      <h2 className="text-2xl font-bold">
        Assign Suppliers to Products
      </h2>

      <p className="mb-5 mt-2 text-slate-500">
        Select a supplier for each inventory product.
        Changes are saved automatically.
      </p>

      {message && (
        <div className="mb-4 rounded-lg bg-green-100 p-3 text-green-700">
          {message}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">
          {error}
        </div>
      )}

      {suppliers.length === 0 && (
        <p className="mb-4 rounded-lg bg-amber-100 p-3 text-amber-800">
          Register a supplier before assigning products.
        </p>
      )}

      {loading ? (
        <p>Loading products...</p>
      ) : products.length === 0 ? (
        <p>No inventory products available.</p>
      ) : (
        <div className="overflow-x-auto">

          <table className="w-full text-left text-sm">

            <thead className="bg-slate-100">
              <tr>
                <th className="p-3">Product</th>
                <th className="p-3">Quantity</th>
                <th className="p-3">Minimum Stock</th>
                <th className="p-3">Status</th>
                <th className="p-3">Assigned Supplier</th>
              </tr>
            </thead>

            <tbody>

              {products.map((product) => (
                <tr
                  key={product.id}
                  className="border-b border-slate-200"
                >

                  <td className="p-3 font-medium">
                    {product.name}
                  </td>

                  <td className="p-3">
                    {product.quantity}
                  </td>

                  <td className="p-3">
                    {product.minimumStock}
                  </td>

                  <td className="p-3">
                    {product.quantity <= product.minimumStock ? (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">
                        Low Stock
                      </span>
                    ) : (
                      <span className="rounded-full bg-green-100 px-3 py-1 text-green-700">
                        In Stock
                      </span>
                    )}
                  </td>

                  <td className="p-3">

                    <select
                      aria-label={`Supplier for ${product.name}`}
                      value={product.supplierId ?? ""}
                      disabled={saving !== null}
                      onChange={(e) =>
                        assignSupplier(
                          product.id,
                          e.target.value
                        )
                      }
                      className="w-full min-w-48 rounded-lg border border-slate-300 bg-white p-2 text-slate-900 disabled:opacity-50"
                    >

                      <option value="">
                        No supplier assigned
                      </option>

                      {suppliers.map((supplier) => (
                        <option
                          key={supplier.id}
                          value={supplier.id}
                        >
                          {supplier.companyName
                            ? `${supplier.companyName} - ${supplier.name}`
                            : supplier.name}
                        </option>
                      ))}

                    </select>

                    {saving === product.id && (
                      <p className="mt-1 text-indigo-600">
                        Saving...
                      </p>
                    )}

                  </td>

                </tr>
              ))}

            </tbody>

          </table>

        </div>
      )}

    </section>
  );
}
