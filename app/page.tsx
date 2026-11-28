
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Restock from "./Restock";
import BarcodeScanner from "./BarcodeScanner";
import BarcodeUpload from "./BarcodeUpload";

type Product = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  minimumStock: number;
  price: number;
  barcode: string | null;
};
type Movement = {
  id: number;
  productName: string;
  barcode: string;
  movementType: "ADD" | "REMOVE";
  quantity: number;
  createdAt: string;
};
export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<Movement[]>([]);
const [historyLoading, setHistoryLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showProductScanner, setShowProductScanner] =
  useState(false);
  const handleProductScan = useCallback((code: string) => {
  setBarcode(code);
}, []);

const closeProductScanner = useCallback(() => {
  setShowProductScanner(false);
}, []);
  const [editingProduct, setEditingProduct] =
  useState<Product | null>(null);

const [editName, setEditName] = useState("");
const [editCategory, setEditCategory] = useState("");
const [editPrice, setEditPrice] = useState("");
const [editMinimum, setEditMinimum] = useState("");
const [editSaving, setEditSaving] = useState(false);
const [editError, setEditError] = useState("");

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [quantity, setQuantity] = useState("10");
  const [minimum, setMinimum] = useState("5");
  const [price, setPrice] = useState("100");
  const [barcode, setBarcode] = useState("");

  // Load products from PostgreSQL
  const loadProducts = useCallback(async () => {
    try {
      setError("");

      const response = await fetch("/api/products");

      if (!response.ok) {
        throw new Error("Failed to fetch products");
      }

      const data = await response.json();
      setProducts(data);
    } catch (err) {
      console.error(err);
      setError("Could not load products from database.");
    } finally {
      setLoading(false);
    }
  }, []);
  const loadHistory = useCallback(async () => {
  try {
    const response = await fetch("/api/inventory");

    if (!response.ok) {
      throw new Error("Could not fetch history");
    }

    const data = await response.json();
    setHistory(data);
  } catch (error) {
    console.error(error);
  } finally {
    setHistoryLoading(false);
  }
}, []);
  

  useEffect(() => {
  void loadProducts();
  void loadHistory();
}, [loadProducts, loadHistory]);
  // Add a new product to PostgreSQL
  async function addProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          category,
          quantity: Number(quantity),
          minimumStock: Number(minimum),
          price: Number(price),
          barcode: barcode.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not add product");
      }

      await loadProducts();

      setName("");
      setCategory("Electronics");
      setQuantity("10");
      setMinimum("5");
      setPrice("100");
      setBarcode("");
      setShowForm(false);

      setMessage("Product added successfully!");
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Could not save product."
      );
    } finally {
      setSaving(false);
    }
  }

async function deleteProduct(id: number, name: string) {
  const confirmed = window.confirm(
    `Are you sure you want to delete ${name}?`
  );

  if (!confirmed) return;

  try {
    setError("");
    setMessage("");

    const response = await fetch("/api/products", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not delete product");
    }

    setProducts((previousProducts) =>
      previousProducts.filter((product) => product.id !== id)
    );

    setMessage(`${name} deleted successfully!`);
  } catch (err) {
    console.error(err);
    setError(
      err instanceof Error
        ? err.message
        : "Could not delete product."
    );
  }
}


function openEditForm(p: Product) {
  setEditingProduct(p);
  setEditName(p.name);
  setEditCategory(p.category);
  setEditPrice(String(p.price));
  setEditMinimum(String(p.minimumStock));
  setEditError("");
  setMessage("");
}

