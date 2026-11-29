import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import StockAdjustmentForm from "../components/StockAdjustmentForm";

afterEach(cleanup);

const products = [{ id: 1, name: "Wireless Mouse", barcode: "ACC-MOUSE-001" }];

function valueOf(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

describe("StockAdjustmentForm", () => {
  it("submits a trimmed barcode, movement type and quantity on success", async () => {
    const onAdjust = vi.fn(async () => true);

    render(
      <StockAdjustmentForm
        products={products}
        busy={false}
        onAdjust={onAdjust}
      />
    );

    fireEvent.change(screen.getByLabelText("Barcode"), {
      target: { value: "  ACC-MOUSE-001  " },
    });
    fireEvent.change(screen.getByLabelText("Movement"), {
      target: { value: "REMOVE" },
    });
    fireEvent.change(screen.getByLabelText("Quantity"), {
      target: { value: "3" },
    });

    expect(screen.getByText("Matched: Wireless Mouse")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Update stock" }));

    await waitFor(() =>
      expect(onAdjust).toHaveBeenCalledWith("ACC-MOUSE-001", "REMOVE", 3)
    );
    await waitFor(() => expect(valueOf("Barcode")).toBe(""));
    expect(valueOf("Quantity")).toBe("1");
  });

  it("keeps the entered values when the adjustment fails", async () => {
    const onAdjust = vi.fn(async () => false);

    render(
      <StockAdjustmentForm
        products={products}
        busy={false}
        onAdjust={onAdjust}
      />
    );

    fireEvent.change(screen.getByLabelText("Barcode"), {
      target: { value: "UNKNOWN-1" },
    });
    fireEvent.change(screen.getByLabelText("Quantity"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update stock" }));

    await waitFor(() => expect(onAdjust).toHaveBeenCalledTimes(1));
    expect(valueOf("Barcode")).toBe("UNKNOWN-1");
    expect(valueOf("Quantity")).toBe("2");
  });

  it("shows an error for a whitespace-only barcode", () => {
    const onAdjust = vi.fn(async () => true);

    render(
      <StockAdjustmentForm
        products={products}
        busy={false}
        onAdjust={onAdjust}
      />
    );

    fireEvent.change(screen.getByLabelText("Barcode"), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update stock" }));

    expect(screen.getByRole("alert").textContent).toBe("Enter or scan a barcode.");
    expect(onAdjust).not.toHaveBeenCalled();
  });

  it("disables the submit button while busy", () => {
    render(
      <StockAdjustmentForm products={products} busy onAdjust={async () => true} />
    );

    const button = screen.getByRole("button", { name: "Updating..." }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});
