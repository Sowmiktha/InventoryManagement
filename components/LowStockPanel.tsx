"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDateTime } from "@/lib/format";
import {
  playLowStockAlert,
  readLowStockMutePreference,
  writeLowStockMutePreference,
} from "@/lib/lowStockSound";

type ForecastStatus = "LOW" | "WATCH" | "OK";

type AlertForecast = {
  id: number;
  name: string;
  quantity: number;
  minimumStock: number;
  reorderPoint: number;
  maxStock: number;
  leadTimeDays: number;
  averageDailySales: number;
  daysOfCover: number | null;
  reorderQuantity: number;
  status: ForecastStatus;
};

type AlertsResponse = {
  generatedAt: string;
  lowStockCount: number;
  watchCount: number;
  forecasts: AlertForecast[];
};

type Props = {
  /** Change this when stock changes to force a fresh alerts request. */
  refreshToken?: number;
};

function asNumber(value: unknown): number {
  const converted = typeof value === "number" ? value : Number(value);
  return Number.isFinite(converted) ? converted : 0;
}

function normalizeForecast(value: unknown): AlertForecast | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const name = typeof row.name === "string" ? row.name.trim() : "";
  if (!Number.isInteger(id) || id <= 0 || !name) return null;

  const rawStatus = row.status;
  const status: ForecastStatus =
    rawStatus === "LOW" || rawStatus === "WATCH" || rawStatus === "OK"
      ? rawStatus
      : "OK";

  const rawCover = row.daysOfCover;
  const daysOfCover =
    rawCover === null || rawCover === undefined ? null : asNumber(rawCover);

  return {
    id,
    name,
    quantity: asNumber(row.quantity),
    minimumStock: asNumber(row.minimumStock),
    reorderPoint: asNumber(row.reorderPoint),
    maxStock: asNumber(row.maxStock),
    leadTimeDays: asNumber(row.leadTimeDays),
    averageDailySales: asNumber(row.averageDailySales),
    daysOfCover,
    reorderQuantity: asNumber(row.reorderQuantity),
    status,
  };
}

async function fetchAlerts(): Promise<AlertsResponse> {
  const response = await fetch("/api/alerts", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load low-stock alerts.");

  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid alerts response.");
  }

  const row = data as Record<string, unknown>;
  if (!Array.isArray(row.forecasts)) {
    throw new Error("Invalid alerts response.");
  }

  const forecasts = row.forecasts
    .map(normalizeForecast)
    .filter((item): item is AlertForecast => item !== null);

  return {
    generatedAt: typeof row.generatedAt === "string" ? row.generatedAt : "",
    lowStockCount: asNumber(
      row.lowStockCount ?? forecasts.filter((item) => item.status === "LOW").length
    ),
    watchCount: asNumber(
      row.watchCount ?? forecasts.filter((item) => item.status === "WATCH").length
    ),
    forecasts,
  };
}

function formatCover(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return "No sales data";
  return `${days.toFixed(1)} days`;
}

export default function LowStockPanel({ refreshToken = 0 }: Props) {
  const [alerts, setAlerts] = useState<AlertsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);

  const mutedRef = useRef(false);
  const muteReadyRef = useRef(false);
  const requestRef = useRef(0);
  const previousLowIdsRef = useRef<Set<number> | null>(null);

  useEffect(() => {
    const saved = readLowStockMutePreference();
    mutedRef.current = saved;
    muteReadyRef.current = true;
    queueMicrotask(() => setMuted(saved));
  }, []);

  const loadAlerts = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");

    try {
      const result = await fetchAlerts();
      if (requestId !== requestRef.current) return;

      const lowIds = result.forecasts
        .filter((item) => item.status === "LOW")
        .map((item) => item.id);
      const previousLowIds = previousLowIdsRef.current;

      if (
        previousLowIds !== null &&
        muteReadyRef.current &&
        !mutedRef.current &&
        lowIds.some((id) => !previousLowIds.has(id))
      ) {
        void playLowStockAlert();
      }

      previousLowIdsRef.current = new Set(lowIds);
      setAlerts(result);
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      console.error(loadError);
      setError("Could not load low-stock alerts. Please try again.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadAlerts();
    });
  }, [loadAlerts, refreshToken]);

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    writeLowStockMutePreference(next);
  }

  const watched = alerts
    ? alerts.forecasts
        .filter((item) => item.status === "LOW" || item.status === "WATCH")
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === "LOW" ? -1 : 1;
          return b.reorderQuantity - a.reorderQuantity;
        })
    : [];

  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm" aria-label="Low-stock alerts">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Low-stock alerts</h2>
          <p className="text-sm text-slate-500">
            Reorder suggestions based on recent sales and supplier lead time.
          </p>
          {alerts && (
            <p className="mt-2 text-sm font-medium" aria-live="polite">
              <span className="text-red-700">{alerts.lowStockCount} LOW</span>
              {" · "}
              <span className="text-amber-700">{alerts.watchCount} WATCH</span>
              <span className="font-normal text-slate-400">
                {" · Updated "}
                {formatDateTime(alerts.generatedAt)}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void playLowStockAlert()}
            className="rounded-lg border border-indigo-200 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
          >
            Play alert sound
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            {muted ? "Unmute alerts" : "Mute alerts"}
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : loading || !alerts ? (
        <p className="text-sm text-slate-500">Loading low-stock alerts...</p>
      ) : watched.length === 0 ? (
        <p className="text-sm text-slate-500">All stock levels are healthy.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th scope="col" className="p-3">Product</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">In stock</th>
                <th scope="col" className="p-3">Min / Reorder / Max</th>
                <th scope="col" className="p-3">Lead</th>
                <th scope="col" className="p-3">Days of cover</th>
                <th scope="col" className="p-3">Suggested reorder</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {watched.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="p-3 font-semibold">{item.name}</td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        item.status === "LOW"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="p-3">{item.quantity}</td>
                  <td className="p-3 text-xs text-slate-600">
                    {item.minimumStock} / {item.reorderPoint || item.minimumStock} /{" "}
                    {item.maxStock || "—"}
                  </td>
                  <td className="p-3">{item.leadTimeDays}d</td>
                  <td className="p-3">{formatCover(item.daysOfCover)}</td>
                  <td className="p-3 font-semibold text-indigo-700">
                    {item.reorderQuantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
