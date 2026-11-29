"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
          <strong>Date:</strong> {formatDateTime(sale.createdAt)}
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

        <div className="mt-6 text-right text-2xl font-bold">
          Total: {formatCurrency(sale.totalAmount)}
        </div>

        <p className="mt-8 text-center text-gray-500">
          Thank you for shopping!
        </p>
      </div>

      <div className="no-print mt-6 flex flex-wrap items-center justify-center gap-3">
        <PrintButton />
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

    void (async () => {
      try {
        const found = await fetchReceipt(id);
        setSale(found);
        setStatus(found ? "ready" : "not-found");
      } catch {
        setStatus("error");
      }
    })();
  }, [id]);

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
