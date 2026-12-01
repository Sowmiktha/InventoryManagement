"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import LoadingState from "@/components/LoadingState";
import RequireAuth from "@/components/RequireAuth";
import { useCan } from "@/components/AuthProvider";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";

type OrderStatus = "ORDERED" | "RECEIVED" | "CANCELLED";

type Product = {
  id: number;
  name: string;
  barcode: string | null;
  quantity: number;
  price: number;
  costPrice: number | null;
};

type OrderItem = {
  productId: number;
  productName: string;
  quantity: number;
  unitCost: number;
};

type PurchaseOrder = {
  id: number;
  supplierName: string;
  status: OrderStatus;
  expectedDate: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  receivedAt: string | null;
  totalUnits: number;
  totalCost: number;
  lineCount: number;
  items: OrderItem[];
};

type Line = {
  id: number;
  productId: string;
  quantity: string;
  unitCost: string;
};

type Notice = { kind: "success" | "error"; text: string } | null;

function normalizeOrders(input: unknown): PurchaseOrder[] {
  if (!Array.isArray(input)) return [];

  return input.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];

    const row = value as Record<string, unknown>;
    const id = Number(row.id);
    const status =
      row.status === "ORDERED" || row.status === "RECEIVED" || row.status === "CANCELLED"
        ? row.status
        : null;
    if (!Number.isInteger(id) || !status) return [];

    const items = Array.isArray(row.items)
      ? row.items.flatMap((entry) => {
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
          const item = entry as Record<string, unknown>;
          const productId = Number(item.productId);
          const quantity = Number(item.quantity);
          const unitCost = Number(item.unitCost);
          if (!Number.isInteger(productId) || !Number.isFinite(quantity)) return [];
          return [
            {
              productId,
              productName:
                typeof item.productName === "string" ? item.productName : "Product",
              quantity,
              unitCost: Number.isFinite(unitCost) ? unitCost : 0,
            },
          ];
        })
      : [];

    return [
      {
        id,
        supplierName:
          typeof row.supplierName === "string" ? row.supplierName : "Unknown supplier",
        status,
        expectedDate: typeof row.expectedDate === "string" ? row.expectedDate : null,
        notes: typeof row.notes === "string" ? row.notes : null,
        createdBy: typeof row.createdBy === "string" ? row.createdBy : null,
        createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
        receivedAt: typeof row.receivedAt === "string" ? row.receivedAt : null,
        totalUnits: Number(row.totalUnits) || 0,
        totalCost: Number(row.totalCost) || 0,
        lineCount: Number(row.lineCount) || items.length,
        items,
      },
    ];
  });
}

function normalizeProducts(input: unknown): Product[] {
  if (!Array.isArray(input)) return [];

  return input.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const row = value as Record<string, unknown>;
    const id = Number(row.id);
    if (!Number.isInteger(id)) return [];

    return [
      {
        id,
        name: typeof row.name === "string" ? row.name : "Product",
        barcode: typeof row.barcode === "string" ? row.barcode : null,
        quantity: Number(row.quantity) || 0,
        price: Number(row.price) || 0,
        costPrice:
          row.costPrice === null || row.costPrice === undefined
            ? null
            : Number(row.costPrice),
      },
    ];
  });
}

