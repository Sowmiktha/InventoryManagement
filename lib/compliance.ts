import type { Sale } from "@/lib/format";

export type GstBreakup = {
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
};

function businessStateCode(): string {
  const configured = process.env.GST_STATE_CODE?.trim().slice(0, 2);
  return configured || "27";
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateGst(
  totalAmount: number,
  gstRate: number,
  placeOfSupply?: string | null,
  stateCode = businessStateCode()
): GstBreakup {
  const taxableAmount = round2(totalAmount / (1 + gstRate / 100));
  const tax = round2(totalAmount - taxableAmount);
  const supplyCode = (placeOfSupply || stateCode).trim().slice(0, 2);

  if (supplyCode === stateCode) {
    const half = round2(tax / 2);
    return {
      taxableAmount,
      cgst: half,
      sgst: round2(tax - half),
      igst: 0,
    };
  }

  return { taxableAmount, cgst: 0, sgst: 0, igst: tax };
}

export function invoiceNumberForSale(saleId: number, date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  return `SP-${year}-${String(saleId).padStart(5, "0")}`;
}

function csvCell(value: string | number | null): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildInvoiceExport(sale: Sale): {
  fileName: string;
  csv: string;
  json: string;
} {
  const invoiceNumber = sale.invoiceNumber || invoiceNumberForSale(sale.id);
  const itemRows = sale.items.length
    ? sale.items
    : [
        {
          productName: "",
          quantity: 0,
          priceAtSale: 0,
          subtotal: sale.totalAmount,
          batches: [],
        },
      ];

  const header = [
    "invoice_number",
    "invoice_date",
    "sale_id",
    "customer",
    "gstin",
    "place_of_supply",
    "payment_method",
    "product",
    "quantity",
    "price",
    "subtotal",
    "taxable_amount",
    "gst_rate",
    "cgst",
    "sgst",
    "igst",
    "total_amount",
    "eway_bill_number",
    "batch_numbers",
    "serial_numbers",
  ];

  const rows = itemRows.map((item) =>
    [
      invoiceNumber,
      sale.invoiceDate,
      sale.id,
      sale.customer,
      sale.gstin,
      sale.placeOfSupply,
      sale.paymentMethod,
      item.productName,
      item.quantity,
      item.priceAtSale,
      item.subtotal,
      sale.taxableAmount,
      sale.gstRate,
      sale.cgst,
      sale.sgst,
      sale.igst,
      sale.totalAmount,
      sale.ewayBillNumber,
      item.batches.map((batch) => batch.batchNumber).join(" | "),
      item.batches.flatMap((batch) => batch.serialNumbers).join(" | "),
    ]
      .map((value) => csvCell(value as string | number | null))
      .join(",")
  );

  return {
    fileName: `invoice-${invoiceNumber}.csv`,
    csv: [header.join(","), ...rows].join("\r\n"),
    json: JSON.stringify(
      {
        ...sale,
        invoiceNumber,
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    ),
  };
}
