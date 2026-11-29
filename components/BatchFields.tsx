"use client";

export type BatchSelection = {
  batchNumber: string;
  serialNumbers: string;
};

type FieldKey = keyof BatchSelection;

type Props = {
  value: BatchSelection;
  onChange: (field: FieldKey, value: string) => void;
  idPrefix: string;
  disabled?: boolean;
  productName?: string;
  quantity?: number;
};

export function parseBatchSerialNumbers(value: string): string[] {
  return value
    .split(/[,\r\n]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

export function makeDefaultBatchSelection(): BatchSelection {
  return { batchNumber: "", serialNumbers: "" };
}

export default function BatchFields({
  value,
  onChange,
  idPrefix,
  disabled = false,
  productName,
  quantity,
}: Props) {
  const expected =
    quantity && quantity > 0
      ? `Enter ${quantity} serial number${quantity === 1 ? "" : "s"} if this product is tracked.`
      : "Separate serial numbers with commas or new lines.";

  return (
    <fieldset className="grid gap-3 rounded-lg border bg-white p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Batch{productName ? ` for ${productName}` : ""} (optional)
      </legend>

      <div>
        <label htmlFor={`${idPrefix}-batchNumber`} className="block text-xs font-medium text-slate-700">
          Batch number
        </label>
        <input
          id={`${idPrefix}-batchNumber`}
          value={value.batchNumber}
          disabled={disabled}
          placeholder="Leave blank for FEFO allocation"
          autoComplete="off"
          onChange={(event) => onChange("batchNumber", event.target.value)}
          className="mt-1 block w-full rounded border bg-white p-2 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
        />
        <p className="mt-1 text-xs text-slate-500">{expected}</p>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-serialNumbers`} className="block text-xs font-medium text-slate-700">
          Serial numbers
        </label>
        <textarea
          id={`${idPrefix}-serialNumbers`}
          rows={2}
          value={value.serialNumbers}
          disabled={disabled}
          placeholder="SN-001, SN-002"
          onChange={(event) => onChange("serialNumbers", event.target.value)}
          className="mt-1 block w-full rounded border bg-white p-2 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
        />
        <p className="mt-1 text-xs text-slate-500">
          Separate serial numbers with commas or new lines.
        </p>
      </div>
    </fieldset>
  );
}
