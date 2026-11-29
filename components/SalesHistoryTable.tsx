"use client";

import Link from "next/link";
import { formatCurrency, formatDateTime, type Sale } from "@/lib/format";

type Props = {
  sales: Sale[];
  loading?: boolean;
  retrying?: boolean;
  error?: string;
  limit?: number;
  emptyMessage?: string;
  onRetry?: () => void;
};

export default function SalesHistoryTable({
  sales,
  loading = false,
  retrying = false,
  error = "",
  limit,
  emptyMessage = "No sales recorded yet.",
  onRetry,
}: Props) {
  const visibleSales = limit ? sales.slice(0, limit) : sales;

  if (loading) {
    return <p className="text-sm text-slate-500">Loading sales history...</p>;
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            {retrying ? "Retrying..." : "Retry"}
          </button>
        )}
      </div>
    );
  }

  if (visibleSales.length === 0) {
    return <p className="text-sm text-slate-500">{emptyMessage}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-500">
          <tr>
            <th scope="col" className="p-3">Sale</th>
            <th scope="col" className="p-3">Date</th>
            <th scope="col" className="p-3">Products</th>
            <th scope="col" className="p-3">Payment</th>
            <th scope="col" className="p-3">Total</th>
            <th scope="col" className="p-3">Receipt</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {visibleSales.map((sale) => (
            <tr key={sale.id} className="align-top">
              <td className="p-3 font-semibold">#{sale.id}</td>
              <td className="p-3">{formatDateTime(sale.createdAt)}</td>
              <td className="p-3">
                {sale.items.length === 0
                  ? "—"
                  : sale.items.map((item) => (
                      <p key={`${sale.id}-${item.productName}`}>
                        {item.productName} × {item.quantity}
                      </p>
                    ))}
              </td>
              <td className="p-3">{sale.paymentMethod}</td>
              <td className="p-3 font-medium">
                {formatCurrency(sale.totalAmount)}
              </td>
              <td className="p-3">
                <Link
                  href={`/receipt/${sale.id}`}
                  target="_blank"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Print receipt
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
