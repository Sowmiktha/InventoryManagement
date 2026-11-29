"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  buildReport,
  filterSalesByRange,
  formatCurrency,
  normalizeSales,
  type ReportRange,
  type Sale,
} from "@/lib/format";

type Product = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  minimumStock: number;
  price: number;
  barcode: string | null;
};

const ranges: { label: string; value: ReportRange }[] = [
  { label: "Last 7 days", value: 7 },
  { label: "Last 30 days", value: 30 },
  { label: "Last 90 days", value: 90 },
  { label: "All time", value: 0 },
];

async function fetchReportData(): Promise<{ sales: Sale[]; products: Product[] }> {
  const [salesResponse, productsResponse] = await Promise.all([
    fetch("/api/sales-history"),
    fetch("/api/products"),
  ]);

  if (!salesResponse.ok || !productsResponse.ok) {
    throw new Error("Could not load report data.");
  }

  const [salesData, productsData] = await Promise.all([
    salesResponse.json(),
    productsResponse.json(),
  ]);

  return { sales: normalizeSales(salesData), products: productsData };
}

export default function ReportsPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [range, setRange] = useState<ReportRange>(30);
  const [now, setNow] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const data = await fetchReportData();
      setSales(data.sales);
      setProducts(data.products);
    } catch (loadError) {
      console.error(loadError);
      setError("Could not load reports. Please try again.");
    } finally {
      setNow(new Date());
      setLoading(false);
    }
  }, []);

  const retryData = useCallback(() => {
    setError("");
    setLoading(true);
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void (async () => {
      try {
        const data = await fetchReportData();
        setSales(data.sales);
        setProducts(data.products);
      } catch (loadError) {
        console.error(loadError);
        setError("Could not load reports. Please try again.");
      } finally {
        setNow(new Date());
        setLoading(false);
      }
    })();
  }, []);

  const report = useMemo(
    () =>
      now
        ? buildReport(filterSalesByRange(sales, range, now))
        : buildReport([]),
    [sales, range, now]
  );

  const lowStock = useMemo(
    () =>
      products
        .filter((product) => product.quantity <= product.minimumStock)
        .sort((a, b) => a.quantity - b.quantity),
    [products]
  );

  const maxPaymentTotal = Math.max(
    1,
    ...report.paymentBreakdown.map((item) => item.total)
  );
  const maxProductRevenue = Math.max(
    1,
    ...report.topProducts.map((item) => item.revenue)
  );
  const visiblePayments = report.paymentBreakdown.filter(
    (item) => item.count > 0
  );

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Reports &amp; Analytics</h1>
          <p className="mt-2 text-slate-500">
            Revenue, payment methods, best sellers and low-stock alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Report date range">
          {ranges.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setRange(item.value)}
              aria-pressed={range === item.value}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                range === item.value
                  ? "bg-indigo-600 text-white"
                  : "border bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
          <button
            type="button"
            onClick={retryData}
            disabled={loading}
            className="rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading reports...</p>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Report summary">
            <StatCard label="Revenue" value={formatCurrency(report.totalRevenue)} />
            <StatCard label="Sales" value={report.saleCount} />
            <StatCard label="Units sold" value={report.unitsSold} />
            <StatCard label="Average sale" value={formatCurrency(report.averageSale)} />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border bg-white p-5 shadow-sm">
              <h2 className="text-xl font-bold">Payment methods</h2>
              <p className="mb-5 text-sm text-slate-500">
                Revenue split by payment method.
              </p>
              {visiblePayments.length === 0 ? (
                <p className="text-sm text-slate-500">No sales in this period.</p>
              ) : (
                <div className="space-y-4">
                  {visiblePayments.map((item) => (
                    <div key={item.method}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium">{item.method}</span>
                        <span className="text-slate-500">
                          {formatCurrency(item.total)} · {item.count} sale
                          {item.count === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{
                            width: `${(item.total / maxPaymentTotal) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border bg-white p-5 shadow-sm">
              <h2 className="text-xl font-bold">Top products</h2>
              <p className="mb-5 text-sm text-slate-500">
                Best sellers by sales revenue.
              </p>
              {report.topProducts.length === 0 ? (
                <p className="text-sm text-slate-500">No sales in this period.</p>
              ) : (
                <div className="space-y-4">
                  {report.topProducts.map((item) => (
                    <div key={item.name}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium">{item.name}</span>
                        <span className="text-slate-500">
                          {item.quantity} sold · {formatCurrency(item.revenue)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{
                            width: `${(item.revenue / maxProductRevenue) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <h2 className="text-xl font-bold">Low-stock alerts</h2>
            <p className="mb-5 text-sm text-slate-500">
              Products at or below their minimum stock level.
            </p>
            {lowStock.length === 0 ? (
              <p className="text-sm text-slate-500">All products have healthy stock.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th scope="col" className="p-3">Product</th>
                      <th scope="col" className="p-3">Category</th>
                      <th scope="col" className="p-3">In stock</th>
                      <th scope="col" className="p-3">Minimum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {lowStock.map((product) => (
                      <tr key={product.id}>
                        <td className="p-3 font-medium">{product.name}</td>
                        <td className="p-3">{product.category}</td>
                        <td className="p-3 font-semibold text-red-700">
                          {product.quantity}
                        </td>
                        <td className="p-3">{product.minimumStock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-bold">{value}</p>
    </div>
  );
}
