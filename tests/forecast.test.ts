import { describe, expect, it } from "vitest";
import type { Sale } from "../lib/format";
import {
  calculateForecasts,
  lowStockCount,
  type ForecastProduct,
} from "../lib/forecast";

const now = new Date("2026-11-30T00:00:00.000Z");

function sale(
  id: number,
  createdAt: string,
  productName: string,
  quantity: number
): Sale {
  return {
    id,
    totalAmount: quantity * 10,
    paymentMethod: "CASH",
    createdAt,
    orderDate: null,
    customer: null,
    shipDate: null,
    createdBy: null,
    bankAccount: null,
    invoiceNumber: null,
    gstin: null,
    gstRate: 0,
    taxableAmount: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    ewayBillNumber: null,
    placeOfSupply: null,
    invoiceDate: null,
    items: [
      {
        productName,
        quantity,
        priceAtSale: 10,
        costAtSale: null,
        subtotal: quantity * 10,
        batches: [],
      },
    ],
  };
}

const products: ForecastProduct[] = [
  {
    id: 1,
    name: "Notebook",
    quantity: 5,
    minimumStock: 8,
    reorderPoint: 10,
    maxStock: 50,
    leadTimeDays: 7,
  },
  {
    id: 2,
    name: "Pen",
    quantity: 20,
    minimumStock: 5,
    reorderPoint: 10,
    maxStock: 30,
    leadTimeDays: 5,
  },
  {
    id: 3,
    name: "Marker",
    quantity: 12,
    minimumStock: 5,
    reorderPoint: 10,
    maxStock: 40,
    leadTimeDays: 10,
  },
];

const sales: Sale[] = [
  sale(1, "2026-11-20T10:00:00.000Z", "Notebook", 12),
  sale(2, "2026-11-25T10:00:00.000Z", "Notebook", 18),
  sale(3, "2026-11-26T10:00:00.000Z", "Pen", 20),
  sale(4, "2026-11-27T10:00:00.000Z", "Marker", 30),
  sale(5, "2026-09-01T10:00:00.000Z", "Notebook", 100),
];

describe("calculateForecasts", () => {
  it("classifies LOW, WATCH and OK products with reorder suggestions", () => {
    const forecasts = calculateForecasts(products, sales, now);

    const notebook = forecasts.find((item) => item.id === 1)!;
    expect(notebook.status).toBe("LOW");
    expect(notebook.unitsSold).toBe(30);
    expect(notebook.averageDailySales).toBe(1);
    expect(notebook.daysOfCover).toBe(5);
    expect(notebook.reorderQuantity).toBe(45);

    const pen = forecasts.find((item) => item.id === 2)!;
    expect(pen.status).toBe("OK");
    expect(pen.reorderQuantity).toBe(0);

    const marker = forecasts.find((item) => item.id === 3)!;
    expect(marker.status).toBe("WATCH");
    expect(marker.daysOfCover).toBe(12);
    expect(marker.reorderQuantity).toBe(28);

    expect(lowStockCount(forecasts)).toBe(1);
  });

  it("falls back to minimum stock when no reorder point is configured", () => {
    const [forecast] = calculateForecasts(
      [
        {
          id: 4,
          name: "Cable",
          quantity: 4,
          minimumStock: 5,
          reorderPoint: 0,
          maxStock: 0,
          leadTimeDays: 0,
        },
      ],
      [],
      now
    );

    expect(forecast.status).toBe("LOW");
    expect(forecast.daysOfCover).toBeNull();
    expect(forecast.targetStock).toBe(5);
    expect(forecast.reorderQuantity).toBe(1);
  });
});
