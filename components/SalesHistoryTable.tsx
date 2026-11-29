"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import InvoiceDownloadLink from "@/components/InvoiceDownloadLink";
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
  /** Re-read sales when a row is expanded so details are never stale. */
  onRefresh?: () => void | Promise<void>;
};

function ComplianceSummary({ sale }: { sale: Sale }) {
  return (
    <div className="mt-3 border-t pt-3">
      <p className="mb-2 font-semibold">Compliance</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <p><strong>Invoice:</strong> {sale.invoiceNumber || "—"}</p>
        <p><strong>Invoice date:</strong> {formatDate(sale.invoiceDate)}</p>
        <p><strong>GSTIN:</strong> {sale.gstin || "—"}</p>
        <p><strong>Place of supply:</strong> {sale.placeOfSupply || "—"}</p>
        <p><strong>GST rate:</strong> {sale.gstRate}%</p>
        <p><strong>Taxable amount:</strong> {formatCurrency(sale.taxableAmount)}</p>
        <p><strong>CGST:</strong> {formatCurrency(sale.cgst)}</p>
        <p><strong>SGST:</strong> {formatCurrency(sale.sgst)}</p>
        <p><strong>IGST:</strong> {formatCurrency(sale.igst)}</p>
        <p><strong>E-way bill:</strong> {sale.ewayBillNumber || "—"}</p>
      </div>
    </div>
  );
}

function BatchTraceability({ sale }: { sale: Sale }) {
  return (
    <div className="mt-3 border-t pt-3">
      <p className="mb-2 font-semibold">Batch &amp; serial traceability</p>
      {sale.items.length === 0 ? (
        <p>No items recorded.</p>
      ) : (
        <div className="space-y-2">
          {sale.items.map((item) => (
            <div key={`${sale.id}-${item.productName}-trace`}>
              <p className="font-medium">{item.productName}</p>
              {item.batches.length === 0 ? (
                <p className="pl-3 text-slate-500">No batch trace recorded.</p>
              ) : (
                item.batches.map((batch) => (
                  <p key={`${sale.id}-${item.productName}-${batch.batchNumber}`} className="pl-3">
                    <strong>Batch {batch.batchNumber}:</strong> {batch.quantity} unit(s)
                    {batch.expiryDate ? ` · Expiry ${formatDate(batch.expiryDate)}` : ""}
                    {" · Serials "}
                    {batch.serialNumbers.length > 0
                      ? batch.serialNumbers.join(", ")
                      : "—"}
                  </p>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SalesHistoryTable({
  sales,
  loading = false,
  retrying = false,
  error = "",
  limit,
  emptyMessage = "No sales recorded yet.",
  onRetry,
  onRefresh,
}: Props) {
  const [expandedSaleIds, setExpandedSaleIds] = useState<Set<number>>(
    () => new Set<number>()
  );
  const visibleSales = limit ? sales.slice(0, limit) : sales;

  useEffect(() => {
    if (expandedSaleIds.size === 0) return;
    const visibleIds = new Set(sales.map((sale) => sale.id));
    const next = new Set([...expandedSaleIds].filter((id) => visibleIds.has(id)));
    if (next.size === expandedSaleIds.size) return;
    queueMicrotask(() => setExpandedSaleIds(next));
  }, [sales, expandedSaleIds]);

  function toggleDetails(id: number) {
    setExpandedSaleIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    void onRefresh?.();
  }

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
            <th scope="col" className="p-3">Invoice</th>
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
                    onClick={() => toggleDetails(sale.id)}
                    aria-expanded={expandedSaleIds.has(sale.id)}
                    aria-controls={`sale-details-${sale.id}`}
                    aria-label={`Order details for sale ${sale.id}`}
                    className="mt-2 text-xs font-medium text-indigo-700 hover:underline"
                  >
                    {expandedSaleIds.has(sale.id) ? "Hide details" : "Details"}
                  </button>
                </td>
                <td className="p-3 text-xs text-slate-600">
                  <div className="font-medium text-slate-700">
                    {sale.invoiceNumber || "—"}
                  </div>
                  {sale.invoiceNumber && (
                    <div>{formatDate(sale.invoiceDate)}</div>
                  )}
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
                  <div className="flex flex-col items-start gap-1">
                    <Link
                      href={`/receipt/${sale.id}`}
                      target="_blank"
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Print receipt
                    </Link>
                    <InvoiceDownloadLink
                      id={sale.id}
                      format="csv"
                      label="CSV"
                      ariaLabel={`Invoice CSV for sale ${sale.id}`}
                      className="text-xs font-medium text-indigo-700 hover:underline"
                    />
                    <InvoiceDownloadLink
                      id={sale.id}
                      format="json"
                      label="JSON"
                      ariaLabel={`Invoice JSON for sale ${sale.id}`}
                      className="text-xs font-medium text-indigo-700 hover:underline"
                    />
                  </div>
                </td>
              </tr>
              {expandedSaleIds.has(sale.id) && (
                <tr id={`sale-details-${sale.id}`} className="bg-slate-50">
                  <td colSpan={7} className="p-3 text-xs text-slate-600">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      <p><strong>Order date:</strong> {formatDateTime(sale.orderDate)}</p>
                      <p><strong>Customer:</strong> {sale.customer || "—"}</p>
                      <p><strong>Ship date:</strong> {formatDate(sale.shipDate)}</p>
                      <p><strong>Created by:</strong> {sale.createdBy || "—"}</p>
                      <p><strong>Bank account:</strong> {sale.bankAccount || "—"}</p>
                    </div>
                    <ComplianceSummary sale={sale} />
                    <BatchTraceability sale={sale} />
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
