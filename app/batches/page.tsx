"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import LoadingState from "@/components/LoadingState";
import RequireAuth from "@/components/RequireAuth";
import { formatDate } from "@/lib/format";

type ExpiryStatus = "EXPIRED" | "EXPIRING" | "OK";
type BatchFilter = "ALL" | ExpiryStatus;

type Serial = { serialNumber: string; status: string };

type Batch = {
  id: number;
  productName: string;
  barcode: string;
  batchNumber: string;
  expiryDate: string | null;
  receivedDate: string | null;
  supplier: string | null;
  quantity: number;
  initialQuantity: number;
  serials: Serial[];
};

function expiryStatus(expiryDate: string | null): ExpiryStatus {
  if (!expiryDate) return "OK";

  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return "OK";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);

  if (days < 0) return "EXPIRED";
  if (days <= 30) return "EXPIRING";
  return "OK";
}

function daysLeft(expiryDate: string | null): number | null {
  if (!expiryDate) return null;

  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);
}

function normalizeBatches(input: unknown): Batch[] {
  if (!Array.isArray(input)) return [];

  return input.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];

    const row = value as Record<string, unknown>;
    const id = Number(row.id);
    if (!Number.isInteger(id)) return [];

    const serials = Array.isArray(row.serials)
      ? row.serials.flatMap((serial) => {
          if (!serial || typeof serial !== "object" || Array.isArray(serial)) {
            return [];
          }
          const entry = serial as Record<string, unknown>;
          if (typeof entry.serialNumber !== "string") return [];
          return [
            {
              serialNumber: entry.serialNumber,
              status: typeof entry.status === "string" ? entry.status : "IN_STOCK",
            },
          ];
        })
      : [];

    return [
      {
        id,
        productName:
          typeof row.productName === "string" ? row.productName : "Unknown product",
        barcode: typeof row.barcode === "string" ? row.barcode : "—",
        batchNumber:
          typeof row.batchNumber === "string" ? row.batchNumber : "Untracked",
        expiryDate: typeof row.expiryDate === "string" ? row.expiryDate : null,
        receivedDate:
          typeof row.receivedDate === "string" ? row.receivedDate : null,
        supplier: typeof row.supplier === "string" ? row.supplier : null,
        quantity: Number(row.quantity) || 0,
        initialQuantity: Number(row.initialQuantity) || 0,
        serials,
      },
    ];
  });
}

