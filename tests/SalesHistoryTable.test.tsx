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
    invoice_number: "SP-2026-00007",
    invoice_date: "2026-11-20",
    gstin: "27ABCDE1234F1Z5",
    gst_rate: "18",
    taxable_amount: "211.86",
    cgst: "19.07",
    sgst: "19.07",
    igst: 0,
    eway_bill_number: "EWAY-77",
    place_of_supply: "27",
    items: [
      {
        productName: "Keyboard",
        quantity: 2,
        price: "125",
        subtotal: "250",
        batches: [
          {
            batchNumber: "B-1",
            quantity: 2,
            serialNumbers: ["SN-1", "SN-2"],
            expiryDate: "2027-05-31",
          },
        ],
      },
    ],
  },
]);

function paragraphContaining(text: string): HTMLElement {
  return screen.getByText(
    (content, element) =>
      element?.tagName === "P" && element.textContent?.includes(text) === true
  );
}

describe("SalesHistoryTable", () => {
  it("renders a sale row with invoice and receipt links", () => {
    render(<SalesHistoryTable sales={sales} />);

    expect(screen.getByText(/#7/)).toBeDefined();
    expect(screen.getByText("SP-2026-00007")).toBeDefined();
    expect(screen.getByText("Keyboard × 2")).toBeDefined();
    expect(screen.getByRole("link", { name: "Print receipt" }).getAttribute("href")).toBe(
      "/receipt/7"
    );
    expect(
      screen.getByRole("link", { name: "Invoice CSV for sale 7" }).getAttribute("href")
    ).toBe("/api/invoices?id=7&format=csv");
    expect(
      screen.getByRole("link", { name: "Invoice JSON for sale 7" }).getAttribute("href")
    ).toBe("/api/invoices?id=7&format=json");
  });

  it("expands the saved order, compliance and batch details", () => {
    render(<SalesHistoryTable sales={sales} />);

    expect(screen.queryByText(/Bank account:/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Order details for sale 7" })
    );

    expect(paragraphContaining("Bank account:").textContent).toContain(
      "HDFC ****1234"
    );
    expect(paragraphContaining("Customer:").textContent).toContain("Asha");
    expect(paragraphContaining("Created by:").textContent).toContain("Ravi");
    expect(paragraphContaining("GSTIN:").textContent).toContain(
      "27ABCDE1234F1Z5"
    );
    expect(paragraphContaining("Taxable amount:").textContent).toContain(
      "211.86"
    );
    expect(paragraphContaining("CGST:").textContent).toContain("19.07");
    expect(paragraphContaining("SGST:").textContent).toContain("19.07");
    expect(paragraphContaining("E-way bill:").textContent).toContain("EWAY-77");
    expect(paragraphContaining("Batch B-1").textContent).toContain("SN-1, SN-2");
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
