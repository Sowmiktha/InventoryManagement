"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import BarcodeScanner from "@/components/BarcodeScanner";
import BatchFields, {
  makeDefaultBatchSelection,
  parseBatchSerialNumbers,
  type BatchSelection,
} from "@/components/BatchFields";
import ComplianceFields, {
  makeDefaultComplianceDetails,
  type ComplianceDetails,
} from "@/components/ComplianceFields";
import { useAuth } from "@/components/AuthProvider";
import OrderDetailsFields, {
  type OrderDetails,
} from "@/components/OrderDetailsFields";
import RequireAuth from "@/components/RequireAuth";
import SerialBarcodeScanner from "@/components/SerialBarcodeScanner";
import SalesHistoryTable from "@/components/SalesHistoryTable";
import {
  formatCurrency,
  normalizeSales,
  type PaymentMethod,
  type Sale,
} from "@/lib/format";

type Product = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  price: number;
  barcode: string | null;
};

type CartItem = {
  product: Product;
  quantity: number;
  batch: BatchSelection;
};

async function fetchProducts(): Promise<Product[]> {
  const response = await fetch("/api/products");
  if (!response.ok) throw new Error("Could not load products.");
  return response.json();
}

async function fetchSales(): Promise<Sale[]> {
  const response = await fetch("/api/sales");
  if (!response.ok) throw new Error("Could not load sales history.");
  return normalizeSales(await response.json());
}

function makeDefaultOrderDetails(createdBy = "StockPilot"): OrderDetails {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  const stamp = local.toISOString().slice(0, 16);

  return {
    orderDate: stamp,
    customer: "",
    shipDate: stamp.slice(0, 10),
    createdBy,
    bankAccount: "",
  };
}

function orderDetailsForSubmit(details: OrderDetails) {
  const parsedDate = details.orderDate ? new Date(details.orderDate) : null;

  return {
    ...details,
    orderDate:
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString()
        : "",
  };
}

function complianceForSubmit(details: ComplianceDetails) {
  const rawRate = details.gstRate.trim();
  const parsedRate = rawRate === "" ? 0 : Number(rawRate);

  return {
    gstin: details.gstin.trim(),
    gstRate: Number.isFinite(parsedRate) ? parsedRate : 0,
    placeOfSupply: details.placeOfSupply.trim(),
    invoiceNumber: details.invoiceNumber.trim(),
    invoiceDate: details.invoiceDate,
    ewayBillNumber: details.ewayBillNumber.trim(),
  };
}

export default function SalesPage() {
  return (
    <RequireAuth permission="sales:write">
      <SalesContent />
    </RequireAuth>
  );
}