async function fetchBatches(): Promise<Batch[]> {
  const response = await fetch("/api/batches", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load batches.");
  return normalizeBatches(await response.json());
}

const statusStyles: Record<ExpiryStatus, string> = {
  EXPIRED: "bg-red-100 text-red-700",
  EXPIRING: "bg-amber-100 text-amber-700",
  OK: "bg-green-100 text-green-700",
};

const statusLabels: Record<ExpiryStatus, string> = {
  EXPIRED: "Expired",
  EXPIRING: "Expiring soon",
  OK: "Healthy",
};

export default function BatchesPage() {
  return (
    <RequireAuth permission="batches:read">
      <Batches />
    </RequireAuth>
  );
}

function Batches() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<BatchFilter>("ALL");

  const load = useCallback(async () => {
    try {
      setBatches(await fetchBatches());
    } catch (loadError) {
      console.error(loadError);
      setError("Could not load batch and expiry data.");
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
        setBatches(await fetchBatches());
      } catch (loadError) {
        console.error(loadError);
        setError("Could not load batch and expiry data.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    let expired = 0;
    let expiring = 0;
    let units = 0;

    for (const batch of batches) {
      const status = expiryStatus(batch.expiryDate);
      if (status === "EXPIRED") expired += 1;
      if (status === "EXPIRING") expiring += 1;
      units += batch.quantity;
    }

    return { total: batches.length, expired, expiring, units };
  }, [batches]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return batches
      .filter((batch) => {
        const status = expiryStatus(batch.expiryDate);
        if (filter !== "ALL" && status !== filter) return false;
        if (!term) return true;

        return [
          batch.productName,
          batch.barcode,
          batch.batchNumber,
          batch.supplier ?? "",
          formatDate(batch.expiryDate),
          ...batch.serials.map((serial) => serial.serialNumber),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        if (!a.expiryDate && !b.expiryDate) return 0;
        if (!a.expiryDate) return 1;
        if (!b.expiryDate) return -1;
        return a.expiryDate.localeCompare(b.expiryDate);
      });
  }, [batches, search, filter]);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Batches &amp; Expiry</h1>
        <p className="mt-2 text-slate-500">
          Track received batches, serial numbers and expiry risk before stock
          leaves the shelf.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Batch summary">
        <StatCard label="Total batches" value={stats.total} />
        <StatCard label="Units on hand" value={stats.units} />
        <StatCard label="Expiring in 30 days" value={stats.expiring} tone="amber" />
        <StatCard label="Expired" value={stats.expired} tone="red" />
      </section>

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Batch register</h2>
            <p className="text-sm text-slate-500">
              Batches are ordered by earliest expiry so short-dated stock is
              picked first.
            </p>
          </div>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search product, batch, supplier or serial..."
            aria-label="Search batches"
            className="w-full max-w-xs rounded-lg border px-4 py-2 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Expiry filter">
          {(
            [
              { value: "ALL", label: "All" },
              { value: "EXPIRED", label: "Expired" },
              { value: "EXPIRING", label: "Expiring soon" },
              { value: "OK", label: "Healthy" },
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
          <LoadingState label="Loading batches..." rows={4} />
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
            {batches.length === 0
              ? "No batches received yet. Receive a batch from the dashboard."
              : "No batches match your filters."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="p-3">Product</th>
                  <th scope="col" className="p-3">Batch</th>
                  <th scope="col" className="p-3">Received</th>
                  <th scope="col" className="p-3">Expiry</th>
                  <th scope="col" className="p-3">Supplier</th>
                  <th scope="col" className="p-3">On hand</th>
                  <th scope="col" className="p-3">Serials</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((batch) => {
                  const status = expiryStatus(batch.expiryDate);
                  const days = daysLeft(batch.expiryDate);

                  return (
                    <tr key={batch.id} className="align-top">
                      <td className="p-3">
                        <p className="font-medium">{batch.productName}</p>
                        <p className="text-xs text-slate-500">{batch.barcode}</p>
                      </td>
                      <td className="p-3 font-mono text-xs">{batch.batchNumber}</td>
                      <td className="p-3 text-slate-600">
                        {formatDate(batch.receivedDate)}
                      </td>
                      <td className="p-3">
                        <p className="font-medium">{formatDate(batch.expiryDate)}</p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${statusStyles[status]}`}
                        >
                          {statusLabels[status]}
                          {days !== null && status !== "OK"
                            ? days < 0
                              ? ` · ${Math.abs(days)}d ago`
                              : ` · ${days}d left`
                            : ""}
                        </span>
                      </td>
                      <td className="p-3 text-slate-600">
                        {batch.supplier ?? "—"}
                      </td>
                      <td className="p-3">
                        <span className="font-semibold">{batch.quantity}</span>
                        <span className="text-xs text-slate-400">
                          {" "}
                          / {batch.initialQuantity}
                        </span>
                      </td>
                      <td className="p-3">
                        {batch.serials.length === 0 ? (
                          <span className="text-xs text-slate-400">None</span>
                        ) : (
                          <details>
                            <summary className="cursor-pointer text-xs font-medium text-indigo-700">
                              {batch.serials.length} tracked
                            </summary>
                            <ul className="mt-2 space-y-1 text-xs text-slate-600">
                              {batch.serials.map((serial) => (
                                <li key={serial.serialNumber} className="font-mono">
                                  {serial.serialNumber}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && visible.length > 0 && (
          <p className="mt-4 text-xs text-slate-400">
            Showing {visible.length} of {batches.length} batches.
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
  tone?: "slate" | "amber" | "red";
}) {
  const toneClass =
    tone === "amber"
      ? "text-amber-700"
      : tone === "red"
        ? "text-red-700"
        : "text-slate-900";

  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}