async function updateProduct(
  e: FormEvent<HTMLFormElement>
) {
  e.preventDefault();

  if (!editingProduct || editSaving) return;

  setEditSaving(true);
  setEditError("");

  try {
    const response = await fetch("/api/products", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: editingProduct.id,
        name: editName,
        category: editCategory,
        price: Number(editPrice),
        minimumStock: Number(editMinimum),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Could not update product"
      );
    }

    setProducts((previous) =>
      previous.map((p) =>
        p.id === editingProduct.id
          ? data.product
          : p
      )
    );

    setEditingProduct(null);
    setMessage("Product updated successfully!");

    await loadProducts();

  } catch (err) {
    setEditError(
      err instanceof Error
        ? err.message
        : "Could not update product."
    );
  } finally {
    setEditSaving(false);
  }
}


  const lowStock = products.filter(
    (p) => p.quantity <= p.minimumStock
  ).length;

  const totalUnits = products.reduce(
    (sum, p) => sum + p.quantity,
    0
  );

  const filteredProducts = products.filter((p) =>
    `${p.name} ${p.category} ${p.barcode ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white px-6 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-600 p-3 text-white">
              📦
            </div>

            <div>
              <h1 className="text-xl font-bold">StockPilot</h1>
              <p className="text-sm text-slate-500">
                Inventory Management System
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-2 text-sm font-medium">
            <Link
              href="/"
              className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-700"
            >
              Inventory
            </Link>
            <Link
              href="/sales"
              className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100"
            >
              New sale
            </Link>

<Link
  href="/sales-history"
  className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
>
  Sales History
</Link>
<Link
  href="/suppliers"
  className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100"
>
  Suppliers
</Link>

<Link
  href="/notifications"
  className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100"
>
  Notifications
</Link>

          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div>
          <h2 className="text-3xl font-bold">Dashboard</h2>
          <p className="mt-2 text-slate-500">
            Monitor your inventory at a glance.
          </p>
        </div>

        {/* Dashboard cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total products" value={products.length} />

          <StatCard label="Total units" value={totalUnits} />

          <StatCard label="Low-stock items" value={lowStock} />
        </div>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold">Inventory</h3>
              <p className="text-sm text-slate-500">
                View stock levels and manage your products.
              </p>
            </div>

            <button
              onClick={() => {
                setShowForm(!showForm);
                setError("");
                setMessage("");
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700"
            >
              {showForm ? "Cancel" : "+ Add product"}
            </button>
          </div>

          {/* Error and success messages */}
          {error && (
            <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {message && (
            <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
              {message}
            </p>
          )}

{editingProduct && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

    <form
      onSubmit={updateProduct}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-title"
      className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
    >

      <h2 id="edit-title" className="text-2xl font-bold">
        Edit Product
      </h2>

      <p className="text-sm text-slate-500">
        Update the existing product details.
      </p>

      <label className="block text-sm font-medium">
        Product Name

        <input
          required
          maxLength={150}
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          className="mt-1 w-full rounded-lg border p-3"
        />
      </label>

      <label className="block text-sm font-medium">
        Barcode

        <input
          value={editingProduct.barcode || ""}
          readOnly
          className="mt-1 w-full rounded-lg border bg-slate-100 p-3"
        />
      </label>

      <label className="block text-sm font-medium">
        Category

        <input
          required
          maxLength={100}
          value={editCategory}
          onChange={(e) =>
            setEditCategory(e.target.value)
          }
          className="mt-1 w-full rounded-lg border p-3"
        />
      </label>

      <label className="block text-sm font-medium">
        Price (₹)

        <input
          required
          type="number"
          min="0"
          step="0.01"
          value={editPrice}
          onChange={(e) => setEditPrice(e.target.value)}
          className="mt-1 w-full rounded-lg border p-3"
        />
      </label>

      <label className="block text-sm font-medium">
        Minimum Stock

        <input
          required
          type="number"
          min="0"
          max="2147483647"
          step="1"
          value={editMinimum}
          onChange={(e) =>
            setEditMinimum(e.target.value)
          }
          className="mt-1 w-full rounded-lg border p-3"
        />
      </label>

      <div className="rounded-lg bg-slate-100 p-3">

        <p className="font-medium">
          Current stock: {editingProduct.quantity} units
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Stock quantity is managed through sales
          and automatic restocking.
        </p>

      </div>

      {editError && (
        <p className="rounded-lg bg-red-100 p-3 text-red-700">
          {editError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">

        <button
          type="button"
          disabled={editSaving}
          onClick={() => setEditingProduct(null)}
          className="rounded-lg border p-3 hover:bg-slate-100"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={editSaving}
          className="rounded-lg bg-indigo-600 p-3 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {editSaving ? "Saving..." : "Save Changes"}
        </button>

      </div>

    </form>

  </div>
)}


          {/* Add product form */}
          {showForm && (
            <form
              onSubmit={addProduct}
              className="mb-6 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"
            >
              <label className="text-sm font-medium">
                Product name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border p-2.5"
                  placeholder="e.g. Laptop"
                />
              </label>

              <label className="text-sm font-medium">
                Barcode
                <input
                  required
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="mt-1 block w-full rounded-lg border p-2.5"
                  placeholder="Enter product barcode"
                />

<div className="mt-2 grid gap-2 sm:grid-cols-2">
  <button
    type="button"
    onClick={() => setShowProductScanner(true)}
    className="rounded-lg bg-slate-800 p-3 text-white hover:bg-slate-700"
  >
    Scan Barcode
  </button>

  <BarcodeUpload onScan={handleProductScan} />
</div>

{showProductScanner && (
  <BarcodeScanner
    onScan={handleProductScan}
    onClose={closeProductScanner}
  />
)}

              </label>

              <label className="text-sm font-medium">
                Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 block w-full rounded-lg border bg-white p-2.5"
                >
                  <option>Electronics</option>
                  <option>Accessories</option>
                  <option>Stationery</option>
                  <option>Other</option>
                </select>
              </label>

              <label className="text-sm font-medium">
                Quantity
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 block w-full rounded-lg border p-2.5"
                />
              </label>

              <label className="text-sm font-medium">
                Minimum stock
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={minimum}
                  onChange={(e) => setMinimum(e.target.value)}
                  className="mt-1 block w-full rounded-lg border p-2.5"
                />
              </label>

              <label className="text-sm font-medium">
                Price (₹)
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="mt-1 block w-full rounded-lg border p-2.5"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-lg bg-indigo-600 p-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save product"}
                </button>
              </div>
            </form>
          )}

          {/* Search */}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, category or barcode..."
            className="mb-4 w-full rounded-lg border px-4 py-3 outline-none focus:border-indigo-500"
          />

          {/* Product table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Barcode</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Stock</th>
                  <th className="p-3 text-left">Minimum Stock</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500">
                      Loading products...
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-semibold">{p.name}</td>

                        <td className="p-3">
                          {p.barcode || "—"}
                        </td>

                        <td className="p-3">{p.category}</td>

                        <td className="p-3">
                          ₹{Number(p.price).toLocaleString("en-IN")}
                        </td>

                        <td className="p-3">{p.quantity}</td>
                        <td className="p-3">{p.minimumStock}</td>

                        <td className="p-3">
                          {p.quantity <= p.minimumStock ? (
                            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                              Low stock
                            </span>
                          ) : (
                            <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                              In stock
                            </span>
                          )}
                        </td>

<td className="p-3">
  

<div className="flex items-center gap-2">

  <button
    type="button"
    onClick={() => openEditForm(p)}
    className="rounded-lg bg-blue-600 px-3 py-2 text-white hover:bg-blue-700"
  >
    Edit
  </button>

  <button
    type="button"
    onClick={() => deleteProduct(p.id, p.name)}
    className="rounded-lg bg-red-600 px-3 py-2 text-white hover:bg-red-700"
  >
    Delete
  </button>

</div>


</td>

                      </tr>
                    ))}

                    {filteredProducts.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          className="p-8 text-center text-slate-500"
                        >
                          No products found.
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </section>
        <Restock
  onRestock={async () => {
    await loadProducts();
    await loadHistory();
  }}
/>

        {/* Stock Movement History goes here */}
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h3 className="text-xl font-bold">Stock Movement History</h3>

          <p className="mb-5 text-sm text-slate-500">
            Track every addition and removal of stock.
          </p>

          {historyLoading ? (
            <p>Loading history...</p>
          ) : history.length === 0 ? (
            <p>No stock movements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-3">Product</th>
                    <th className="p-3">Barcode</th>
                    <th className="p-3">Movement</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Date</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3">{item.productName}</td>
                      <td className="p-3">{item.barcode}</td>
                      <td className="p-3">{item.movementType}</td>
                      <td className="p-3">{item.quantity}</td>
                      <td className="p-3">
                        {new Date(item.createdAt).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="text-center text-sm text-slate-400">
          StockPilot · Inventory overview
        </p>
      </section>
    </main>
  );
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-bold">{value}</p>
    </div>
  );
}
