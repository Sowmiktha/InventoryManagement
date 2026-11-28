
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type StockAlert = {
  productId: number;
  productName: string;
  barcode: string | null;
  quantity: number;
  minimumStock: number;
  severity: "LOW_STOCK" | "OUT_OF_STOCK";
  suggestedQuantity: number;
  supplierId: number | null;
  supplierName: string | null;
  companyName: string | null;
  supplierEmail: string | null;
  supplierPhone: string | null;
};

export default function NotificationsPage() {
  const [notifications, setNotifications] =
    useState<StockAlert[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

 async function loadNotifications() {
  setRefreshing(true);

  try {
    const response = await fetch("/api/notifications", {
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error);
    }

    setNotifications(data.notifications);
    setLastUpdated(new Date().toLocaleTimeString());
    setError("");

  } catch {
    setError("Could not load notifications.");
  } finally {
    setLoading(false);
    setRefreshing(false);
  }
}
  useEffect(() => {
    loadNotifications();

   const timer = window.setInterval(
  loadNotifications,
  300000
);
    return () => window.clearInterval(timer);
  }, []);

  function createMessage(alert: StockAlert) {
    return `Hello ${alert.supplierName || "Supplier"},

We would like to request restocking of the following product:

Product: ${alert.productName}
Barcode: ${alert.barcode || "Not available"}
Required quantity: ${alert.suggestedQuantity} units

Please confirm availability, pricing and expected delivery date.

Thank you,
StockPilot Management`;
  }

  function emailLink(alert: StockAlert) {
    const subject = encodeURIComponent(
      `Restocking Request - ${alert.productName}`
    );

    const body = encodeURIComponent(
      createMessage(alert)
    );

    return `mailto:${alert.supplierEmail}?subject=${subject}&body=${body}`;
  }

  function whatsappLink(alert: StockAlert) {
    const phone = (alert.supplierPhone || "")
      .replace(/[\s()+-]/g, "");

    if (!/^[1-9]\d{9,14}$/.test(phone)) {
      return null;
    }

    const message = encodeURIComponent(
      createMessage(alert)
    );

    return `https://wa.me/${phone}?text=${message}`;
  }

  const outOfStock = notifications.filter(
    (alert) => alert.severity === "OUT_OF_STOCK"
  ).length;

  const lowStock = notifications.filter(
    (alert) => alert.severity === "LOW_STOCK"
  ).length;

  return (
    <main className="min-h-screen bg-slate-100 p-6 text-slate-900">

      <div className="mx-auto max-w-6xl">

        <Link
          href="/"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="my-6 flex flex-wrap items-center justify-between gap-4">

          <div>
            <h1 className="text-3xl font-bold">
              Notification Centre
            </h1>

            <p className="mt-1 text-slate-500">
              Automatic inventory alerts and restocking requests.
            </p>
          </div>

         <button
  onClick={loadNotifications}
  disabled={refreshing}
  className="rounded-lg bg-indigo-600 px-5 py-3 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
>
  {refreshing ? "Refreshing..." : "Refresh Notifications"}
</button>

        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-slate-500">Total Alerts</p>
            <p className="mt-2 text-3xl font-bold">
              {notifications.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-slate-500">Low Stock</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {lowStock}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-slate-500">Out of Stock</p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {outOfStock}
            </p>
          </div>

        </div>

        <p className="mb-4 text-sm text-slate-500">
          Automatically refreshes every 5 minutes.
          {lastUpdated && ` Last updated: ${lastUpdated}`}
        </p>

        {error && (
          <div className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p>Loading notifications...</p>
        ) : error && notifications.length === 0 ? (
          <p>Notification data is currently unavailable.</p>
        ) : notifications.length === 0 ? (
          <div className="rounded-xl bg-green-50 p-10 text-center text-green-700">
            No active stock alerts.
            All products are above their minimum stock levels.
          </div>
        ) : (
          <div className="space-y-4">

            {notifications.map((alert) => (
              <div
                key={alert.productId}
                className="rounded-xl border-l-4 border-red-500 bg-white p-6 shadow-sm"
              >

                <div className="flex flex-wrap items-center justify-between gap-3">

                  <h2 className="text-xl font-bold">
                    {alert.productName}
                  </h2>

                  <span className="rounded-full bg-red-100 px-4 py-1 text-sm font-medium text-red-700">
                    {alert.severity === "OUT_OF_STOCK"
                      ? "Out of Stock"
                      : "Low Stock"}
                  </span>

                </div>

                <p className="mt-2 text-sm text-slate-500">
                  Barcode: {alert.barcode || "Not available"}
                </p>

                <div className="my-5 grid gap-3 sm:grid-cols-3">

                  <div className="rounded-lg bg-red-50 p-3">
                    <p className="text-sm text-slate-500">
                      Current Stock
                    </p>
                    <p className="text-2xl font-bold text-red-600">
                      {alert.quantity}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-100 p-3">
                    <p className="text-sm text-slate-500">
                      Minimum Stock
                    </p>
                    <p className="text-2xl font-bold">
                      {alert.minimumStock}
                    </p>
                  </div>

                  <div className="rounded-lg bg-indigo-50 p-3">
                    <p className="text-sm text-slate-500">
                      Suggested Order
                    </p>
                    <p className="text-2xl font-bold text-indigo-600">
                      {alert.suggestedQuantity}
                    </p>
                  </div>

                </div>

                {alert.supplierId ? (
                  <div>

                    <h3 className="font-semibold">
                      Assigned Supplier
                    </h3>

                    <p className="mt-1">
                      {alert.supplierName}
                    </p>

                    <p className="text-sm text-slate-500">
                      {alert.companyName}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-3">

                      {alert.supplierEmail && (
                        <a
                          href={emailLink(alert)}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-white"
                        >
                          Email Supplier
                        </a>
                      )}

                      {whatsappLink(alert) && (
                        <a
                          href={whatsappLink(alert)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-green-600 px-4 py-2 text-white"
                        >
                          WhatsApp Supplier
                        </a>
                      )}

                      <Link
                        href="/suppliers"
                        className="rounded-lg border border-slate-300 px-4 py-2"
                      >
                        Manage Supplier
                      </Link>

                    </div>

                  </div>
                ) : (
                  <div className="rounded-lg bg-amber-50 p-4">

                    <p className="text-amber-800">
                      No supplier assigned to this product.
                    </p>

                    <Link
                      href="/suppliers"
                      className="mt-2 inline-block text-indigo-600 hover:underline"
                    >
                      Assign Supplier
                    </Link>

                  </div>
                )}

              </div>
            ))}

          </div>
        )}

      </div>

    </main>
  );
}
