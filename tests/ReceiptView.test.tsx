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
    items: [
      {
        product_name: "Keyboard",
        quantity: 2,
        price_at_sale: "100",
        subtotal: "200",
      },
    ],
  },
];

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
    expect(screen.getByText("Keyboard")).toBeDefined();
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
