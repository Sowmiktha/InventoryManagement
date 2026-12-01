"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import LoadingState from "@/components/LoadingState";
import LowStockPanel from "@/components/LowStockPanel";
import RequireAuth from "@/components/RequireAuth";
import StockAdjustmentForm, {
  type StockAdjustmentFields,
} from "@/components/StockAdjustmentForm";
import { formatCurrency, formatDateTime } from "@/lib/format";

type Product = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  minimumStock: number;
  reorderPoint: number;
  maxStock: number;
  leadTimeDays: number;
  price: number;
  costPrice: number | null;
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

type Notice = { kind: "success" | "error"; text: string } | null;

async function fetchProducts(): Promise<Product[]> {
  const response = await fetch("/api/products");
  if (!response.ok) throw new Error("Failed to fetch products");
  return response.json();
}

async function fetchHistory(): Promise<Movement[]> {
  const response = await fetch("/api/inventory");
  if (!response.ok) throw new Error("Could not fetch history");
  return response.json();
}

function reorderThreshold(product: Product): number {
  return product.reorderPoint > 0 ? product.reorderPoint : product.minimumStock;
}

export default function Home() {
  return (
    <RequireAuth permission="products:read">
      <Dashboard />
    </RequireAuth>
  );
}

function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [saving, setSaving] = useState(false);
  const [stockSaving, setStockSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [productError, setProductError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [alertsVersion, setAlertsVersion] = useState(0);
  const [showLowStockToast, setShowLowStockToast] = useState(false);
  const lowStockToastShownRef = useRef(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [quantity, setQuantity] = useState("10");
  const [minimum, setMinimum] = useState("5");
  const [reorderPoint, setReorderPoint] = useState("0");
  const [maxStock, setMaxStock] = useState("0");
  const [leadTimeDays, setLeadTimeDays] = useState("0");
  const [price, setPrice] = useState("100");
  const [costPrice, setCostPrice] = useState("");
  const [barcode, setBarcode] = useState("");

  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("Electronics");
  const [editMinimum, setEditMinimum] = useState("5");
  const [editReorderPoint, setEditReorderPoint] = useState("0");
  const [editMaxStock, setEditMaxStock] = useState("0");
  const [editLeadTimeDays, setEditLeadTimeDays] = useState("0");
  const [editPrice, setEditPrice] = useState("100");
  const [editCostPrice, setEditCostPrice] = useState("");
  const [editBarcode, setEditBarcode] = useState("");

  const loadProducts = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
    } catch (error) {
      console.error(error);
      setProductError("Could not load products from the database.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retryProducts = useCallback(() => {
    setProductError("");
    setLoading(true);
    void loadProducts();
  }, [loadProducts]);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await fetchHistory());
    } catch (error) {
      console.error(error);
      setHistoryError("Could not load stock movement history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const retryHistory = useCallback(() => {
    setHistoryError("");
    setHistoryLoading(true);
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadProducts();
      void loadHistory();
    });
  }, [loadProducts, loadHistory]);

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextPrice = Number(price);
    const nextCostPrice = costPrice.trim() === "" ? null : Number(costPrice);
    const nextQuantity = Number(quantity);
    const nextMinimum = Number(minimum);
    const nextReorderPoint = Number(reorderPoint);
    const nextMaxStock = Number(maxStock);
    const nextLeadTimeDays = Number(leadTimeDays);

    if (
      !Number.isFinite(nextPrice) ||
      nextPrice < 0 ||
      (nextCostPrice !== null &&
        (!Number.isFinite(nextCostPrice) || nextCostPrice < 0)) ||
      [nextQuantity, nextMinimum, nextReorderPoint, nextMaxStock, nextLeadTimeDays].some(
        (value) => !Number.isInteger(value) || value < 0
      )
    ) {
      setNotice({
        kind: "error",
        text: "Enter a valid price and whole-number stock thresholds.",
      });
      return;
    }

    setSaving(true);
    setNotice(null);

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          quantity: nextQuantity,
          minimumStock: nextMinimum,
          reorderPoint: nextReorderPoint,
          maxStock: nextMaxStock,
          leadTimeDays: nextLeadTimeDays,
          price: nextPrice,
          costPrice: nextCostPrice,
          barcode: barcode.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not add product");
      }

      setName("");
      setCategory("Electronics");
      setQuantity("10");
      setMinimum("5");
      setReorderPoint("0");
      setMaxStock("0");
      setLeadTimeDays("0");
      setPrice("100");
      setCostPrice("");
      setBarcode("");
      setShowForm(false);
      setNotice({
        kind: "success",
        text: `${data.name || name} added successfully.`,
      });
      await loadProducts();
      setAlertsVersion((current) => current + 1);
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Could not save product.",
      });
    } finally {
      setSaving(false);
    }
  }

  function startEdit(product: Product) {
    setEditingProduct(product);
    setEditName(product.name);
    setEditCategory(product.category);
    setEditMinimum(String(product.minimumStock ?? 0));
    setEditReorderPoint(String(product.reorderPoint ?? 0));
    setEditMaxStock(String(product.maxStock ?? 0));
    setEditLeadTimeDays(String(product.leadTimeDays ?? 0));
    setEditPrice(String(product.price));
    setEditCostPrice(product.costPrice === null ? "" : String(product.costPrice));
    setEditBarcode(product.barcode ?? "");
    setShowForm(false);
    setNotice(null);
  }

  function cancelEdit() {
    setEditingProduct(null);
  }

  async function saveProductEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingProduct) return;

    const nextPrice = Number(editPrice);
    const nextCostPrice = editCostPrice.trim() === "" ? null : Number(editCostPrice);
    const nextMinimum = Number(editMinimum);
    const nextReorderPoint = Number(editReorderPoint);
    const nextMaxStock = Number(editMaxStock);
    const nextLeadTimeDays = Number(editLeadTimeDays);

    if (
      !Number.isFinite(nextPrice) ||
      nextPrice < 0 ||
      (nextCostPrice !== null &&
        (!Number.isFinite(nextCostPrice) || nextCostPrice < 0)) ||
      [nextMinimum, nextReorderPoint, nextMaxStock, nextLeadTimeDays].some(
        (value) => !Number.isInteger(value) || value < 0
      )
    ) {
      setNotice({
        kind: "error",
        text: "Enter a valid price and whole-number stock thresholds.",
      });
      return;
    }

    setEditSaving(true);
    setNotice(null);

    try {
      const response = await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingProduct.id,
          name: editName.trim(),
          category: editCategory,
          minimumStock: nextMinimum,
          reorderPoint: nextReorderPoint,
          maxStock: nextMaxStock,
          leadTimeDays: nextLeadTimeDays,
          price: nextPrice,
          costPrice: nextCostPrice,
          barcode: editBarcode.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update product");
      }

      setProducts((current) =>
        current.map((product) =>
          product.id === editingProduct.id ? data : product
        )
      );
      setEditingProduct(null);
      setNotice({
        kind: "success",
        text: `${data.name || editName.trim()} updated successfully.`,
      });
      setAlertsVersion((current) => current + 1);
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Could not update product.",
      });
    } finally {
      setEditSaving(false);
    }
  }

  async function adjustStock(
    stockBarcode: string,
    movementType: "ADD" | "REMOVE",
    stockQuantity: number,
    fields?: StockAdjustmentFields,
    productId?: number
  ): Promise<boolean> {
    setStockSaving(true);
    setNotice(null);

    const payload: Record<string, unknown> = {
      movementType,
      quantity: stockQuantity,
    };
    if (productId) payload.productId = productId;
    else payload.barcode = stockBarcode;

    if (fields?.batchNumber) payload.batchNumber = fields.batchNumber;
    if (fields?.expiryDate && movementType === "ADD") {
      payload.expiryDate = fields.expiryDate;
    }
    if (fields?.supplier && movementType === "ADD") {
      payload.supplier = fields.supplier;
    }
    if (fields?.serialNumbers && fields.serialNumbers.length > 0) {
      payload.serialNumbers = fields.serialNumbers;
    }

    try {
      const response = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update stock");
      }

      setNotice({
        kind: "success",
        text: `${movementType === "ADD" ? "Added" : "Removed"} ${stockQuantity} unit(s) of ${data.product}. New stock: ${data.newQuantity}.`,
      });
      await Promise.all([loadProducts(), loadHistory()]);
      setAlertsVersion((current) => current + 1);
      return true;
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Could not update stock.",
      });
      return false;
    } finally {
      setStockSaving(false);
    }
  }

  async function confirmDelete() {
    if (!productToDelete) return;

    setDeleting(true);
    setNotice(null);

    try {
      const response = await fetch("/api/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: productToDelete.id }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not delete product");
      }

      setProducts((current) =>
        current.filter((product) => product.id !== productToDelete.id)
      );
      setNotice({
        kind: "success",
        text: `${productToDelete.name} deleted successfully.`,
      });
      setProductToDelete(null);
      setAlertsVersion((current) => current + 1);
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Could not delete product.",
      });
    } finally {
      setDeleting(false);
    }
  }

  const lowStock = products.filter(
    (product) => product.quantity <= reorderThreshold(product)
  ).length;

  useEffect(() => {
    if (loading || lowStock === 0 || lowStockToastShownRef.current) return;
    lowStockToastShownRef.current = true;
    queueMicrotask(() => {
      setShowLowStockToast(true);
      window.setTimeout(() => setShowLowStockToast(false), 5000);
    });
  }, [loading, lowStock]);

  const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);
  const filteredProducts = products.filter((p) =>
    `${p.name} ${p.category} ${p.barcode ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      {showLowStockToast && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-medium text-amber-900 shadow-lg"
        >
          ⚠️ {lowStock} low-stock product
          {lowStock === 1 ? " needs" : "s need"} reordering.
        </div>
      )}

      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="mt-2 text-slate-500">Monitor your inventory at a glance.</p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Inventory summary">
        <StatCard label="Total products" value={products.length} />
        <StatCard label="Total units" value={totalUnits} />
        <StatCard label="Low-stock items" value={lowStock} />
      </section>

      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={`rounded-lg p-3 text-sm ${
            notice.kind === "error"
              ? "bg-red-50 text-red-700"
              : "bg-green-50 text-green-700"
          }`}
        >
          {notice.text}
        </p>
      )}

      <LowStockPanel refreshToken={alertsVersion} />

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Inventory</h2>
            <p className="text-sm text-slate-500">
              View stock levels and manage your products.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setShowForm((current) => !current);
              setNotice(null);
            }}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700"
          >
            {showForm ? "Cancel" : "+ Add product"}
          </button>
        </div>

        {productError && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-red-700">
              {productError}
            </p>
            <button
              type="button"
              onClick={retryProducts}
              disabled={loading}
              className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? "Retrying..." : "Retry"}
            </button>
          </div>
        )}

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
                onChange={(event) => setName(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
                placeholder="e.g. Laptop"
              />
            </label>

            <label className="text-sm font-medium">
              Barcode
              <input
                required
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
                placeholder="Enter product barcode"
              />
            </label>

            <label className="text-sm font-medium">
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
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
                onChange={(event) => setQuantity(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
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
                onChange={(event) => setMinimum(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Reorder point
              <input
                required
                type="number"
                min="0"
                step="1"
                value={reorderPoint}
                onChange={(event) => setReorderPoint(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Max stock
              <input
                required
                type="number"
                min="0"
                step="1"
                value={maxStock}
                onChange={(event) => setMaxStock(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Lead time (days)
              <input
                required
                type="number"
                min="0"
                step="1"
                value={leadTimeDays}
                onChange={(event) => setLeadTimeDays(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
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
                onChange={(event) => setPrice(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Cost price (₹) <span className="font-normal text-slate-500">optional</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(event) => setCostPrice(event.target.value)}
                placeholder="Used for profit reports"
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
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

        {editingProduct && (
          <form
            onSubmit={saveProductEdit}
            className="mb-6 grid gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4 sm:grid-cols-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <h3 className="font-semibold text-indigo-900">
                Editing: {editingProduct.name}
              </h3>
              <button
                type="button"
                onClick={cancelEdit}
                disabled={editSaving}
                className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-white disabled:opacity-50"
              >
                Cancel edit
              </button>
            </div>

            <label className="text-sm font-medium">
              Product name
              <input
                required
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
                placeholder="e.g. Laptop"
              />
            </label>

            <label className="text-sm font-medium">
              Barcode
              <input
                value={editBarcode}
                onChange={(event) => setEditBarcode(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
                placeholder="Enter product barcode"
              />
            </label>

            <label className="text-sm font-medium">
              Category
              <select
                value={editCategory}
                onChange={(event) => setEditCategory(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              >
                <option>Electronics</option>
                <option>Accessories</option>
                <option>Stationery</option>
                <option>Other</option>
              </select>
            </label>

            <label className="text-sm font-medium">
              Minimum stock
              <input
                required
                type="number"
                min="0"
                step="1"
                value={editMinimum}
                onChange={(event) => setEditMinimum(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Reorder point
              <input
                required
                type="number"
                min="0"
                step="1"
                value={editReorderPoint}
                onChange={(event) => setEditReorderPoint(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Max stock
              <input
                required
                type="number"
                min="0"
                step="1"
                value={editMaxStock}
                onChange={(event) => setEditMaxStock(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Lead time (days)
              <input
                required
                type="number"
                min="0"
                step="1"
                value={editLeadTimeDays}
                onChange={(event) => setEditLeadTimeDays(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Price (₹)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={editPrice}
                onChange={(event) => setEditPrice(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <label className="text-sm font-medium">
              Cost price (₹) <span className="font-normal text-slate-500">optional</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editCostPrice}
                onChange={(event) => setEditCostPrice(event.target.value)}
                placeholder="Used for profit reports"
                className="mt-1 block w-full rounded-lg border bg-white p-2.5"
              />
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={editSaving}
                className="w-full rounded-lg bg-indigo-600 p-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {editSaving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        )}

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by product, category or barcode..."
          aria-label="Search products"
          className="mb-4 w-full rounded-lg border px-4 py-3 outline-none focus:border-indigo-500"
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th scope="col" className="p-3">Product</th>
                <th scope="col" className="p-3">Barcode</th>
                <th scope="col" className="p-3">Category</th>
                <th scope="col" className="p-3">Price</th>
                <th scope="col" className="p-3">Cost</th>
                <th scope="col" className="p-3">Stock</th>
                <th scope="col" className="p-3">Thresholds</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500">
                    Loading products...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td className="p-3 font-semibold">{product.name}</td>
                      <td className="p-3">{product.barcode || "—"}</td>
                      <td className="p-3">{product.category}</td>
                      <td className="p-3">{formatCurrency(product.price)}</td>
                      <td className="p-3">
                        {product.costPrice === null || product.costPrice === undefined
                          ? "—"
                          : formatCurrency(product.costPrice)}
                      </td>
                      <td className="p-3">{product.quantity}</td>
                      <td className="p-3 text-xs text-slate-600">
                        Min {product.minimumStock ?? 0} · Reorder{" "}
                        {reorderThreshold(product)} · Max {product.maxStock || "—"} ·{" "}
                        Lead {product.leadTimeDays ?? 0}d
                      </td>
                      <td className="p-3">
                        {product.quantity <= reorderThreshold(product) ? (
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
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(product)}
                            disabled={editSaving}
                            className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductToDelete(product)}
                            disabled={editSaving}
                            className="rounded-lg bg-red-600 px-3 py-2 text-white hover:bg-red-700 disabled:opacity-40"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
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

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold">Adjust stock</h2>
        <p className="mb-5 text-sm text-slate-500">
          Scan a product barcode to add or remove stock. Every change is recorded below.
        </p>
        <StockAdjustmentForm
          products={products}
          busy={stockSaving}
          onAdjust={adjustStock}
        />
      </section>

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold">Stock Movement History</h2>
        <p className="mb-5 text-sm text-slate-500">
          Track every addition and removal of stock.
        </p>

        {historyLoading ? (
          <LoadingState label="Loading history..." rows={3} />
        ) : historyError ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-red-700">
              {historyError}
            </p>
            <button
              type="button"
              onClick={retryHistory}
              disabled={historyLoading}
              className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              {historyLoading ? "Retrying..." : "Retry"}
            </button>
          </div>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-500">No stock movements yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="p-3">Product</th>
                  <th scope="col" className="p-3">Barcode</th>
                  <th scope="col" className="p-3">Movement</th>
                  <th scope="col" className="p-3">Quantity</th>
                  <th scope="col" className="p-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="p-3">{item.productName}</td>
                    <td className="p-3">{item.barcode}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.movementType === "ADD"
                            ? "bg-green-100 text-green-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {item.movementType}
                      </span>
                    </td>
                    <td className="p-3">{item.quantity}</td>
                    <td className="p-3">{formatDateTime(item.createdAt)}</td>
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

      {productToDelete && (
        <ConfirmDialog
          title="Delete product?"
          message={`${productToDelete.name} will be removed from the inventory list. This cannot be undone from the app.`}
          busy={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setProductToDelete(null)}
        />
      )}
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-bold">{value}</p>
    </div>
  );
}
