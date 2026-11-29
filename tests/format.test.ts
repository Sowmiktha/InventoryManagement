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
    items: [
      {
        productName: "Keyboard",
        quantity: 2,
        priceAtSale: 100,
        subtotal: 200,
      },
      {
        productName: "Mouse",
        quantity: 1,
        priceAtSale: 50,
        subtotal: 50,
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
    items: [
      {
        productName: "Mouse",
        quantity: 2,
        price: "60",
        subtotal: "120",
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
    expect(sale.items[0].productName).toBe("Keyboard");
    expect(sale.orderDate).toBe("2026-11-24T10:00:00.000Z");
    expect(sale.customer).toBe("Meera");
    expect(sale.shipDate).toBe("2026-11-26");
    expect(sale.createdBy).toBe("Anita");
    expect(sale.bankAccount).toBe("SBI ****9876");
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
    expect(sale.items[0]).toEqual({
      productName: "Mouse",
      quantity: 2,
      priceAtSale: 60,
      subtotal: 120,
    });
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
