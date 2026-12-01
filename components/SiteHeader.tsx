"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth, useCan } from "@/components/AuthProvider";
import { reloadPage } from "@/lib/browser";

const navigation = [
  { href: "/", label: "Inventory" },
  { href: "/sales", label: "New sale" },
  { href: "/sales-history", label: "Sales History" },
  { href: "/reports", label: "Reports" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, refresh } = useAuth();
  const can = useCan();
  const canManageUsers = can("users:read");
  const canManageIntegrations = can("integrations:write");
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Receipts open in a new tab and are meant to be printed, not navigated.
  if (pathname.startsWith("/receipt/")) return null;

  // The login page renders its own full-screen shell + header.
  if (pathname === "/login") return null;

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
      await refresh();
      setProfileOpen(false);
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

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
          className="flex shrink-0 items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="rounded-xl bg-indigo-600 p-3 text-white">📦</div>
          <div>
            <p className="text-xl font-bold">StockPilot</p>
            <p className="text-sm text-slate-500">
              Inventory Management System
            </p>
          </div>
        </Link>

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <nav
            aria-label="Main navigation"
            className="flex flex-wrap items-center gap-2 text-sm font-medium"
          >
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

          <Link
            href="/support"
            aria-label="Support"
            title="Support"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span aria-hidden="true">🛟</span>
            <span>Support</span>
          </Link>

          <div className="relative flex shrink-0 items-center">
            <button
              type="button"
              aria-label="Profile"
              aria-expanded={profileOpen}
              aria-controls="profile-menu"
              title="Profile"
              onClick={() => setProfileOpen((open) => !open)}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border bg-white text-lg text-slate-600 hover:bg-slate-50 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span aria-hidden="true">👤</span>
            </button>

            {profileOpen && (
              <div
                id="profile-menu"
                className="absolute right-0 top-full z-20 mt-2 w-56 rounded-xl border bg-white p-2 shadow-lg"
                onKeyDown={(event) => {
                  if (event.key === "Escape") setProfileOpen(false);
                }}
              >
                {user && (
                  <div className="border-b px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-700">
                      {user.name}
                    </p>
                    <p className="text-xs text-slate-500">{user.role}</p>
                  </div>
                )}
                <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Account
                </p>
                <Link
                  href="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
                >
                  My profile
                </Link>
                {canManageUsers && (
                  <Link
                    href="/users"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
                  >
                    Manage users
                  </Link>
                )}
                {canManageIntegrations && (
                  <Link
                    href="/integrations"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
                  >
                    Integrations
                  </Link>
                )}
                {user ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={signingOut}
                    className="mt-1 block w-full rounded-lg border-t px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    {signingOut ? "Signing out..." : "Sign out"}
                  </button>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 block rounded-lg border-t px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    Sign in
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
