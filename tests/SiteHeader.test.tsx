import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { reloadPage } from "../lib/browser";
import SiteHeader from "../components/SiteHeader";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));
vi.mock("../lib/browser", () => ({ reloadPage: vi.fn() }));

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
});
