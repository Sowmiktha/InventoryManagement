"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  type Sale,
} from "@/lib/format";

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
  const [expandedSaleId, setExpandedSaleId] = useState<number | null>(null);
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
            <Fragment key={sale.id}>
              <tr className="align-top">
                <td className="p-3 font-semibold">
                  <div>#{sale.id}</div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSaleId((current) =>
                        current === sale.id ? null : sale.id
                      )
                    }
                    aria-expanded={expandedSaleId === sale.id}
                    aria-label={`Order details for sale ${sale.id}`}
                    className="mt-2 text-xs font-medium text-indigo-700 hover:underline"
                  >
                    {expandedSaleId === sale.id ? "Hide details" : "Details"}
                  </button>
                </td>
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
              {expandedSaleId === sale.id && (
                <tr className="bg-slate-50">
                  <td colSpan={6} className="p-3 text-xs text-slate-600">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      <p><strong>Order date:</strong> {formatDateTime(sale.orderDate)}</p>
                      <p><strong>Customer:</strong> {sale.customer || "—"}</p>
                      <p><strong>Ship date:</strong> {formatDate(sale.shipDate)}</p>
                      <p><strong>Created by:</strong> {sale.createdBy || "—"}</p>
                      <p><strong>Bank account:</strong> {sale.bankAccount || "—"}</p>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
