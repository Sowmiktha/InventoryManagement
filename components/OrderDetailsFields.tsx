"use client";

export type OrderDetails = {
  orderDate: string;
  customer: string;
  shipDate: string;
  createdBy: string;
  bankAccount: string;
};

type FieldKey = keyof OrderDetails;

type Props = {
  value: OrderDetails;
  onChange: (field: FieldKey, value: string) => void;
  idPrefix: string;
};

const FIELDS: {
  key: FieldKey;
  label: string;
  type: string;
  placeholder: string;
}[] = [
  {
    key: "orderDate",
    label: "Order date",
    type: "datetime-local",
    placeholder: "",
  },
  {
    key: "customer",
    label: "Customer",
    type: "text",
    placeholder: "Customer name",
  },
  {
    key: "shipDate",
    label: "Ship date",
    type: "date",
    placeholder: "",
  },
  {
    key: "createdBy",
    label: "Created by",
    type: "text",
    placeholder: "Who created the order",
  },
  {
    key: "bankAccount",
    label: "Bank account",
    type: "text",
    placeholder: "Account or reference",
  },
];

export default function OrderDetailsFields({
  value,
  onChange,
  idPrefix,
}: Props) {
  return (
    <div className="grid gap-3 rounded-lg border bg-slate-50 p-3 sm:grid-cols-2">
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
              autoComplete="off"
              onChange={(event) => onChange(field.key, event.target.value)}
              className="mt-1 block w-full rounded border bg-white p-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
        );
      })}
    </div>
  );
}
