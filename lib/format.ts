export type PaymentMethod = "CASH" | "UPI" | "CARD";

export type SaleBatchTrace = {
  batchNumber: string;
  quantity: number;
  serialNumbers: string[];
  expiryDate: string | null;
};

export type SaleItem = {
  productName: string;
  quantity: number;
  priceAtSale: number;
  costAtSale: number | null;
  subtotal: number;
  batches: SaleBatchTrace[];
};

export type Sale = {
  id: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  createdAt: string | null;
  orderDate: string | null;
  customer: string | null;
  shipDate: string | null;
  createdBy: string | null;
  bankAccount: string | null;
  invoiceNumber: string | null;
  gstin: string | null;
  gstRate: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  ewayBillNumber: string | null;
  placeOfSupply: string | null;
  invoiceDate: string | null;
  items: SaleItem[];
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatDateTime(value: string | null): string {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN");
}

export function formatDate(value: string | null): string {
  if (!value) return "—";

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number {
  const converted = typeof value === "number" ? value : Number(value);
  return Number.isFinite(converted) ? converted : 0;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const converted = typeof value === "number" ? value : Number(value);
  return Number.isFinite(converted) ? converted : null;
}

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function toNullableText(value: unknown): string | null {
  return toText(value).trim() || null;
}

function normalizeBatches(value: unknown): SaleBatchTrace[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((raw) => {
    if (!isRecord(raw)) return [];

    const batchNumber = toText(raw.batchNumber ?? raw.batch_number).trim();
    if (!batchNumber) return [];

    return [
      {
        batchNumber,
        quantity: toNumber(raw.quantity),
        serialNumbers: (() => {
          const value = raw.serialNumbers ?? raw.serial_numbers;
          if (!Array.isArray(value)) return [];
          return value
            .filter((serial): serial is string => typeof serial === "string")
            .map((serial) => serial.trim())
            .filter(Boolean);
        })(),
        expiryDate: toNullableText(raw.expiryDate ?? raw.expiry_date),
      },
    ];
  });
}

/**
 * The two sales endpoints return slightly different field names
 * (`/api/sales` is camelCase, `/api/sales-history` is snake_case).
 * This normalises both into one shape for the UI.
 */
export function normalizeSales(input: unknown): Sale[] {
  if (!Array.isArray(input)) return [];

  const sales: Sale[] = [];

  for (const value of input) {
    if (!isRecord(value)) continue;

    const id = Number(value.id ?? value.sale_id);
    if (!Number.isInteger(id) || id <= 0) continue;

    const rawItems = Array.isArray(value.items) ? value.items : [];
    const items: SaleItem[] = [];

    for (const rawItem of rawItems) {
      if (!isRecord(rawItem)) continue;

      const productName = toText(
        rawItem.productName ?? rawItem.product_name
      ).trim();
      if (!productName) continue;

      const quantity = toNumber(rawItem.quantity);
      const priceAtSale = toNumber(
        rawItem.priceAtSale ?? rawItem.price_at_sale ?? rawItem.price
      );
      const subtotal = toNumber(rawItem.subtotal) || priceAtSale * quantity;
      const costAtSale = toNullableNumber(
        rawItem.costAtSale ?? rawItem.cost_at_sale ?? rawItem.cost
      );

      items.push({
        productName,
        quantity,
        priceAtSale,
        costAtSale,
        subtotal,
        batches: normalizeBatches(rawItem.batches),
      });
    }

    const method = toText(
      value.paymentMethod ?? value.payment_method
    ).toUpperCase();
    const paymentMethod: PaymentMethod =
      method === "UPI" || method === "CARD" ? method : "CASH";

    const createdValue = value.createdAt ?? value.created_at;
    const createdAt = toText(createdValue) || null;

    const orderDate = toNullableText(value.orderDate ?? value.order_date);
    const customer = toNullableText(value.customer);
    const shipDate = toNullableText(value.shipDate ?? value.ship_date);
    const createdBy = toNullableText(value.createdBy ?? value.created_by);
    const bankAccount = toNullableText(value.bankAccount ?? value.bank_account);

    const totalAmount =
      toNumber(value.totalAmount ?? value.total_amount) ||
      items.reduce((sum, item) => sum + item.subtotal, 0);

    sales.push({
      id,
      totalAmount,
      paymentMethod,
      createdAt,
      orderDate,
      customer,
      shipDate,
      createdBy,
      bankAccount,
      invoiceNumber: toNullableText(value.invoiceNumber ?? value.invoice_number),
      gstin: toNullableText(value.gstin),
      gstRate: toNumber(value.gstRate ?? value.gst_rate),
      taxableAmount: toNumber(value.taxableAmount ?? value.taxable_amount),
      cgst: toNumber(value.cgst),
      sgst: toNumber(value.sgst),
      igst: toNumber(value.igst),
      ewayBillNumber: toNullableText(value.ewayBillNumber ?? value.eway_bill_number),
      placeOfSupply: toNullableText(value.placeOfSupply ?? value.place_of_supply),
      invoiceDate: toNullableText(value.invoiceDate ?? value.invoice_date),
      items,
    });
  }

  return sales;
}

export type ReportRange = 7 | 30 | 90 | 0;

export function filterSalesByRange(
  sales: Sale[],
  days: ReportRange,
  now: Date
): Sale[] {
  if (days === 0) return sales;

  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  return sales.filter((sale) => {
    if (!sale.createdAt) return false;
    const date = new Date(sale.createdAt);
    return !Number.isNaN(date.getTime()) && date >= cutoff;
  });
}

export type PaymentBreakdown = {
  method: PaymentMethod;
  count: number;
  total: number;
};

export type TopProduct = {
  name: string;
  quantity: number;
  revenue: number;
};

export type ProfitLossPoint = {
  key: string;
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  sales: number;
  /** Difference between this period's plotted value and the previous one. */
  change: number;
};

export type TrendMode = "profit" | "sales";

export type Report = {
  sales: Sale[];
  totalRevenue: number;
  netRevenue: number;
  totalCost: number;
  grossProfit: number;
  costTrackedSales: number;
  saleCount: number;
  unitsSold: number;
  averageSale: number;
  paymentBreakdown: PaymentBreakdown[];
  topProducts: TopProduct[];
  profitLoss: ProfitLossPoint[];
  /** Which series the trend chart plots. */
  trendMode: TrendMode;
};

type InternalBucket = ProfitLossPoint & { start: Date; end: Date };

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function createBuckets(range: ReportRange, now: Date): InternalBucket[] {
  if (range === 0) return [];

  const daysPerBucket = range === 7 ? 1 : range === 30 ? 5 : 15;
  const bucketCount = range === 7 ? 7 : 6;
  const today = startOfDay(now);
  const buckets: InternalBucket[] = [];

  for (let index = bucketCount - 1; index >= 0; index -= 1) {
    const end = new Date(today.getTime() - index * daysPerBucket * DAY_MS);
    end.setHours(23, 59, 59, 999);
    const start = new Date(end.getTime() - (daysPerBucket - 1) * DAY_MS);
    start.setHours(0, 0, 0, 0);

    buckets.push({
      key: dateKey(start),
      label: daysPerBucket === 1 ? shortDate(start) : `${shortDate(start)}–${shortDate(end)}`,
      start,
      end,
      revenue: 0,
      cost: 0,
      profit: 0,
      sales: 0,
      change: 0,
    });
  }

  return buckets;
}

function createMonthlyBuckets(sales: Sale[]): InternalBucket[] {
  const months = new Map<string, Date>();

  for (const sale of sales) {
    if (!sale.createdAt) continue;
    const date = new Date(sale.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    months.set(key, new Date(date.getFullYear(), date.getMonth(), 1));
  }

  return [...months.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-12)
    .map(([key, start]) => ({
      key,
      label: start.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      start,
      end: new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999),
      revenue: 0,
      cost: 0,
      profit: 0,
      sales: 0,
      change: 0,
    }));
}

/** Profit uses tax-exclusive revenue so GST is never counted as profit. */
function saleNetRevenue(sale: Sale): number {
  return sale.taxableAmount > 0 ? sale.taxableAmount : sale.totalAmount;
}

/** Returns null when any line is missing a recorded cost price. */
function saleCost(sale: Sale): number | null {
  if (sale.items.length === 0) return null;

  let cost = 0;
  for (const item of sale.items) {
    if (item.costAtSale === null || !Number.isFinite(item.costAtSale)) return null;
    cost += item.costAtSale * item.quantity;
  }
  return cost;
}

export function buildReport(
  sales: Sale[],
  range: ReportRange = 30,
  now: Date = new Date()
): Report {
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
  const netRevenue = sales.reduce((sum, sale) => sum + saleNetRevenue(sale), 0);
  const unitsSold = sales.reduce(
    (sum, sale) =>
      sum + sale.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
    0
  );

  const paymentTotals = new Map<PaymentMethod, PaymentBreakdown>([
    ["CASH", { method: "CASH", count: 0, total: 0 }],
    ["UPI", { method: "UPI", count: 0, total: 0 }],
    ["CARD", { method: "CARD", count: 0, total: 0 }],
  ]);

  const productTotals = new Map<string, TopProduct>();
  const buckets = range === 0 ? createMonthlyBuckets(sales) : createBuckets(range, now);
  let totalCost = 0;
  let grossProfit = 0;
  let costTrackedSales = 0;

  for (const sale of sales) {
    const payment = paymentTotals.get(sale.paymentMethod);
    if (payment) {
      payment.count += 1;
      payment.total += sale.totalAmount;
    }

    for (const item of sale.items) {
      const product = productTotals.get(item.productName) ?? {
        name: item.productName,
        quantity: 0,
        revenue: 0,
      };
      product.quantity += item.quantity;
      product.revenue += item.subtotal;
      productTotals.set(item.productName, product);
    }

    const revenue = saleNetRevenue(sale);
    const cost = saleCost(sale);

    if (cost !== null) {
      const profit = revenue - cost;
      totalCost += cost;
      grossProfit += profit;
      costTrackedSales += 1;
    }

    if (!sale.createdAt) continue;
    const date = new Date(sale.createdAt);
    if (Number.isNaN(date.getTime())) continue;

    const bucket = buckets.find(
      (candidate) => date >= candidate.start && date <= candidate.end
    );
    if (!bucket) continue;

    bucket.revenue += revenue;
    if (cost !== null) {
      bucket.cost += cost;
      bucket.profit += revenue - cost;
      bucket.sales += 1;
    }
  }

  const trendMode: TrendMode = costTrackedSales > 0 ? "profit" : "sales";
  let previousTrendValue = 0;
  const profitLoss: ProfitLossPoint[] = buckets.map((bucket, index) => {
    const trendValue =
      trendMode === "profit" ? bucket.profit : bucket.revenue;
    const change = index === 0 ? 0 : trendValue - previousTrendValue;
    previousTrendValue = trendValue;

    return {
      key: bucket.key,
      label: bucket.label,
      revenue: bucket.revenue,
      cost: bucket.cost,
      profit: bucket.profit,
      sales: bucket.sales,
      change,
    };
  });

  return {
    sales,
    totalRevenue,
    netRevenue,
    totalCost,
    grossProfit,
    costTrackedSales,
    saleCount: sales.length,
    unitsSold,
    averageSale: sales.length > 0 ? totalRevenue / sales.length : 0,
    paymentBreakdown: [...paymentTotals.values()],
    topProducts: [...productTotals.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5),
    profitLoss,
    trendMode,
  };
}
