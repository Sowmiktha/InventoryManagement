"use client";

import { useState, type FormEvent } from "react";
import BarcodeScanner from "@/components/BarcodeScanner";
import SerialBarcodeScanner from "@/components/SerialBarcodeScanner";

type ProductOption = {
  id: number;
  name: string;
  barcode: string | null;
};

type MovementType = "ADD" | "REMOVE";

type Props = {
  products: ProductOption[];
  busy: boolean;
  onAdjust: (
    barcode: string,
    movementType: MovementType,
    quantity: number
  ) => Promise<boolean>;
};

export default function StockAdjustmentForm({
  products,
  busy,
  onAdjust,
}: Props) {
  const [barcode, setBarcode] = useState("");
  const [movementType, setMovementType] = useState<MovementType>("ADD");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState("");

  const barcodedProducts = products.filter((product) => product.barcode);
  const matchedProduct = barcodedProducts.find(
    (product) => product.barcode?.trim() === barcode.trim()
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanBarcode = barcode.trim();
    const parsedQuantity = Number(quantity);

    if (!cleanBarcode) {
      setError("Enter or scan a barcode.");
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setError("Enter a whole number of at least 1.");
      return;
    }

    setError("");
    const succeeded = await onAdjust(
      cleanBarcode,
      movementType,
      parsedQuantity
    );

    if (succeeded) {
      setBarcode("");
      setQuantity("1");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
    >
      <div>
        <label htmlFor="stock-barcode" className="text-sm font-medium">
          Barcode
        </label>
        <input
          id="stock-barcode"
          required
          list="known-barcodes"
          value={barcode}
          onChange={(event) => {
            setBarcode(event.target.value);
            setError("");
          }}
          placeholder="Scan or enter a barcode"
          className="mt-1 block w-full rounded-lg border bg-white p-2.5"
        />
        <datalist id="known-barcodes">
          {barcodedProducts.map((product) => (
            <option key={product.id} value={product.barcode ?? ""}>
              {product.name}
            </option>
          ))}
        </datalist>
        {barcode.trim() && (
          <span className="mt-1 block text-xs text-slate-500">
            {matchedProduct
              ? `Matched: ${matchedProduct.name}`
              : "No product with this barcode yet."}
          </span>
        )}
        <BarcodeScanner
          buttonLabel="Scan stock barcode"
          onDetected={(value) => {
            setBarcode(value);
            setError("");
          }}
        />
        <SerialBarcodeScanner
          buttonLabel="Connect serial stock scanner"
          onDetected={(value) => {
            setBarcode(value);
            setError("");
          }}
        />
      </div>

      <div>
        <label htmlFor="stock-movement" className="text-sm font-medium">
          Movement
        </label>
        <select
          id="stock-movement"
          value={movementType}
          onChange={(event) =>
            setMovementType(event.target.value as MovementType)
          }
          className="mt-1 block w-full rounded-lg border bg-white p-2.5"
        >
          <option value="ADD">Add stock</option>
          <option value="REMOVE">Remove stock</option>
        </select>
      </div>

      <div>
        <label htmlFor="stock-quantity" className="text-sm font-medium">
          Quantity
        </label>
        <input
          id="stock-quantity"
          required
          type="number"
          min="1"
          step="1"
          value={quantity}
          onChange={(event) => {
            setQuantity(event.target.value);
            setError("");
          }}
          className="mt-1 block w-full rounded-lg border bg-white p-2.5"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50 sm:self-end"
      >
        {busy ? "Updating..." : "Update stock"}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-4">
          {error}
        </p>
      )}
    </form>
  );
}