async function fetchOrders(): Promise<PurchaseOrder[]> {
  const response = await fetch("/api/purchase-orders", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load purchase orders.");
  return normalizeOrders(await response.json());
}

async function fetchProducts(): Promise<Product[]> {
  const response = await fetch("/api/products", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load products.");
  return normalizeProducts(await response.json());
}

const statusStyles: Record<OrderStatus, string> = {
  ORDERED: "bg-indigo-100 text-indigo-700",
  RECEIVED: "bg-green-100 text-green-700",
  CANCELLED: "bg-slate-200 text-slate-600",
};

const statusLabels: Record<OrderStatus, string> = {
  ORDERED: "Ordered",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};

export default function PurchaseOrdersPage() {
  return (
    <RequireAuth permission="products:read">
      <PurchaseOrders />
    </RequireAuth>
  );
}

function PurchaseOrders() {
  const can = useCan();
  const canReceive = can("stock:write");
  const nextLineId = useRef(2);

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { id: 1, productId: "", quantity: "1", unitCost: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const [orderToReceive, setOrderToReceive] = useState<PurchaseOrder | null>(null);
  const [receiving, setReceiving] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      setOrders(await fetchOrders());
    } catch (loadError) {
      console.error(loadError);
      setError("Could not load purchase orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retry = useCallback(() => {
    setError("");
    setLoading(true);
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    void (async () => {
      try {
        setOrders(await fetchOrders());
      } catch (loadError) {
        console.error(loadError);
        setError("Could not load purchase orders.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        setProducts(await fetchProducts());
      } catch (loadError) {
        console.error(loadError);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    let open = 0;
    let received = 0;
    let unitsOnOrder = 0;
    let orderValue = 0;

    for (const order of orders) {
      if (order.status === "ORDERED") {
        open += 1;
        unitsOnOrder += order.totalUnits;
        orderValue += order.totalCost;
      }
      if (order.status === "RECEIVED") received += 1;
    }

    return { open, received, unitsOnOrder, orderValue };
  }, [orders]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (!term) return true;

      return [
        `PO-${order.id}`,
        order.supplierName,
        order.status,
        order.createdBy ?? "",
        ...order.items.map((item) => item.productName),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [orders, search, statusFilter]);

  function updateLine(id: number, patch: Partial<Line>) {
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...patch } : line))
    );
  }

  function addLine() {
    setLines((current) => [
      ...current,
      { id: nextLineId.current++, productId: "", quantity: "1", unitCost: "" },
    ]);
  }

  function removeLine(id: number) {
    setLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.id !== id)
    );
  }

  function resetForm() {
    setSupplierName("");
    setExpectedDate("");
    setNotes("");
    setLines([{ id: nextLineId.current++, productId: "", quantity: "1", unitCost: "" }]);
    setFormOpen(false);
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);

    const items = lines
      .filter((line) => line.productId)
      .map((line) => ({
        productId: Number(line.productId),
        quantity: Number(line.quantity),
        unitCost: line.unitCost === "" ? 0 : Number(line.unitCost),
      }));

    if (!supplierName.trim()) {
      setNotice({ kind: "error", text: "Enter the supplier name." });
      return;
    }
    if (items.length === 0) {
      setNotice({ kind: "error", text: "Add at least one product line." });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierName,
          expectedDate: expectedDate || null,
          notes: notes || null,
          items,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error || "Could not create the purchase order.");
      }

      resetForm();
      setNotice({ kind: "success", text: "Purchase order created." });
      await loadOrders();
    } catch (createError) {
      setNotice({
        kind: "error",
        text:
          createError instanceof Error
            ? createError.message
            : "Could not create the purchase order.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function receiveOrder() {
    if (!orderToReceive) return;
    setReceiving(true);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/purchase-orders/${orderToReceive.id}/receive`,
        { method: "POST" }
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; unitsReceived?: number }
        | null;
      if (!response.ok) {
        throw new Error(data?.error || "Could not receive the purchase order.");
      }

      setNotice({
        kind: "success",
        text: `PO-${orderToReceive.id} received — ${data?.unitsReceived ?? 0} units added to stock.`,
      });
      setOrderToReceive(null);
      await loadOrders();
    } catch (receiveError) {
      setNotice({
        kind: "error",
        text:
          receiveError instanceof Error
            ? receiveError.message
            : "Could not receive the purchase order.",
      });
      setOrderToReceive(null);
    } finally {
      setReceiving(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Purchase Orders</h1>
        <p className="mt-2 text-slate-500">
          Raise orders with suppliers, track what is on the way and receive stock
          into batches in one click.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Purchase order summary">
        <StatCard label="Open orders" value={String(stats.open)} />
        <StatCard label="Units on order" value={String(stats.unitsOnOrder)} />
        <StatCard label="Order value" value={formatCurrency(stats.orderValue)} />
        <StatCard label="Received orders" value={String(stats.received)} tone="green" />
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

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Procurement</h2>
            <p className="text-sm text-slate-500">
              Receiving an order adds stock and creates a batch you can trace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (formOpen) {
                resetForm();
              } else {
                setFormOpen(true);
                setNotice(null);
              }
            }}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700"
          >
            {formOpen ? "Cancel" : "+ New purchase order"}
          </button>
        </div>

        {formOpen && (
          <form
            onSubmit={createOrder}
            className="mb-6 space-y-4 rounded-xl bg-slate-50 p-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Supplier
                <input
                  value={supplierName}
                  onChange={(event) => setSupplierName(event.target.value)}
                  placeholder="e.g. Acme Distributors"
                  className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal outline-none focus:border-indigo-500"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Expected date
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(event) => setExpectedDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal outline-none focus:border-indigo-500"
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Notes
              <input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional delivery instructions"
                className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal outline-none focus:border-indigo-500"
              />
            </label>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-700">Order lines</p>
              {lines.map((line, index) => (
                <div
                  key={line.id}
                  className="grid gap-3 sm:grid-cols-[1fr_7rem_9rem_auto]"
                >
                  <label className="block text-xs font-medium text-slate-500">
                    Product {index + 1}
                    <select
                      value={line.productId}
                      onChange={(event) => {
                        const product = products.find(
                          (item) => String(item.id) === event.target.value
                        );
                        updateLine(line.id, {
                          productId: event.target.value,
                          unitCost:
                            product?.costPrice !== null && product?.costPrice !== undefined
                              ? String(product.costPrice)
                              : "",
                        });
                      }}
                      className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal text-slate-700 outline-none focus:border-indigo-500"
                    >
                      <option value="">Choose a product</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                          {product.barcode ? ` — ${product.barcode}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-slate-500">
                    Quantity
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={line.quantity}
                      onChange={(event) =>
                        updateLine(line.id, { quantity: event.target.value })
                      }
                      className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal outline-none focus:border-indigo-500"
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-500">
                    Unit cost
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitCost}
                      onChange={(event) =>
                        updateLine(line.id, { unitCost: event.target.value })
                      }
                      placeholder="0.00"
                      className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal outline-none focus:border-indigo-500"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    disabled={lines.length === 1}
                    aria-label={`Remove line ${index + 1}`}
                    className="mt-5 h-[38px] rounded-lg border px-3 text-sm font-medium text-slate-600 hover:bg-white disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addLine}
                className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
              >
                + Add line
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create order"}
              </button>
            </div>
          </form>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Order status filter">
            {(
              [
                { value: "ALL", label: "All" },
                { value: "ORDERED", label: "Open" },
                { value: "RECEIVED", label: "Received" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={statusFilter === option.value}
                onClick={() => setStatusFilter(option.value)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                  statusFilter === option.value
                    ? "bg-indigo-600 text-white"
                    : "border bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search order, supplier or product..."
            aria-label="Search purchase orders"
            className="w-full max-w-xs rounded-lg border px-4 py-2 outline-none focus:border-indigo-500"
          />
        </div>

        {loading ? (
          <LoadingState label="Loading purchase orders..." rows={4} />
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
            <button
              type="button"
              onClick={retry}
              disabled={loading}
              className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? "Retrying..." : "Retry"}
            </button>
          </div>
        ) : visible.length === 0 ? (
          <p className="text-sm text-slate-500">
            {orders.length === 0
              ? "No purchase orders yet. Create one to start tracking incoming stock."
              : "No purchase orders match your filters."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="p-3">Order</th>
                  <th scope="col" className="p-3">Supplier</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Expected</th>
                  <th scope="col" className="p-3">Lines</th>
                  <th scope="col" className="p-3">Units</th>
                  <th scope="col" className="p-3">Value</th>
                  <th scope="col" className="p-3">Created</th>
                  <th scope="col" className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((order) => (
                  <tr key={order.id} className="align-top">
                    <td className="p-3 font-mono text-xs font-semibold">PO-{order.id}</td>
                    <td className="p-3">
                      <p className="font-medium">{order.supplierName}</p>
                      {order.notes && (
                        <p className="max-w-[16rem] text-xs text-slate-500">{order.notes}</p>
                      )}
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[order.status]}`}
                      >
                        {statusLabels[order.status]}
                      </span>
                      {order.status === "RECEIVED" && order.receivedAt && (
                        <p className="mt-1 text-xs text-slate-400">
                          {formatDateTime(order.receivedAt)}
                        </p>
                      )}
                    </td>
                    <td className="p-3 text-slate-600">
                      {formatDate(order.expectedDate)}
                    </td>
                    <td className="p-3">
                      {order.items.length === 0 ? (
                        <span className="text-xs text-slate-400">{order.lineCount} lines</span>
                      ) : (
                        <details>
                          <summary className="cursor-pointer text-xs font-medium text-indigo-700">
                            {order.lineCount} {order.lineCount === 1 ? "line" : "lines"}
                          </summary>
                          <ul className="mt-2 space-y-1 text-xs text-slate-600">
                            {order.items.map((item) => (
                              <li key={`${order.id}-${item.productId}-${item.productName}`}>
                                {item.productName} × {item.quantity}
                                {item.unitCost > 0
                                  ? ` · ${formatCurrency(item.unitCost)}`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    <td className="p-3 font-semibold">{order.totalUnits}</td>
                    <td className="p-3 text-slate-600">
                      {formatCurrency(order.totalCost)}
                    </td>
                    <td className="p-3 text-slate-600">
                      <p>{formatDateTime(order.createdAt)}</p>
                      {order.createdBy && (
                        <p className="text-xs text-slate-400">{order.createdBy}</p>
                      )}
                    </td>
                    <td className="p-3">
                      {order.status === "ORDERED" && canReceive ? (
                        <button
                          type="button"
                          onClick={() => setOrderToReceive(order)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          Receive
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {orderToReceive && (
        <ConfirmDialog
          title={`Receive PO-${orderToReceive.id}?`}
          message={`${orderToReceive.totalUnits} units from ${orderToReceive.supplierName} will be added to stock and tracked as batch PO-${orderToReceive.id}.`}
          busy={receiving}
          onCancel={() => setOrderToReceive(null)}
          onConfirm={() => void receiveOrder()}
        />
      )}
    </main>
  );
}

function StatCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: string;
  tone?: "slate" | "green";
}) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p
        className={`mt-2 text-3xl font-bold ${
          tone === "green" ? "text-green-700" : "text-slate-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
