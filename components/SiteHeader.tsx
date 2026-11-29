"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { reloadPage } from "@/lib/browser";

const navigation = [
  { href: "/", label: "Inventory" },
  { href: "/sales", label: "New sale" },
  { href: "/sales-history", label: "Sales History" },
  { href: "/reports", label: "Reports" },
];

export default function SiteHeader() {
  const pathname = usePathname();

  // Receipts open in a new tab and are meant to be printed, not navigated.
  if (pathname.startsWith("/receipt/")) return null;

  return (
    <header className="no-print border-b bg-white px-6 py-5">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="StockPilot home"
          onClick={(event) => {
            if (pathname === "/") {
              event.preventDefault();
              reloadPage();
            }
          }}
          className="flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="rounded-xl bg-indigo-600 p-3 text-white">📦</div>
          <div>
            <p className="text-xl font-bold">StockPilot</p>
            <p className="text-sm text-slate-500">
              Inventory Management System
            </p>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {navigation.map((item) => {
            const active = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-3 py-2 ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
