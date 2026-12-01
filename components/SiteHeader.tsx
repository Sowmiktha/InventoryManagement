"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useAuth, useCan } from "@/components/AuthProvider";
import ThemeToggle from "@/components/ThemeToggle";
import { reloadPage } from "@/lib/browser";

const navigation = [
  { href: "/", label: "Inventory" },
  { href: "/sales", label: "New sale" },
  { href: "/sales-history", label: "Sales History" },
  { href: "/reports", label: "Reports" },
];

type MenuItem = { href: string; label: string; icon: string };
type MenuSection = { title: string; items: MenuItem[] };

function matchesQuery(item: MenuItem, query: string) {
  if (!query) return true;
  return `${item.label} ${item.href}`.toLowerCase().includes(query);
}

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, refresh } = useAuth();
  const can = useCan();
  const canManageUsers = can("users:read");
  const canManageIntegrations = can("integrations:write");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  const [menuQuery, setMenuQuery] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLElement>(null);
  const menuSearchRef = useRef<HTMLInputElement>(null);

  // A navigation (including back/forward) closes the drawer.
  const drawerOpen = menuOpen && menuPath === pathname;

  // Lock page scrolling, focus menu search and support keyboard shortcuts.
  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menuSearchRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      const searchShortcut =
        !isTyping &&
        (event.key === "/" ||
          ((event.metaKey || event.ctrlKey) &&
            event.key.toLowerCase() === "k"));

      if (searchShortcut) {
        event.preventDefault();
        menuSearchRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  // Receipts open in a new tab and are meant to be printed, not navigated.
  if (pathname.startsWith("/receipt/")) return null;

  // The login page renders its own full-screen shell + header.
  if (pathname === "/login") return null;

  function closeMenu() {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }

  function openMenu() {
    setMenuPath(pathname);
    setMenuQuery("");
    setMenuOpen(true);
  }

  function trapFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;

    const focusable = menuPanelRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable || focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
      await refresh();
      setMenuOpen(false);
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  const accountLinks: MenuItem[] = [
    { href: "/profile", label: "My Profile", icon: "👤" },
    { href: "/support", label: "Support", icon: "🛟" },
  ];

  const menuSections: MenuSection[] = [
    {
      title: "Overview",
      items: [
        { href: "/alerts", label: "Reorder Alerts", icon: "🔔" },
        { href: "/purchase-orders", label: "Purchase Orders", icon: "🛒" },
      ],
    },
    {
      title: "Inventory Control",
      items: [
        { href: "/movements", label: "Stock Movements", icon: "🔄" },
        { href: "/batches", label: "Batches & Expiry", icon: "🧾" },
      ],
    },
  ];

  if (canManageUsers || canManageIntegrations) {
    menuSections.push({
      title: "Administration",
      items: [
        ...(canManageUsers
          ? [{ href: "/users", label: "Users & Roles", icon: "👥" }]
          : []),
        ...(canManageIntegrations
          ? [{ href: "/integrations", label: "Integrations", icon: "🔌" }]
          : []),
      ],
    });
  }

  const query = menuQuery.trim().toLowerCase();
  const filteredSections = menuSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => matchesQuery(item, query)),
    }))
    .filter((section) => section.items.length > 0);
  const filteredAccountLinks = accountLinks.filter((item) =>
    matchesQuery(item, query)
  );
  const noResults =
    filteredSections.length === 0 && filteredAccountLinks.length === 0;
  const userInitials = user
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "";

  return (
    <>
      <header className="no-print app-header">
        <div className="app-header-inner">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              aria-controls="app-menu"
              title="Menu"
              onClick={openMenu}
              className="icon-button"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-5 w-5"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <Link
              href="/"
              aria-label="StockPilot home"
              onClick={(event) => {
                if (pathname === "/") {
                  event.preventDefault();
                  reloadPage();
                }
              }}
              className="brand-link"
            >
              <div className="brand-mark" aria-hidden="true">
                📦
              </div>
              <div className="min-w-0">
                <p className="brand-title">StockPilot</p>
                <p className="brand-sub">Inventory Management System</p>
              </div>
            </Link>
          </div>

          <nav aria-label="Main navigation" className="top-nav">
            {navigation.map((item) => {
              const active = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`nav-link ${active ? "is-active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {drawerOpen && (
        <div className="no-print">
          <div
            className="menu-backdrop fixed inset-0 z-40"
            aria-hidden="true"
            onClick={closeMenu}
          />

          <aside
            id="app-menu"
            ref={menuPanelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Main menu"
            onKeyDown={trapFocus}
            className="menu-drawer fixed inset-y-0 left-0 z-50 flex flex-col"
          >
            <div className="sidebar-header">
              <Link
                href="/"
                aria-label="StockPilot home"
                onClick={(event) => {
                  closeMenu();
                  if (pathname === "/") {
                    event.preventDefault();
                    reloadPage();
                  }
                }}
                className="sidebar-brand"
              >
                <div className="brand-mark brand-mark-sm" aria-hidden="true">
                  📦
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-bold leading-tight">
                    StockPilot
                  </p>
                  <p className="truncate text-xs">Inventory Management</p>
                </div>
              </Link>

              <button
                ref={menuCloseRef}
                type="button"
                aria-label="Close menu"
                onClick={closeMenu}
                className="sidebar-close"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="h-5 w-5"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="sidebar-search-wrap">
              <div className="sidebar-search">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="h-4 w-4 shrink-0 text-slate-400"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  ref={menuSearchRef}
                  type="search"
                  value={menuQuery}
                  onChange={(event) => setMenuQuery(event.target.value)}
                  aria-label="Search menu"
                  placeholder="Search features..."
                  autoComplete="off"
                />
                {menuQuery ? (
                  <button
                    type="button"
                    aria-label="Clear menu search"
                    onClick={() => {
                      setMenuQuery("");
                      menuSearchRef.current?.focus();
                    }}
                    className="sidebar-search-clear"
                  >
                    ×
                  </button>
                ) : (
                  <kbd aria-hidden="true">/</kbd>
                )}
              </div>
              <p className="sidebar-hint">
                Jump to any feature instantly · <kbd>/</kbd> to focus
              </p>
            </div>

            <div className="sidebar-scroll">
              {user && (
                <div className="sidebar-user">
                  <span className="avatar" aria-hidden="true">
                    {userInitials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-700">
                      {user.name}
                    </p>
                    <p className="text-xs uppercase tracking-wide text-slate-500">
                      {user.role}
                    </p>
                  </div>
                  <span className="online-dot" aria-label="Signed in" />
                </div>
              )}

              {noResults ? (
                <div className="sidebar-empty">
                  <p className="font-semibold">No matching features</p>
                  <p className="mt-1 text-xs">
                    Try “stock”, “orders”, “users” or “batches”.
                  </p>
                </div>
              ) : (
                <>
                  {filteredSections.map((section) => (
                    <div key={section.title} className="menu-group">
                      <p className="menu-section-title">{section.title}</p>
                      <nav
                        aria-label={`${section.title} navigation`}
                        className="menu-list"
                      >
                        {section.items.map((item) => {
                          const active = pathname === item.href;

                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              aria-current={active ? "page" : undefined}
                              onClick={closeMenu}
                              className={`menu-item ${active ? "is-active" : ""}`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span className="menu-item-icon" aria-hidden="true">
                                  {item.icon}
                                </span>
                                <span className="menu-item-label truncate">
                                  {item.label}
                                </span>
                              </span>
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="menu-item-chevron shrink-0"
                              >
                                <path d="M9 18l6-6-6-6" />
                              </svg>
                            </Link>
                          );
                        })}
                      </nav>
                    </div>
                  ))}

                  {filteredAccountLinks.length > 0 && (
                    <div className="menu-group">
                      <p className="menu-section-title">Account</p>
                      <nav
                        aria-label="Sidebar account navigation"
                        className="menu-list"
                      >
                        {filteredAccountLinks.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            aria-current={
                              pathname === item.href ? "page" : undefined
                            }
                            onClick={closeMenu}
                            className={`menu-item ${
                              pathname === item.href ? "is-active" : ""
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="menu-item-icon" aria-hidden="true">
                                {item.icon}
                              </span>
                              <span className="menu-item-label truncate">
                                {item.label}
                              </span>
                            </span>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="menu-item-chevron shrink-0"
                            >
                              <path d="M9 18l6-6-6-6" />
                            </svg>
                          </Link>
                        ))}
                      </nav>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="sidebar-footer">
              <ThemeToggle />
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  disabled={signingOut}
                  className="btn-signout"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <path d="M16 17l5-5-5-5" />
                    <path d="M21 12H9" />
                  </svg>
                  {signingOut ? "Signing out..." : "Sign out"}
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={closeMenu}
                  className="block rounded-lg bg-indigo-600 px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Sign in
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
