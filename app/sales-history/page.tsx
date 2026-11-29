"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SalesHistoryTable from "@/components/SalesHistoryTable";
import { normalizeSales, type Sale } from "@/lib/format";

async function fetchSales(): Promise<Sale[]> {
  const response = await fetch("/api/sales-history");
  if (!response.ok) throw new Error("Could not load sales");
  return normalizeSales(await response.json());
}

export default function SalesHistoryPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadSales = useCallback(async () => {
    try {
      setSales(await fetchSales());
    } catch {
      setError("Failed to load sales history.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retrySales = useCallback(() => {
    setError("");
    setLoading(true);
    void loadSales();
  }, [loadSales]);

  useEffect(() => {
    void (async () => {
      try {
        setSales(await fetchSales());
      } catch {
        setError("Failed to load sales history.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filteredSales = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return sales;

    return sales.filter((sale) =>
      [
        `#${sale.id}`,
        sale.paymentMethod,
        sale.createdAt ?? "",
        ...sale.items.map((item) => item.productName),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [sales, search]);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Sales History</h1>
        <p className="mt-2 text-slate-500">
          View all completed StockPilot transactions and print receipts.
        </p>
      </div>

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Transactions</h2>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search sale, product or payment..."
            aria-label="Search sales"
            className="w-full max-w-xs rounded-lg border px-4 py-2 outline-none focus:border-indigo-500"
          />
        </div>

        <SalesHistoryTable
          sales={filteredSales}
          loading={loading}
          retrying={loading}
          error={error}
          emptyMessage={
            search.trim()
              ? "No sales match your search."
              : "No sales recorded yet."
          }
          onRetry={retrySales}
          onRefresh={loadSales}
        />
      </section>
    </main>
  );
}
