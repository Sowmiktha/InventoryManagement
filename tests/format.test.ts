import { describe, expect, it } from "vitest";
import {
  buildReport,
  filterSalesByRange,
  formatCurrency,
  normalizeSales,
} from "../lib/format";

const camelCaseSales = [
  {
    id: 2,
    totalAmount: 250,
    paymentMethod: "UPI",
    createdAt: "2026-11-25T10:00:00.000Z",
    orderDate: "2026-11-24T10:00:00.000Z",
    customer: "Meera",
    shipDate: "2026-11-26",
    createdBy: "Anita",
    bankAccount: "SBI ****9876",
    invoiceNumber: "SP-2026-00002",
    gstin: "27ABCDE1234F1Z5",
    gstRate: 18,
    taxableAmount: 211.86,
    cgst: 19.07,
    sgst: 19.07,
    igst: 0,
    ewayBillNumber: "EW-2",
    placeOfSupply: "27",
    invoiceDate: "2026-11-25",
    items: [
      {
        productName: "Keyboard",
        quantity: 2,
        priceAtSale: 100,
        subtotal: 200,
        batches: [],
      },
      {
        productName: "Mouse",
        quantity: 1,
        priceAtSale: 50,
        subtotal: 50,
        batches: [],
      },
    ],
  },
];

const snakeCaseSales = [
  {
    id: 1,
    total_amount: "120",
    payment_method: "CASH",
    created_at: "2026-11-26T10:00:00.000Z",
    order_date: "2026-11-25T10:00:00.000Z",
    customer: "Kiran",
    ship_date: "2026-11-27",
    created_by: "Ravi",
    bank_account: "ICICI ****4321",
    invoice_number: "SP-2026-00001",
    gstin: "24ABCDE1234F1Z5",
    gst_rate: "12",
    taxable_amount: "107.14",
    cgst: 0,
    sgst: 0,
    igst: "12.86",
    eway_bill_number: "EW-1",
    place_of_supply: "24",
    invoice_date: "2026-11-26",
    items: [
      {
        productName: "Mouse",
        quantity: 2,
        price: "60",
        subtotal: "120",
        batches: [],
      },
    ],
  },
];

describe("formatCurrency", () => {
  it("formats Indian rupees and handles invalid values", () => {
    expect(formatCurrency(1234.5)).toContain("1,234.50");
    expect(formatCurrency(Number.NaN)).toContain("0");
  });
});

describe("normalizeSales", () => {
  it("normalises camelCase sales from /api/sales", () => {
    const [sale] = normalizeSales(camelCaseSales);

    expect(sale.id).toBe(2);
    expect(sale.totalAmount).toBe(250);
    expect(sale.paymentMethod).toBe("UPI");
    expect(sale.items).toHaveLength(2);
    expect(sale.items[0]).toEqual({
      productName: "Keyboard",
      quantity: 2,
      priceAtSale: 100,
      costAtSale: null,
      subtotal: 200,
      batches: [],
    });
    expect(sale.orderDate).toBe("2026-11-24T10:00:00.000Z");
    expect(sale.customer).toBe("Meera");
    expect(sale.shipDate).toBe("2026-11-26");
    expect(sale.createdBy).toBe("Anita");
    expect(sale.bankAccount).toBe("SBI ****9876");
    expect(sale.invoiceNumber).toBe("SP-2026-00002");
    expect(sale.gstin).toBe("27ABCDE1234F1Z5");
    expect(sale.gstRate).toBe(18);
    expect(sale.cgst).toBe(19.07);
    expect(sale.ewayBillNumber).toBe("EW-2");
  });

  it("normalises snake_case sales from /api/sales-history", () => {
    const [sale] = normalizeSales(snakeCaseSales);

    expect(sale.id).toBe(1);
    expect(sale.totalAmount).toBe(120);
    expect(sale.paymentMethod).toBe("CASH");
    expect(sale.orderDate).toBe("2026-11-25T10:00:00.000Z");
    expect(sale.customer).toBe("Kiran");
    expect(sale.shipDate).toBe("2026-11-27");
    expect(sale.createdBy).toBe("Ravi");
    expect(sale.bankAccount).toBe("ICICI ****4321");
    expect(sale.invoiceNumber).toBe("SP-2026-00001");
    expect(sale.gstRate).toBe(12);
    expect(sale.taxableAmount).toBe(107.14);
    expect(sale.igst).toBe(12.86);
    expect(sale.placeOfSupply).toBe("24");
    expect(sale.items[0]).toEqual({
      productName: "Mouse",
      quantity: 2,
      priceAtSale: 60,
      costAtSale: null,
      subtotal: 120,
      batches: [],
    });
  });

  it("normalises batch traceability on sale items", () => {
    const [sale] = normalizeSales([
      {
        id: 3,
        totalAmount: 200,
        paymentMethod: "CARD",
        items: [
          {
            productName: "Phone",
            quantity: 2,
            priceAtSale: 100,
            subtotal: 200,
            batches: [
              {
                batchNumber: "B-1",
                quantity: 2,
                serial_numbers: ["SN-1", "SN-2"],
                expiry_date: "2027-01-31",
              },
              { batchNumber: "", quantity: 1 },
            ],
          },
        ],
      },
    ]);

    expect(sale.items[0].batches).toEqual([
      {
        batchNumber: "B-1",
        quantity: 2,
        serialNumbers: ["SN-1", "SN-2"],
        expiryDate: "2027-01-31",
      },
    ]);
  });

  it("ignores empty json aggregates and invalid rows", () => {
    expect(normalizeSales([{ id: 3, items: [{}] }])[0].items).toEqual([]);
    expect(normalizeSales({ error: "nope" })).toEqual([]);
  });
});

