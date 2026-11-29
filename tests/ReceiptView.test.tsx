import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ReceiptView from "../components/ReceiptView";

const salePayload = [
  {
    id: 7,
    total_amount: "250",
    payment_method: "UPI",
    created_at: "2026-11-25T10:00:00.000Z",
    order_date: "2026-11-24T10:00:00.000Z",
    customer: "Meera",
    ship_date: "2026-11-26",
    created_by: "Anita",
    bank_account: "SBI ****9876",
    invoice_number: "SP-2026-00007",
    invoice_date: "2026-11-25",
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
        product_name: "Keyboard",
        quantity: 2,
        price_at_sale: "100",
        subtotal: "200",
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
];

function paragraphContaining(text: string): HTMLElement {
  return screen.getByText(
    (content, element) =>
      element?.tagName === "P" && element.textContent?.includes(text) === true
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ReceiptView", () => {
  it("retries after a failed load and renders the receipt", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => salePayload });
    vi.stubGlobal("fetch", fetchMock);

    render(<ReceiptView id="7" />);

    await waitFor(() =>
      expect(screen.getByText("Could not load this receipt.")).toBeDefined()
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.getByText("StockPilot")).toBeDefined());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Print receipt" })).toBeDefined();
    expect(screen.getByText(/₹250\.00/)).toBeDefined();
    expect(screen.getAllByText("Keyboard").length).toBeGreaterThan(0);
    expect(paragraphContaining("Bank account:").textContent).toContain(
      "SBI ****9876"
    );
    expect(paragraphContaining("Customer:").textContent).toContain("Meera");
  });

  it("shows invoice, GST and batch traceability", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => salePayload })
    );

    render(<ReceiptView id="7" />);

    await waitFor(() => expect(screen.getByText("StockPilot")).toBeDefined());

    expect(paragraphContaining("Invoice:").textContent).toContain(
      "SP-2026-00007"
    );
    expect(paragraphContaining("GSTIN:").textContent).toContain(
      "27ABCDE1234F1Z5"
    );
    expect(paragraphContaining("Taxable amount:").textContent).toContain(
      "211.86"
    );
    expect(paragraphContaining("CGST:").textContent).toContain("19.07");
    expect(paragraphContaining("SGST:").textContent).toContain("19.07");
    expect(paragraphContaining("IGST:").textContent).toContain("0.00");
    expect(paragraphContaining("E-way bill:").textContent).toContain("EWAY-77");
    expect(paragraphContaining("Batch B-1").textContent).toContain("SN-1, SN-2");
    expect(
      screen.getByRole("link", { name: "Download invoice CSV" }).getAttribute("href")
    ).toBe("/api/invoices?id=7&format=csv");
    expect(
      screen.getByRole("link", { name: "Download invoice JSON" }).getAttribute("href")
    ).toBe("/api/invoices?id=7&format=json");
  });

  it("shows a not-found message when the sale is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    );

    render(<ReceiptView id="99" />);

    await waitFor(() =>
      expect(screen.getByText("Receipt not found.")).toBeDefined()
    );
    expect(
      screen.getByRole("link", { name: "Back to Sales History" })
    ).toBeDefined();
  });

  it("rejects a non-numeric receipt number without fetching", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<ReceiptView id="abc" />);

    expect(screen.getByText("Invalid receipt number.")).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
