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
    order_date: "2026-11-19T09:30:00.000Z",
    customer: "Asha",
    ship_date: "2026-11-21",
    created_by: "Ravi",
    bank_account: "HDFC ****1234",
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

  it("expands the saved order details", () => {
    render(<SalesHistoryTable sales={sales} />);

    expect(screen.queryByText(/Bank account:/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Order details for sale 7" })
    );

    expect(
      screen.getByText((content, element) =>
        element?.tagName === "P" &&
        element.textContent?.includes("Bank account:") === true
      ).textContent
    ).toContain("HDFC ****1234");
    expect(
      screen.getByText((content, element) =>
        element?.tagName === "P" &&
        element.textContent?.includes("Customer:") === true
      ).textContent
    ).toContain("Asha");
    expect(
      screen.getByText((content, element) =>
        element?.tagName === "P" &&
        element.textContent?.includes("Created by:") === true
      ).textContent
    ).toContain("Ravi");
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