describe("buildReport", () => {
  it("aggregates revenue, units, payment methods and top products", () => {
    const sales = [
      ...normalizeSales(camelCaseSales),
      ...normalizeSales(snakeCaseSales),
    ];
    const report = buildReport(sales);

    expect(report.saleCount).toBe(2);
    expect(report.totalRevenue).toBe(370);
    expect(report.unitsSold).toBe(5);
    expect(report.averageSale).toBe(185);
    expect(report.paymentBreakdown.find((item) => item.method === "CASH")).toEqual({
      method: "CASH",
      count: 1,
      total: 120,
    });
    expect(report.topProducts[0]).toEqual({
      name: "Keyboard",
      quantity: 2,
      revenue: 200,
    });
  });

  it("calculates tax-exclusive profit and groups it by month", () => {
    const sales = normalizeSales([
      {
        id: 11,
        totalAmount: 118,
        taxableAmount: 100,
        gstRate: 18,
        createdAt: "2026-11-29T10:00:00.000Z",
        paymentMethod: "CASH",
        items: [
          {
            productName: "Keyboard",
            quantity: 2,
            priceAtSale: 50,
            costAtSale: 30,
            subtotal: 100,
          },
        ],
      },
      {
        id: 12,
        totalAmount: 59,
        taxableAmount: 50,
        gstRate: 18,
        createdAt: "2026-11-28T10:00:00.000Z",
        paymentMethod: "UPI",
        items: [
          {
            productName: "Mouse",
            quantity: 1,
            priceAtSale: 50,
            costAtSale: 70,
            subtotal: 50,
          },
        ],
      },
      {
        id: 13,
        totalAmount: 200,
        createdAt: "2026-11-27T10:00:00.000Z",
        paymentMethod: "CARD",
        items: [
          { productName: "Untracked", quantity: 1, priceAtSale: 200, subtotal: 200 },
        ],
      },
    ]);
    const report = buildReport(
      sales,
      0,
      new Date("2026-11-30T12:00:00.000Z")
    );

    expect(report.netRevenue).toBe(350);
    expect(report.totalCost).toBe(130);
    expect(report.grossProfit).toBe(20);
    expect(report.costTrackedSales).toBe(2);
    expect(report.trendMode).toBe("profit");
    expect(report.profitLoss).toHaveLength(1);
    expect(report.profitLoss[0].revenue).toBe(350);
    expect(report.profitLoss[0].cost).toBe(130);
    expect(report.profitLoss[0].profit).toBe(20);
    expect(report.profitLoss[0].sales).toBe(2);
    expect(report.profitLoss[0].change).toBe(0);
  });

  it("falls back to a net sales trend with period changes when costs are missing", () => {
    const sales = normalizeSales([
      {
        id: 21,
        totalAmount: 100,
        createdAt: "2026-11-28T10:00:00.000Z",
        paymentMethod: "CASH",
        items: [
          { productName: "Mouse", quantity: 1, priceAtSale: 100, subtotal: 100 },
        ],
      },
      {
        id: 22,
        totalAmount: 250,
        createdAt: "2026-11-29T10:00:00.000Z",
        paymentMethod: "UPI",
        items: [
          { productName: "Mouse", quantity: 2, priceAtSale: 125, subtotal: 250 },
        ],
      },
    ]);
    const report = buildReport(
      sales,
      7,
      new Date("2026-11-30T12:00:00.000Z")
    );

    expect(report.costTrackedSales).toBe(0);
    expect(report.trendMode).toBe("sales");
    expect(report.profitLoss).toHaveLength(7);
    expect(report.profitLoss[4]).toMatchObject({ revenue: 100, profit: 0, sales: 0 });
    expect(report.profitLoss[4].change).toBe(100);
    expect(report.profitLoss[5]).toMatchObject({ revenue: 250, profit: 0, sales: 0 });
    expect(report.profitLoss[5].change).toBe(150);
    expect(report.profitLoss[6]).toMatchObject({ revenue: 0, profit: 0, sales: 0 });
    expect(report.profitLoss[6].change).toBe(-250);
  });
});

describe("filterSalesByRange", () => {
  it("keeps sales inside the window and supports all time", () => {
    const sales = [
      ...normalizeSales(camelCaseSales),
      ...normalizeSales(snakeCaseSales),
    ];
    const now = new Date("2026-11-29T10:00:00.000Z");

    expect(filterSalesByRange(sales, 7, now)).toHaveLength(2);
    expect(filterSalesByRange(sales, 0, now)).toHaveLength(2);

    const oldSale = normalizeSales([
      {
        id: 9,
        totalAmount: 10,
        paymentMethod: "CARD",
        createdAt: "2026-01-01T10:00:00.000Z",
        items: [],
      },
    ]);
    expect(filterSalesByRange(oldSale, 7, now)).toHaveLength(0);
  });
});