function SalesContent() {
  const { user } = useAuth();
  const defaultCreatedBy = user?.name || "StockPilot";

  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceived, setCashReceived] = useState("");
  const [loading, setLoading] = useState(true);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [productError, setProductError] = useState("");
  const [message, setMessage] = useState("");
  const [completedSaleId, setCompletedSaleId] = useState<number | null>(null);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<number, string>>({});
  const [orderDetails, setOrderDetails] = useState<OrderDetails>(() =>
    makeDefaultOrderDetails()
  );
  const [compliance, setCompliance] = useState<ComplianceDetails>(() =>
    makeDefaultComplianceDetails()
  );
  const [expandedCartItemId, setExpandedCartItemId] = useState<number | null>(null);
  const createdByTouchedRef = useRef(false);

  useEffect(() => {
    if (createdByTouchedRef.current) return;
    setOrderDetails((current) =>
      current.createdBy === "" || current.createdBy === "StockPilot"
        ? { ...current, createdBy: defaultCreatedBy }
        : current
    );
  }, [defaultCreatedBy]);

  const loadProducts = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
    } catch (loadError) {
      console.error(loadError);
      setProductError("Could not load products. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retryProducts = useCallback(() => {
    setProductError("");
    setLoading(true);
    void loadProducts();
  }, [loadProducts]);

  const loadSales = useCallback(async () => {
    try {
      setSales(await fetchSales());
    } catch (loadError) {
      console.error(loadError);
      setSalesError("Could not load sales history.");
    } finally {
      setSalesLoading(false);
    }
  }, []);

  const retrySales = useCallback(() => {
    setSalesError("");
    setSalesLoading(true);
    void loadSales();
  }, [loadSales]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadProducts();
      void loadSales();
    });
  }, [loadProducts, loadSales]);

  const matchingProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];

    return products
      .filter((product) =>
        `${product.name} ${product.category} ${product.barcode ?? ""}`
          .toLowerCase()
          .includes(term)
      )
      .slice(0, 8);
  }, [products, search]);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const total = subtotal;
  const cashAmount = Number(cashReceived);
  const cashShort =
    paymentMethod === "CASH" &&
    (!Number.isFinite(cashAmount) || cashAmount < total);
  const changeDue = Math.max(0, cashAmount - total);

  function fillDefaultOrderDetails() {
    setOrderDetails((current) =>
      current.orderDate ||
      current.customer ||
      current.shipDate ||
      current.createdBy ||
      current.bankAccount
        ? current
        : makeDefaultOrderDetails(defaultCreatedBy)
    );
  }

  function addToCart(product: Product): boolean {
    setError("");
    setMessage("");
    fillDefaultOrderDetails();

    if (product.quantity < 1) {
      setError(`${product.name} is out of stock.`);
      return false;
    }

    const existing = cart.find((item) => item.product.id === product.id);
    if (existing && existing.quantity >= product.quantity) {
      setError(`Only ${product.quantity} of ${product.name} are in stock.`);
      return false;
    }

    setCart((currentCart) => {
      const existingItem = currentCart.find(
        (item) => item.product.id === product.id
      );

      if (existingItem) {
        return currentCart.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...currentCart,
        { product, quantity: 1, batch: makeDefaultBatchSelection() },
      ];
    });
    setSearch("");
    return true;
  }

  function addBarcodeToCart(rawBarcode: string) {
    const barcode = rawBarcode.trim().toLowerCase();
    const product = products.find(
      (item) => item.barcode?.toLowerCase() === barcode
    );

    if (!product) {
      setError(`No product found for barcode "${rawBarcode.trim()}".`);
      return;
    }

    if (addToCart(product)) {
      setExpandedCartItemId(product.id);
    }
  }

  function addScannedProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    addBarcodeToCart(search);
  }

  function changeQuantity(productId: number, quantity: number) {
    const line = cart.find((item) => item.product.id === productId);
    if (!line) return;

    const safeQuantity = Math.min(line.product.quantity, Math.max(1, quantity));
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.product.id === productId ? { ...item, quantity: safeQuantity } : item
      )
    );
    setQuantityDrafts((current) => ({
      ...current,
      [productId]: String(safeQuantity),
    }));
  }

  function handleQuantityDraft(productId: number, value: string) {
    setQuantityDrafts((current) => ({ ...current, [productId]: value }));

    const nextQuantity = Number(value);
    if (value !== "" && Number.isInteger(nextQuantity) && nextQuantity > 0) {
      changeQuantity(productId, nextQuantity);
    }
  }

  function resetQuantityDraft(productId: number, quantity: number) {
    setQuantityDrafts((current) => ({
      ...current,
      [productId]: String(quantity),
    }));
  }

  function updateBatchField(
    productId: number,
    field: keyof BatchSelection,
    value: string
  ) {
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.product.id === productId
          ? { ...item, batch: { ...item.batch, [field]: value } }
          : item
      )
    );
  }

  function removeFromCart(productId: number) {
    setCart((currentCart) =>
      currentCart.filter((item) => item.product.id !== productId)
    );
    setQuantityDrafts((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    setExpandedCartItemId((current) =>
      current === productId ? null : current
    );
  }

  async function completeSale() {
    if (cart.length === 0) {
      setError("Add at least one product before completing the sale.");
      return;
    }

    if (cashShort) {
      setError("Cash received must cover the total amount.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    setCompletedSaleId(null);

    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          ...orderDetailsForSubmit(orderDetails),
          ...complianceForSubmit(compliance),
          items: cart.map(({ product, quantity, batch }) => ({
            productId: product.id,
            quantity,
            batchNumber: batch.batchNumber.trim(),
            serialNumbers: parseBatchSerialNumbers(batch.serialNumbers),
          })),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not complete the sale.");
      }

      setCart([]);
      setQuantityDrafts({});
      setCashReceived("");
      setExpandedCartItemId(null);
      setOrderDetails(makeDefaultOrderDetails(defaultCreatedBy));
      createdByTouchedRef.current = false;
      setCompliance(makeDefaultComplianceDetails());
      setCompletedSaleId(data.sale.id);
      setMessage(`Sale #${data.sale.id} completed successfully.`);
      await Promise.all([loadProducts(), loadSales()]);
    } catch (saleError) {
      console.error(saleError);
      setError(
        saleError instanceof Error
          ? saleError.message
          : "Could not complete the sale."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">New sale</h1>
        <p className="mt-2 text-slate-500">
          Scan a barcode or search for products, then complete checkout.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {message}{" "}
          {completedSaleId !== null && (
            <Link
              href={`/receipt/${completedSaleId}`}
              target="_blank"
              className="font-semibold underline"
            >
              View receipt
            </Link>
          )}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold">Find products</h2>
          <p className="mb-4 mt-1 text-sm text-slate-500">
            Use a keyboard scanner, a USB/serial scanner, or your camera where supported.
          </p>

          {productError && (
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-red-700">
                {productError}
              </p>
              <button
                type="button"
                onClick={retryProducts}
                disabled={loading}
                className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                {loading ? "Retrying..." : "Retry"}
              </button>
            </div>
          )}

          <form onSubmit={addScannedProduct}>
            <label className="sr-only" htmlFor="product-search">
              Search products or scan barcode
            </label>
            <input
              id="product-search"
              autoFocus
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setError("");
              }}
              placeholder="Search product name or scan barcode..."
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-indigo-500"
            />
          </form>

          <BarcodeScanner
            buttonLabel="Scan sale barcode"
            onDetected={(value) => addBarcodeToCart(value)}
          />
          <SerialBarcodeScanner
            buttonLabel="Connect serial sale scanner"
            onDetected={(value) => addBarcodeToCart(value)}
          />

          <div className="mt-4 divide-y">
            {loading ? (
              <p className="py-5 text-center text-sm text-slate-500">
                Loading products...
              </p>
            ) : matchingProducts.length > 0 ? (
              matchingProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{product.name}</p>
                    <p className="text-sm text-slate-500">
                      {product.barcode || "No barcode"} · Stock {product.quantity} ·{" "}
                      {formatCurrency(product.price)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={product.quantity < 1}
                    onClick={() => addToCart(product)}
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {product.quantity > 0 ? "Add to sale" : "Out of stock"}
                  </button>
                </div>
              ))
            ) : (
              <p className="py-5 text-center text-sm text-slate-500">
                {search.trim()
                  ? "No matching products. For a barcode, press Enter to look it up."
                  : "Start typing a product name or scan a barcode."}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold">Shopping cart</h2>
          {cart.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No products in this sale yet.
            </p>
          ) : (
            <div className="mt-3 divide-y">
              {cart.map(({ product, quantity, batch }) => {
                const draft = quantityDrafts[product.id] ?? String(quantity);

                return (
                  <div key={product.id} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{product.name}</p>
                        <p className="text-sm text-slate-500">
                          {formatCurrency(product.price)} each
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCartItemId((current) =>
                              current === product.id ? null : product.id
                            )
                          }
                          disabled={saving}
                          aria-expanded={expandedCartItemId === product.id}
                          aria-label={`Order details for ${product.name}`}
                          className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-40"
                        >
                          {expandedCartItemId === product.id
                            ? "Hide details"
                            : "Details"}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(product.id)}
                          disabled={saving}
                          className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-40"
                          aria-label={`Remove ${product.name} from sale`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Decrease ${product.name} sale quantity`}
                          disabled={saving || quantity <= 1}
                          onClick={() => changeQuantity(product.id, quantity - 1)}
                          className="rounded border px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          aria-label={`${product.name} sale quantity`}
                          type="number"
                          min="1"
                          max={product.quantity}
                          step="1"
                          value={draft}
                          disabled={saving}
                          onChange={(event) =>
                            handleQuantityDraft(product.id, event.target.value)
                          }
                          onBlur={() => resetQuantityDraft(product.id, quantity)}
                          className="w-16 rounded border px-2 py-1 text-center"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${product.name} sale quantity`}
                          disabled={saving || quantity >= product.quantity}
                          onClick={() => changeQuantity(product.id, quantity + 1)}
                          className="rounded border px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-semibold">
                        {formatCurrency(product.price * quantity)}
                      </span>
                    </div>

                    {expandedCartItemId === product.id && (
                      <div className="mt-3 space-y-3">
                        <p className="text-xs text-slate-500">
                          These details apply to the whole sale.
                        </p>
                        <OrderDetailsFields
                          idPrefix={`sale-${product.id}`}
                          value={orderDetails}
                          onChange={(field, value) => {
                            if (field === "createdBy") {
                              createdByTouchedRef.current = true;
                            }
                            setOrderDetails((current) => ({
                              ...current,
                              [field]: value,
                            }));
                          }}
                        />
                        <ComplianceFields
                          idPrefix={`sale-${product.id}-compliance`}
                          value={compliance}
                          disabled={saving}
                          onChange={(field, value) =>
                            setCompliance((current) => ({
                              ...current,
                              [field]: value,
                            }))
                          }
                        />
                        <BatchFields
                          idPrefix={`sale-${product.id}-batch`}
                          value={batch}
                          disabled={saving}
                          productName={product.name}
                          quantity={quantity}
                          onChange={(field, value) =>
                            updateBatchField(product.id, field, value)
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 border-t pt-4">
            <label
              htmlFor="payment-method"
              className="text-sm font-medium text-slate-700"
            >
              Payment method
            </label>
            <select
              id="payment-method"
              value={paymentMethod}
              disabled={saving}
              onChange={(event) =>
                setPaymentMethod(event.target.value as PaymentMethod)
              }
              className="mt-1 w-full rounded-lg border bg-white p-2.5 disabled:opacity-50"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
            </select>

            {paymentMethod === "CASH" && (
              <label className="mt-3 block text-sm font-medium text-slate-700">
                Cash received (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cashReceived}
                  disabled={saving}
                  onChange={(event) => setCashReceived(event.target.value)}
                  placeholder="Enter amount handed over"
                  className="mt-1 w-full rounded-lg border bg-white p-2.5 disabled:opacity-50"
                />
              </label>
            )}

            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-lg font-bold">
              <span>Total</span>
              <span>{formatCurrency(total)}</span>
            </div>
            {paymentMethod === "CASH" && cashAmount > 0 && (
              <div className="mt-2 flex items-center justify-between text-sm text-slate-600">
                <span>Change due</span>
                <span>{formatCurrency(changeDue)}</span>
              </div>
            )}
            {cashShort && (
              <p className="mt-2 text-sm text-red-700">
                Cash received is less than the total.
              </p>
            )}
            <button
              type="button"
              disabled={saving || loading || cart.length === 0 || cashShort}
              onClick={() => void completeSale()}
              className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Completing sale..." : "Complete sale"}
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Sales history</h2>
            <p className="text-sm text-slate-500">Showing the latest 10 completed sales.</p>
          </div>
          <Link href="/sales-history" className="text-sm font-medium text-indigo-700 hover:underline">
            View all sales →
          </Link>
        </div>
        <SalesHistoryTable
          sales={sales}
          loading={salesLoading}
          retrying={salesLoading}
          error={salesError}
          limit={10}
          onRetry={retrySales}
        />
      </section>
    </main>
  );
}
