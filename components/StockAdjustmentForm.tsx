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

export type StockAdjustmentFields = {
  batchNumber?: string;
  expiryDate?: string;
  supplier?: string;
  serialNumbers?: string[];
};

type Props = {
  products: ProductOption[];
  busy: boolean;
  onAdjust: (
    barcode: string,
    movementType: MovementType,
    quantity: number,
    fields?: StockAdjustmentFields,
    productId?: number
  ) => Promise<boolean>;
};

export function parseSerialNumbers(value: string): string[] {
  return value
    .split(/[,\r\n]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

function buildAdjustmentFields(
  movementType: MovementType,
  batchNumber: string,
  expiryDate: string,
  supplier: string,
  serialInput: string
): StockAdjustmentFields | null {
  const fields: StockAdjustmentFields = {};
  const trimmedBatch = batchNumber.trim();
  const trimmedSupplier = supplier.trim();
  const serialNumbers = parseSerialNumbers(serialInput);

  if (trimmedBatch) fields.batchNumber = trimmedBatch;
  if (serialNumbers.length > 0) fields.serialNumbers = serialNumbers;

  if (movementType === "ADD") {
    if (expiryDate) fields.expiryDate = expiryDate;
    if (trimmedSupplier) fields.supplier = trimmedSupplier;
  }

  return Object.keys(fields).length > 0 ? fields : null;
}

export default function StockAdjustmentForm({
  products,
  busy,
  onAdjust,
}: Props) {
  const [barcode, setBarcode] = useState("");
  const [productId, setProductId] = useState<number | null>(null);
  const [movementType, setMovementType] = useState<MovementType>("ADD");
  const [quantity, setQuantity] = useState("1");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [serialInput, setSerialInput] = useState("");
  const [error, setError] = useState("");

  const barcodedProducts = products.filter((product) => product.barcode);
  const matchedProduct = barcodedProducts.find(
    (product) => product.barcode?.trim() === barcode.trim()
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanBarcode = barcode.trim();
    const parsedQuantity = Number(quantity);

    if (!cleanBarcode && productId === null) {
      setError("Enter or scan a barcode.");
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setError("Enter a whole number of at least 1.");
      return;
    }

    const serialNumbers = parseSerialNumbers(serialInput);
    if (movementType === "ADD" && serialNumbers.length > 0 && !batchNumber.trim()) {
      setError("Enter a batch number when adding serial numbers.");
      return;
    }

    setError("");
    const fields = buildAdjustmentFields(
      movementType,
      batchNumber,
      expiryDate,
      supplier,
      serialInput
    );

    let succeeded: boolean;
    if (fields && productId !== null) {
      succeeded = await onAdjust(
        cleanBarcode,
        movementType,
        parsedQuantity,
        fields,
        productId
      );
    } else if (fields) {
      succeeded = await onAdjust(
        cleanBarcode,
        movementType,
        parsedQuantity,
        fields
      );
    } else if (productId !== null) {
      succeeded = await onAdjust(
        cleanBarcode,
        movementType,
        parsedQuantity,
        undefined,
        productId
      );
    } else {
      succeeded = await onAdjust(cleanBarcode, movementType, parsedQuantity);
    }

    if (succeeded) {
      setBarcode("");
      setProductId(null);
      setQuantity("1");
      setBatchNumber("");
      setExpiryDate("");
      setSupplier("");
      setSerialInput("");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
    >
      <div>
        <label htmlFor="stock-product" className="text-sm font-medium">
          Product
        </label>
        <select
          id="stock-product"
          value={productId ?? ""}
          onChange={(event) => {
            const selected = products.find(
              (product) => product.id === Number(event.target.value)
            );
            setProductId(selected?.id ?? null);
            setBarcode(selected?.barcode ?? "");
            setError("");
          }}
          className="mt-1 block w-full rounded-lg border bg-white p-2.5"
        >
          <option value="">Choose a product or scan a barcode</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
              {product.barcode ? ` — ${product.barcode}` : " (no barcode)"}
            </option>
          ))}
        </select>

        <label htmlFor="stock-barcode" className="mt-3 block text-sm font-medium">
          Barcode
        </label>
        <input
          id="stock-barcode"
          list="known-barcodes"
          value={barcode}
          onChange={(event) => {
            setBarcode(event.target.value);
            setProductId(null);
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
            setProductId(null);
            setError("");
          }}
        />
        <SerialBarcodeScanner
          buttonLabel="Connect serial stock scanner"
          onDetected={(value) => {
            setBarcode(value);
            setProductId(null);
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
          onChange={(event) => {
            setMovementType(event.target.value as MovementType);
            setError("");
          }}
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

      {movementType === "ADD" ? (
        <fieldset className="grid gap-3 rounded-lg border bg-white p-3 sm:col-span-4 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Batch details (optional)
          </legend>
          <label className="text-sm font-medium">
            Batch number
            <input
              value={batchNumber}
              disabled={busy}
              onChange={(event) => setBatchNumber(event.target.value)}
              placeholder="e.g. BATCH-2026-01"
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
          </label>
          <label className="text-sm font-medium">
            Expiry date
            <input
              type="date"
              value={expiryDate}
              disabled={busy}
              onChange={(event) => setExpiryDate(event.target.value)}
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
          </label>
          <label className="text-sm font-medium">
            Supplier
            <input
              value={supplier}
              disabled={busy}
              onChange={(event) => setSupplier(event.target.value)}
              placeholder="Supplier name"
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
          </label>
          <div>
            <label htmlFor="stock-add-serials" className="text-sm font-medium">
              Serial numbers
            </label>
            <textarea
              id="stock-add-serials"
              rows={2}
              value={serialInput}
              disabled={busy}
              onChange={(event) => setSerialInput(event.target.value)}
              placeholder="SN-001, SN-002"
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
            <p className="mt-1 text-xs text-slate-500">
              Separate serial numbers with commas or new lines.
            </p>
          </div>
        </fieldset>
      ) : (
        <fieldset className="grid gap-3 rounded-lg border bg-white p-3 sm:col-span-4 sm:grid-cols-2">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Batch removal (optional)
          </legend>
          <label className="text-sm font-medium">
            Batch number
            <input
              value={batchNumber}
              disabled={busy}
              onChange={(event) => setBatchNumber(event.target.value)}
              placeholder="Leave blank for FEFO removal"
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
          </label>
          <div>
            <label htmlFor="stock-remove-serials" className="text-sm font-medium">
              Serial numbers
            </label>
            <textarea
              id="stock-remove-serials"
              rows={2}
              value={serialInput}
              disabled={busy}
              onChange={(event) => setSerialInput(event.target.value)}
              placeholder="SN-001, SN-002"
              className="mt-1 block w-full rounded-lg border p-2.5 disabled:opacity-50"
            />
            <p className="mt-1 text-xs text-slate-500">
              Separate serial numbers with commas or new lines.
            </p>
          </div>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-4">
          {error}
        </p>
      )}
    </form>
  );
}
