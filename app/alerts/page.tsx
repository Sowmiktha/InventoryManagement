"use client";

import LowStockPanel from "@/components/LowStockPanel";
import RequireAuth from "@/components/RequireAuth";

export default function AlertsPage() {
  return (
    <RequireAuth permission="products:read">
      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div>
          <h1 className="text-3xl font-bold">Reorder Alerts</h1>
          <p className="mt-2 text-slate-500">
            Demand-based replenishment suggestions using recent sales, reorder
            points and supplier lead time.
          </p>
        </div>

        <LowStockPanel />
      </main>
    </RequireAuth>
  );
}
