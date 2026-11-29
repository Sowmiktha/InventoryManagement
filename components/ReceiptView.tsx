"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import InvoiceDownloadLink from "@/components/InvoiceDownloadLink";
import PrintButton from "@/components/PrintButton";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  normalizeSales,
  type Sale,
} from "@/lib/format";

type Status = "loading" | "ready" | "not-found" | "error";

async function fetchReceipt(id: string): Promise<Sale | null> {
  const response = await fetch("/api/sales-history");
  if (!response.ok) throw new Error("Could not load receipt.");

  const receiptId = Number(id);
  return (
    normalizeSales(await response.json()).find((sale) => sale.id === receiptId) ??
    null
  );
}

function ReceiptMessage({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <main className="mx-auto max-w-2xl p-10 text-center">
      <p role="alert" className="font-medium text-red-700">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="rounded-lg border px-4 py-2 font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            {retrying ? "Retrying..." : "Retry"}
          </button>
        )}
        <Link
          href="/sales-history"
          className="rounded-lg border px-4 py-2 font-medium text-indigo-700 hover:bg-slate-50"
        >
          Back to Sales History
        </Link>
      </div>
    </main>
  );
}

function ReceiptDocument({ sale }: { sale: Sale }) {
  return (
    <main className="receipt-print mx-auto max-w-2xl p-8">
      <div className="receipt-paper rounded-xl border bg-white p-8 text-black">
        <h1 className="text-center text-3xl font-bold">StockPilot</h1>
        <p className="mt-2 text-center text-gray-500">Sales Receipt</p>

        <hr className="my-6" />

        <p>
          <strong>Receipt No:</strong> #{sale.id}
        </p>
        <p>
          <strong>Invoice:</strong> {sale.invoiceNumber || "—"}
        </p>
        <p>
          <strong>Date:</strong> {formatDateTime(sale.createdAt)}
        </p>
        <p>
          <strong>Invoice date:</strong> {formatDate(sale.invoiceDate)}
        </p>
        <p>
          <strong>GSTIN:</strong> {sale.gstin || "—"}
        </p>
        <p>
          <strong>Payment:</strong> {sale.paymentMethod}
        </p>

        <div className="mt-4 grid gap-1 text-sm">
          <p><strong>Order date:</strong> {formatDateTime(sale.orderDate)}</p>
          <p><strong>Customer:</strong> {sale.customer || "—"}</p>
          <p><strong>Ship date:</strong> {formatDate(sale.shipDate)}</p>
          <p><strong>Created by:</strong> {sale.createdBy || "—"}</p>
          <p><strong>Bank account:</strong> {sale.bankAccount || "—"}</p>
          <p><strong>Place of supply:</strong> {sale.placeOfSupply || "—"}</p>
          <p><strong>E-way bill:</strong> {sale.ewayBillNumber || "—"}</p>
        </div>

        <table className="mt-6 w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[40%]" />
            <col className="w-[12%]" />
            <col className="w-[24%]" />
            <col className="w-[24%]" />
          </colgroup>

          <thead>
            <tr className="border-b">
              <th scope="col" className="px-2 py-3 text-left">
                Product
              </th>
              <th scope="col" className="px-2 py-3 text-center">
                Qty
              </th>
              <th scope="col" className="px-2 py-3 text-right">
                Price
              </th>
              <th scope="col" className="px-2 py-3 text-right">
                Subtotal
              </th>
            </tr>
          </thead>

          <tbody>
            {sale.items.map((item) => (
              <tr key={`${sale.id}-${item.productName}`} className="border-b">
                <td className="break-words px-2 py-3">{item.productName}</td>
                <td className="px-2 py-3 text-center">{item.quantity}</td>
                <td className="px-2 py-3 text-right">
                  {formatCurrency(item.priceAtSale)}
                </td>
                <td className="px-2 py-3 text-right">
                  {formatCurrency(item.subtotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm">
          <p className="mb-1 font-semibold">GST breakup</p>
          <div className="grid gap-1 sm:grid-cols-2">
            <p><strong>GST rate:</strong> {sale.gstRate}%</p>
            <p><strong>Taxable amount:</strong> {formatCurrency(sale.taxableAmount)}</p>
            <p><strong>CGST:</strong> {formatCurrency(sale.cgst)}</p>
            <p><strong>SGST:</strong> {formatCurrency(sale.sgst)}</p>
            <p><strong>IGST:</strong> {formatCurrency(sale.igst)}</p>
          </div>
        </div>

        <div className="mt-4 text-sm">
          <p className="mb-1 font-semibold">Batch &amp; serial traceability</p>
          {sale.items.length === 0 ? (
            <p>No items recorded.</p>
          ) : (
            sale.items.map((item) => (
              <div key={`${sale.id}-${item.productName}-trace`} className="mb-2">
                <p className="font-medium">{item.productName}</p>
                {item.batches.length === 0 ? (
                  <p className="pl-3 text-gray-500">No batch trace recorded.</p>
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
            ))
          )}
        </div>

        <div className="mt-6 text-right text-2xl font-bold">
          Total: {formatCurrency(sale.totalAmount)}
        </div>

        <p className="mt-8 text-center text-gray-500">
          Thank you for shopping!
        </p>
      </div>

      <div className="no-print mt-6 flex flex-wrap items-center justify-center gap-3">
        <PrintButton />
        <InvoiceDownloadLink
          id={sale.id}
          format="csv"
          label="Download invoice CSV"
          ariaLabel="Download invoice CSV"
          className="rounded-lg border bg-white px-6 py-3 font-medium text-indigo-700 hover:bg-slate-50"
        />
        <InvoiceDownloadLink
          id={sale.id}
          format="json"
          label="Download invoice JSON"
          ariaLabel="Download invoice JSON"
          className="rounded-lg border bg-white px-6 py-3 font-medium text-indigo-700 hover:bg-slate-50"
        />
        <Link
          href="/sales-history"
          className="rounded-lg border bg-white px-6 py-3 font-medium text-indigo-700 hover:bg-slate-50"
        >
          Back to Sales History
        </Link>
      </div>
    </main>
  );
}

export default function ReceiptView({ id }: { id: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [sale, setSale] = useState<Sale | null>(null);
  const [retrying, setRetrying] = useState(false);

  const loadReceipt = useCallback(async () => {
    try {
      const found = await fetchReceipt(id);
      setSale(found);
      setStatus(found ? "ready" : "not-found");
    } catch {
      setStatus("error");
    } finally {
      setRetrying(false);
    }
  }, [id]);

  useEffect(() => {
    if (!/^\d+$/.test(id)) return;
    queueMicrotask(() => {
      void loadReceipt();
    });
  }, [id, loadReceipt]);

  function retry() {
    setRetrying(true);
    setStatus("loading");
    void loadReceipt();
  }

  if (!/^\d+$/.test(id)) {
    return <ReceiptMessage message="Invalid receipt number." />;
  }

  if (status === "loading") {
    return <div className="p-10 text-center">Loading receipt...</div>;
  }

  if (status === "error") {
    return (
      <ReceiptMessage
        message="Could not load this receipt."
        onRetry={retry}
        retrying={retrying}
      />
    );
  }

  if (status === "not-found" || !sale) {
    return <ReceiptMessage message="Receipt not found." />;
  }

  return <ReceiptDocument sale={sale} />;
}
