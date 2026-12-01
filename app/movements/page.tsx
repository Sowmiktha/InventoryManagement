"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import LoadingState from "@/components/LoadingState";
import RequireAuth from "@/components/RequireAuth";
import { formatDateTime } from "@/lib/format";

type MovementType = "ADD" | "REMOVE";
type MovementFilter = "ALL" | "ADD" | "REMOVE";

type Movement = {
  id: number;
  productName: string;
  barcode: string;
  movementType: MovementType;
  quantity: number;
  performedBy: string | null;
  createdAt: string;
};

function normalizeMovements(input: unknown): Movement[] {
  if (!Array.isArray(input)) return [];

  return input.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];

    const row = value as Record<string, unknown>;
    const id = Number(row.id);
    const quantity = Number(row.quantity);
    const movementType =
      row.movementType === "ADD" || row.movementType === "REMOVE"
        ? row.movementType
        : null;

    if (!Number.isInteger(id) || !Number.isFinite(quantity) || !movementType) {
      return [];
    }

    return [
      {
        id,
        productName:
          typeof row.productName === "string" ? row.productName : "Unknown product",
        barcode: typeof row.barcode === "string" ? row.barcode : "—",
        movementType,
        quantity,
        performedBy: typeof row.performedBy === "string" ? row.performedBy : null,
        createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
      },
    ];
  });
}

async function fetchMovements(): Promise<Movement[]> {
  const response = await fetch("/api/inventory", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load stock movements.");
  return normalizeMovements(await response.json());
}

export default function StockMovementsPage() {
  return (
    <RequireAuth permission="products:read">
      <StockMovements />
    </RequireAuth>
  );
}

function StockMovements() {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MovementFilter>("ALL");

  const load = useCallback(async () => {
    try {
      setMovements(await fetchMovements());
    } catch (loadError) {
      console.error(loadError);
      setError("Could not load stock movement history.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retry = useCallback(() => {
    setError("");
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        setMovements(await fetchMovements());
      } catch (loadError) {
        console.error(loadError);
        setError("Could not load stock movement history.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    let unitsIn = 0;
    let unitsOut = 0;
    for (const movement of movements) {
      if (movement.movementType === "ADD") unitsIn += movement.quantity;
      else unitsOut += movement.quantity;
    }
    return { total: movements.length, unitsIn, unitsOut };
  }, [movements]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return movements.filter((movement) => {
      if (filter !== "ALL" && movement.movementType !== filter) return false;
      if (!term) return true;

      return [
        movement.productName,
        movement.barcode,
        movement.performedBy ?? "",
        movement.movementType,
        formatDateTime(movement.createdAt),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [movements, search, filter]);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Stock Movements</h1>
        <p className="mt-2 text-slate-500">
          Full audit trail of every stock addition and removal across the
          warehouse.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Movement summary">
        <StatCard label="Total movements" value={stats.total} />
        <StatCard label="Units received" value={stats.unitsIn} tone="green" />
        <StatCard label="Units issued" value={stats.unitsOut} tone="amber" />
      </section>

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Movement log</h2>
            <p className="text-sm text-slate-500">
              Filter by direction or search by product, barcode or operator.
            </p>
          </div>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search movements..."
            aria-label="Search stock movements"
            className="w-full max-w-xs rounded-lg border px-4 py-2 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Movement type filter">
          {(
            [
              { value: "ALL", label: "All" },
              { value: "ADD", label: "Stock in" },
              { value: "REMOVE", label: "Stock out" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                filter === option.value
                  ? "bg-indigo-600 text-white"
                  : "border bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState label="Loading stock movements..." rows={4} />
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
            {movements.length === 0
              ? "No stock movements recorded yet."
              : "No movements match your filters."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="p-3">Product</th>
                  <th scope="col" className="p-3">Barcode</th>
                  <th scope="col" className="p-3">Direction</th>
                  <th scope="col" className="p-3">Quantity</th>
                  <th scope="col" className="p-3">Recorded by</th>
                  <th scope="col" className="p-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((movement) => (
                  <tr key={movement.id}>
                    <td className="p-3 font-medium">{movement.productName}</td>
                    <td className="p-3 text-slate-600">{movement.barcode}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          movement.movementType === "ADD"
                            ? "bg-green-100 text-green-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {movement.movementType === "ADD" ? "Stock in" : "Stock out"}
                      </span>
                    </td>
                    <td className="p-3 font-semibold">{movement.quantity}</td>
                    <td className="p-3 text-slate-600">
                      {movement.performedBy ?? "—"}
                    </td>
                    <td className="p-3 text-slate-600">
                      {formatDateTime(movement.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && visible.length > 0 && (
          <p className="mt-4 text-xs text-slate-400">
            Showing {visible.length} of {movements.length} movements.
          </p>
        )}
      </section>
    </main>
  );
}

function StatCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "green" | "amber";
}) {
  const toneClass =
    tone === "green"
      ? "text-green-700"
      : tone === "amber"
        ? "text-amber-700"
        : "text-slate-900";

  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}
