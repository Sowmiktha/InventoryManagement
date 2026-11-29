export type PaymentMethod = "CASH" | "UPI" | "CARD";

export type SaleItem = {
  productName: string;
  quantity: number;
  priceAtSale: number;
  subtotal: number;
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

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function toNullableText(value: unknown): string | null {
  return toText(value).trim() || null;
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

      items.push({ productName, quantity, priceAtSale, subtotal });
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

export type Report = {
  sales: Sale[];
  totalRevenue: number;
  saleCount: number;
  unitsSold: number;
  averageSale: number;
  paymentBreakdown: PaymentBreakdown[];
  topProducts: TopProduct[];
};

export function buildReport(sales: Sale[]): Report {
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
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
  }

  return {
    sales,
    totalRevenue,
    saleCount: sales.length,
    unitsSold,
    averageSale: sales.length > 0 ? totalRevenue / sales.length : 0,
    paymentBreakdown: [...paymentTotals.values()],
    topProducts: [...productTotals.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5),
  };
}
