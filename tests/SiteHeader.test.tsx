import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { usePathname, useRouter } from "next/navigation";
import { reloadPage } from "../lib/browser";
import { useAuth, useCan } from "../components/AuthProvider";
import type { Permission } from "../lib/permissions";
import SiteHeader from "../components/SiteHeader";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(), useRouter: vi.fn() }));
vi.mock("../lib/browser", () => ({ reloadPage: vi.fn() }));
vi.mock("../components/AuthProvider", () => ({
  useAuth: vi.fn(),
  useCan: vi.fn(),
}));
// ThemeToggle relies on useSyncExternalStore + document; stub it for header tests.
vi.mock("../components/ThemeToggle", () => ({
  default: () => <button type="button" aria-label="Toggle dark mode" />,
}));

const adminUser = {
  id: 1,
  email: "avery@example.com",
  name: "Avery Admin",
  role: "ADMIN" as const,
};

let replaceMock: ReturnType<typeof vi.fn>;
let refreshMock: () => Promise<void>;
let logoutMock: () => Promise<void>;

beforeEach(() => {
  replaceMock = vi.fn();
  refreshMock = vi.fn(async () => undefined);
  logoutMock = vi.fn(async () => undefined);

  vi.mocked(usePathname).mockReturnValue("/reports");
  vi.mocked(useRouter).mockReturnValue({
    replace: replaceMock,
    push: vi.fn(),
  } as unknown as ReturnType<typeof useRouter>);
  vi.mocked(useAuth).mockReturnValue({
    user: adminUser,
    permissions: ["users:read", "integrations:write"] as Permission[],
    loading: false,
    refresh: refreshMock,
    logout: logoutMock,
  });
  vi.mocked(useCan).mockImplementation(
    () => (permission) =>
      permission === "users:read" || permission === "integrations:write"
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SiteHeader", () => {
  it("renders all navigation links and marks the active page", () => {
    vi.mocked(usePathname).mockReturnValue("/reports");

    render(<SiteHeader />);

    const links = [
      { name: "Inventory", href: "/" },
      { name: "New sale", href: "/sales" },
      { name: "Sales History", href: "/sales-history" },
      { name: "Reports", href: "/reports" },
    ];

    for (const link of links) {
      expect(screen.getByRole("link", { name: link.name }).getAttribute("href")).toBe(
        link.href
      );
    }

    expect(screen.getByRole("link", { name: "Reports" }).getAttribute("aria-current")).toBe(
      "page"
    );
  });

  it("reloads the dashboard when the StockPilot brand is clicked from home", () => {
    vi.mocked(usePathname).mockReturnValue("/");

    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("link", { name: "StockPilot home" }));

    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("links the StockPilot brand to the dashboard from other pages", () => {
    vi.mocked(usePathname).mockReturnValue("/reports");

    render(<SiteHeader />);

    expect(
      screen.getByRole("link", { name: "StockPilot home" }).getAttribute("href")
    ).toBe("/");
  });

  it("is hidden on receipt pages", () => {
    vi.mocked(usePathname).mockReturnValue("/receipt/7");

    const { container } = render(<SiteHeader />);
    expect(container.firstChild).toBeNull();
  });

  it("is hidden on the login page", () => {
    vi.mocked(usePathname).mockReturnValue("/login");

    const { container } = render(<SiteHeader />);
    expect(container.firstChild).toBeNull();
  });

  it("opens an accessible menu drawer with a Support link", () => {
    render(<SiteHeader />);

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));

    const dialog = screen.getByRole("dialog", { name: "Main menu" });
    expect(dialog).toBeTruthy();
    const support = screen.getByRole("link", { name: "Support" });
    expect(support.getAttribute("href")).toBe("/support");
  });

  it("shows the current user and admin menu items in the drawer", () => {
    render(<SiteHeader />);

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));

    expect(screen.getByText("Avery Admin")).toBeTruthy();
    expect(screen.getByText("ADMIN")).toBeTruthy();
    expect(screen.getByRole("link", { name: "My Profile" }).getAttribute("href")).toBe(
      "/profile"
    );
    expect(screen.getByRole("link", { name: "Users & Roles" }).getAttribute("href")).toBe(
      "/users"
    );
    expect(screen.getByRole("link", { name: "Integrations" }).getAttribute("href")).toBe(
      "/integrations"
    );
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });

  it("hides admin-only menu items for users without those permissions", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { ...adminUser, role: "STAFF" },
      permissions: [],
      loading: false,
      refresh: refreshMock,
      logout: logoutMock,
    });
    vi.mocked(useCan).mockReturnValue(() => false);

    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));

    expect(screen.getByRole("link", { name: "My Profile" }).getAttribute("href")).toBe(
      "/profile"
    );
    expect(screen.queryByRole("link", { name: "Users & Roles" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Integrations" })).toBeNull();
  });

  it("signs out through the API, refreshes and navigates to login", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
