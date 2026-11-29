import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import SiteHeader from "../components/SiteHeader";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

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

  it("is hidden on receipt pages", () => {
    vi.mocked(usePathname).mockReturnValue("/receipt/7");

    const { container } = render(<SiteHeader />);
    expect(container.firstChild).toBeNull();
  });
});
