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
  },
  {
    key: "2026-11-25",
    label: "25 Nov",
    revenue: 500,
    cost: 650,
    profit: -150,
    sales: 1,
  },
];

describe("ProfitLossChart", () => {
  it("renders profit and loss bars with values and labels", () => {
    render(<ProfitLossChart points={points} />);

    expect(screen.getByRole("img", { name: "Profit and loss by period" })).toBeDefined();
    expect(screen.getByText("24 Nov")).toBeDefined();
    expect(screen.getByText("25 Nov")).toBeDefined();
    expect(screen.getByText("₹400")).toBeDefined();
    expect(screen.getByText("-₹150")).toBeDefined();
    expect(screen.getByText("Loss")).toBeDefined();

    const bars = document.querySelectorAll("rect");
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute("fill")).toBe("#059669");
    expect(bars[1].getAttribute("fill")).toBe("#dc2626");
  });

  it("shows an empty state when there are no sales", () => {
    render(<ProfitLossChart points={[]} />);
    expect(screen.getByText("No sales in this period.")).toBeDefined();
  });
});
