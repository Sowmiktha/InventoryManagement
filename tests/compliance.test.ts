import { describe, expect, it } from "vitest";
import {
  buildInvoiceExport,
  calculateGst,
  invoiceNumberForSale,
} from "../lib/compliance";
import { normalizeSales } from "../lib/format";

describe("calculateGst", () => {
  it("splits intra-state tax into CGST and SGST", () => {
    expect(calculateGst(1180, 18, "27", "27")).toEqual({
      taxableAmount: 1000,
      cgst: 90,
      sgst: 90,
      igst: 0,
    });
  });

  it("uses IGST for inter-state supply", () => {
    expect(calculateGst(1180, 18, "24", "27")).toEqual({
      taxableAmount: 1000,
      cgst: 0,
      sgst: 0,
      igst: 180,
    });
  });
});

describe("invoiceNumberForSale", () => {
  it("pads the sale id with the UTC year", () => {
    expect(invoiceNumberForSale(7, new Date("2026-11-30T23:30:00.000Z"))).toBe(
      "SP-2026-00007"
    );
  });
});

describe("buildInvoiceExport", () => {
  it("exports normalized compliance fields and batch traceability", () => {
    const [sale] = normalizeSales([
      {
        id: 7,
        total_amount: "1180",
        payment_method: "UPI",
        created_at: "2026-11-25T10:00:00.000Z",
        customer: "Meera",
        invoice_number: "SP-2026-00007",
        invoice_date: "2026-11-25",
        gstin: "27ABCDE1234F1Z5",
        gst_rate: "18",
        taxable_amount: "1000",
        cgst: "90",
        sgst: "90",
        igst: 0,
        eway_bill_number: "EWAY-77",
        place_of_supply: "27",
        items: [
          {
            product_name: "Keyboard",
            quantity: 2,
            price_at_sale: "500",
            subtotal: "1000",
            batches: [
              {
                batchNumber: "B-1",
                quantity: 1,
                serialNumbers: ["SN-1"],
                expiryDate: "2027-05-31",
              },
              {
                batchNumber: "B-2",
                quantity: 1,
                serialNumbers: ["SN-2"],
                expiryDate: null,
              },
            ],
          },
        ],
      },
    ]);

    const exported = buildInvoiceExport(sale);

    expect(exported.fileName).toBe("invoice-SP-2026-00007.csv");
    expect(exported.csv).toContain("invoice_number,invoice_date,sale_id");
    expect(exported.csv).toContain("27ABCDE1234F1Z5");
    expect(exported.csv).toContain("B-1 | B-2");
    expect(exported.csv).toContain("SN-1 | SN-2");

    const json = JSON.parse(exported.json) as {
      invoiceNumber: string;
      gstin: string;
      ewayBillNumber: string;
      exportedAt: string;
      items: { batches: { batchNumber: string; serialNumbers: string[] }[] }[];
    };

    expect(json.invoiceNumber).toBe("SP-2026-00007");
    expect(json.gstin).toBe("27ABCDE1234F1Z5");
    expect(json.ewayBillNumber).toBe("EWAY-77");
    expect(json.exportedAt).toBeTruthy();
    expect(json.items[0].batches[0].serialNumbers).toEqual(["SN-1"]);
  });
});
