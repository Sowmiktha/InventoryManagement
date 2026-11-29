import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SalesHistoryTable from "../components/SalesHistoryTable";
import { normalizeSales } from "../lib/format";

afterEach(cleanup);

const sales = normalizeSales([
  {
    id: 7,
    total_amount: "250",
    payment_method: "CARD",
    created_at: "2026-11-20T10:00:00.000Z",
    items: [
      {
        productName: "Keyboard",
        quantity: 2,
        price: "125",
        subtotal: "250",
      },
    ],
  },
]);

describe("SalesHistoryTable", () => {
  it("renders a sale row with a receipt link", () => {
    render(<SalesHistoryTable sales={sales} />);

    expect(screen.getByText(/#7/)).toBeDefined();
    expect(screen.getByText("Keyboard × 2")).toBeDefined();
    expect(screen.getByRole("link", { name: "Print receipt" }).getAttribute("href")).toBe(
      "/receipt/7"
    );
  });

  it("shows a retry action when loading fails", () => {
    let retried = false;
    render(
      <SalesHistoryTable
        sales={[]}
        error="Could not load sales history."
        onRetry={() => {
          retried = true;
        }}
      />
    );

    screen.getByRole("button", { name: "Retry" }).click();
    expect(retried).toBe(true);
  });

  it("disables the retry action while retrying", () => {
    let retried = false;
    render(
      <SalesHistoryTable
        sales={[]}
        error="Could not load sales history."
        retrying
        onRetry={() => {
          retried = true;
        }}
      />
    );

    const button = screen.getByRole("button", {
      name: "Retrying...",
    }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(retried).toBe(false);
  });
});
