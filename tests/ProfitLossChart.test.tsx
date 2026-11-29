import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProfitLossChart from "../components/ProfitLossChart";
import type { ProfitLossPoint } from "../lib/format";

afterEach(() => cleanup());

const points: ProfitLossPoint[] = [
  {
    key: "2026-11-24",
    label: "24 Nov",
    revenue: 1000,
    cost: 600,
    profit: 400,
    sales: 2,
    change: 400,
  },
  {
    key: "2026-11-25",
    label: "25 Nov",
    revenue: 500,
    cost: 650,
    profit: -150,
    sales: 1,
    change: -550,
  },
];

describe("ProfitLossChart", () => {
  it("renders a profit curve with rising and falling period markers", () => {
    render(<ProfitLossChart points={points} mode="profit" />);

    expect(
      screen.getByRole("img", {
        name: "Profit trend by period with increases and decreases",
      })
    ).toBeDefined();
    expect(screen.getByText("24 Nov")).toBeDefined();
    expect(screen.getByText("25 Nov")).toBeDefined();
    expect(screen.getByText("₹400")).toBeDefined();
    expect(screen.getByText("-₹150")).toBeDefined();
    expect(screen.getByText("▲ ₹400")).toBeDefined();
    expect(screen.getByText("▼ ₹550")).toBeDefined();
    expect(screen.getByText(/Increase/)).toBeDefined();
    expect(screen.getByText(/Decrease/)).toBeDefined();

    const lines = document.querySelectorAll("path[stroke]");
    expect(lines).toHaveLength(1);
    expect(lines[0].getAttribute("d")).toContain("C");
    expect(lines[0].getAttribute("stroke")).toBe("#dc2626");

    const markers = document.querySelectorAll("circle");
    expect(markers).toHaveLength(2);
    expect(markers[0].getAttribute("fill")).toBe("#059669");
    expect(markers[1].getAttribute("fill")).toBe("#dc2626");
  });

  it("renders a net sales curve when cost prices are missing", () => {
    const salesPoints: ProfitLossPoint[] = [
      { ...points[0], profit: 0, cost: 0, change: 1000 },
      { ...points[1], profit: 0, cost: 0, change: -500 },
    ];

    render(<ProfitLossChart points={salesPoints} mode="sales" />);

    expect(
      screen.getByRole("img", {
        name: "Net sales trend by period with increases and decreases",
      })
    ).toBeDefined();
    expect(screen.getByText("Net sales")).toBeDefined();
    expect(screen.getByText("₹1,000")).toBeDefined();
    expect(screen.getByText("▼ ₹500")).toBeDefined();
    expect(screen.queryByText("Loss")).toBeNull();
  });

  it("shows an empty state when there are no sales", () => {
    render(<ProfitLossChart points={[]} />);
    expect(screen.getByText("No sales in this period.")).toBeDefined();
  });
});
