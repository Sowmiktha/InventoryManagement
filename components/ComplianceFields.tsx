"use client";

export type ComplianceDetails = {
  gstin: string;
  gstRate: string;
  placeOfSupply: string;
  invoiceNumber: string;
  invoiceDate: string;
  ewayBillNumber: string;
};

type FieldKey = keyof ComplianceDetails;

type Props = {
  value: ComplianceDetails;
  onChange: (field: FieldKey, value: string) => void;
  idPrefix: string;
  disabled?: boolean;
};

const FIELDS: {
  key: FieldKey;
  label: string;
  type: string;
  placeholder: string;
  maxLength?: number;
}[] = [
  {
    key: "gstin",
    label: "GSTIN",
    type: "text",
    placeholder: "27ABCDE1234F1Z5",
    maxLength: 20,
  },
  {
    key: "gstRate",
    label: "GST rate (%)",
    type: "number",
    placeholder: "18",
  },
  {
    key: "placeOfSupply",
    label: "Place of supply",
    type: "text",
    placeholder: "State code, e.g. 27",
    maxLength: 100,
  },
  {
    key: "invoiceNumber",
    label: "Invoice number",
    type: "text",
    placeholder: "Leave blank to auto-generate",
    maxLength: 50,
  },
  {
    key: "invoiceDate",
    label: "Invoice date",
    type: "date",
    placeholder: "",
  },
  {
    key: "ewayBillNumber",
    label: "E-way bill number",
    type: "text",
    placeholder: "Optional",
    maxLength: 50,
  },
];

export function makeDefaultComplianceDetails(date = new Date()): ComplianceDetails {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

  return {
    gstin: "",
    gstRate: "18",
    placeOfSupply: "",
    invoiceNumber: "",
    invoiceDate: local.toISOString().slice(0, 10),
    ewayBillNumber: "",
  };
}

export default function ComplianceFields({
  value,
  onChange,
  idPrefix,
  disabled = false,
}: Props) {
  return (
    <fieldset className="grid gap-3 rounded-lg border bg-slate-50 p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        GST &amp; invoice details
      </legend>

      {FIELDS.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        return (
          <div key={field.key}>
            <label htmlFor={id} className="block text-xs font-medium text-slate-700">
              {field.label}
            </label>
            <input
              id={id}
              type={field.type}
              value={value[field.key]}
              placeholder={field.placeholder}
              maxLength={field.maxLength}
              min={field.type === "number" ? 0 : undefined}
              max={field.type === "number" ? 100 : undefined}
              step={field.type === "number" ? "0.01" : undefined}
              autoComplete="off"
              disabled={disabled}
              onChange={(event) => onChange(field.key, event.target.value)}
              className="mt-1 block w-full rounded border bg-white p-2 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
            />
          </div>
        );
      })}

      <p className="text-xs text-slate-500 sm:col-span-2">
        CGST/SGST or IGST is calculated from the taxable amount at checkout.
      </p>
    </fieldset>
  );
}
