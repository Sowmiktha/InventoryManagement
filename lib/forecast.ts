export type ForecastSale = {
  createdAt: string | null;
  items: {
    productId?: number | null;
    productName: string;
    quantity: number;
  }[];
};

export type ForecastProduct = {
  id: number;
  name: string;
  quantity: number;
  minimumStock: number;
  reorderPoint: number;
  maxStock: number;
  leadTimeDays: number;
};

export type ForecastStatus = "LOW" | "WATCH" | "OK";

export type ProductForecast = ForecastProduct & {
  unitsSold: number;
  averageDailySales: number;
  daysOfCover: number | null;
  targetStock: number;
  reorderQuantity: number;
  status: ForecastStatus;
};

const DEFAULT_WINDOW_DAYS = 30;

export function calculateForecasts(
  products: ForecastProduct[],
  sales: ForecastSale[],
  now: Date = new Date(),
  windowDays = DEFAULT_WINDOW_DAYS
): ProductForecast[] {
  const cutoff = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const soldById = new Map<number, number>();
  const soldByName = new Map<string, number>();

  for (const sale of sales) {
    if (!sale.createdAt) continue;
    const soldAt = new Date(sale.createdAt).getTime();
    if (Number.isNaN(soldAt) || soldAt < cutoff) continue;

    for (const item of sale.items) {
      if (item.productId !== undefined && item.productId !== null) {
        soldById.set(
          item.productId,
          (soldById.get(item.productId) ?? 0) + item.quantity
        );
      } else {
        soldByName.set(
          item.productName,
          (soldByName.get(item.productName) ?? 0) + item.quantity
        );
      }
    }
  }

  return products.map((product) => {
    const unitsSold =
      soldById.get(product.id) ?? soldByName.get(product.name) ?? 0;
    const averageDailySales = unitsSold / windowDays;
    const daysOfCover =
      averageDailySales > 0 ? product.quantity / averageDailySales : null;

    const reorderPoint =
      product.reorderPoint > 0
        ? product.reorderPoint
        : product.minimumStock;
    const coveredDemand = averageDailySales * product.leadTimeDays;
    const targetStock = Math.max(
      product.maxStock,
      reorderPoint + coveredDemand,
      1
    );

    let status: ForecastStatus = "OK";
    if (product.quantity <= reorderPoint) status = "LOW";
    else if (product.quantity <= reorderPoint + coveredDemand) status = "WATCH";

    const reorderQuantity =
      status === "OK" ? 0 : Math.max(0, Math.ceil(targetStock - product.quantity));

    return {
      ...product,
      unitsSold,
      averageDailySales,
      daysOfCover,
      targetStock: Math.ceil(targetStock),
      reorderQuantity,
      status,
    };
  });
}

export function lowStockCount(forecasts: ProductForecast[]): number {
  return forecasts.filter((item) => item.status === "LOW").length;
}
