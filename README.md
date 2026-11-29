# StockPilot

StockPilot is an inventory and point-of-sale (POS) app built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS 4. The UI talks to the Next.js API routes with `fetch`; those routes use `pg` and PostgreSQL configured through `.env.local`.

## Requirements

- Node.js **22.12+** (CI and Docker use Node 22).
- PostgreSQL configured through `.env.local`.
- A browser with camera access for camera barcode scanning. Chrome or Edge on HTTPS/localhost is needed for USB/serial barcode scanners. Keyboard barcode scanners and manual entry work everywhere.

## What is implemented

- Inventory dashboard: product list, search, add, **edit**, delete (with confirmation), total product/unit counts and low-stock indicators.
- Barcode stock adjustments: add or remove stock from the dashboard; every change is shown in the stock movement history.
- Barcode scanning: keyboard scanners enter into any barcode/search field, plus optional **camera** decoding with ZXing and native **USB/serial (Web Serial)** scanners.
- Sales screen: product search/barcode scanning, cart quantity controls, cash/UPI/card payment, cash-received and change-due helper, and checkout. After a scan, each cart item has a compact **Details** button that expands order date, customer, ship date, created by and bank account fields.
- Sales history on the sales page (latest 10) and a full `/sales-history` page with search.
- Printable receipt page at `/receipt/[id]` with a print button and print stylesheet.
- Reports & analytics at `/reports`: revenue, sales count, units sold, average sale, payment-method split, top products and low-stock alerts, with a 7/30/90/all-time filter.
- Shared navigation with a clickable StockPilot brand that returns to the dashboard and reloads it when already there, reusable sales table, reusable confirmation dialog, accessible camera/serial scanners and shared currency/date/report helpers.
- Idempotent SQL migrations with a migration tracking table and `npm run db:migrate`.
- 39 unit/component tests (Vitest + React Testing Library), typecheck/lint scripts, CI, Docker, local Git history and a clean `npm audit` report.

## Project structure

| Path | Responsibility |
| --- | --- |
| `app/page.tsx` | Inventory dashboard, product add/edit form, delete confirmation, stock adjustment and movement history. |
| `app/sales/page.tsx` | POS screen: search/scan, cart with expandable order details, payment, checkout and recent sales. |
| `app/sales-history/page.tsx` | Searchable full sales history. |
| `app/reports/page.tsx` | Reports and analytics computed from sales and products. |
| `app/receipt/[id]/page.tsx` | Receipt route with a suspense boundary around the client receipt view. |
| `app/layout.tsx` | Root layout and shared navigation. |
| `app/globals.css` | Tailwind import, theme tokens and print styles. |
| `app/api/products/route.ts` | Product GET, POST, **PATCH**, **PUT** and soft-delete endpoints. |
| `app/api/inventory/route.ts` | Stock changes by barcode and movement history. |
| `app/api/sales/route.ts` | Sales history (latest 50) and transactional checkout. |
| `app/api/sales-history/route.ts` | Complete sales history with line items. |
| `app/api/db-test/route.ts` | Database connection check. |
| `lib/db.ts` | Shared PostgreSQL pool built from environment variables. |
| `lib/format.ts` | Currency/date helpers, sales normalisation and report aggregation. |
| `lib/browser.ts` | Small browser helper used by the StockPilot brand to reload the dashboard. |
| `components/BarcodeScanner.tsx` | ZXing-based camera barcode scanner with automatic stream cleanup. |
| `components/OrderDetailsFields.tsx` | Collapsible order-date, customer, ship-date, created-by and bank-account form fields. |
| `components/SerialBarcodeScanner.tsx` | Web Serial scanner for USB/RS-232 barcode devices that expose a serial port. |
| `lib/serialBarcode.ts` | Serial scan line parser for CR/LF-terminated and unterminated barcodes. |
| `components/SiteHeader.tsx` | Shared navigation with active-route state. |
| `components/SalesHistoryTable.tsx` | Reusable sales table with receipt links and retry state. |
| `components/StockAdjustmentForm.tsx` | Barcode-based ADD/REMOVE form. |
| `components/ReceiptView.tsx` | Client receipt loader with retry, missing and invalid-ID states. |
| `components/ConfirmDialog.tsx` | Accessible confirmation dialog. |
| `components/PrintButton.tsx` | `window.print()` trigger for receipts. |
| `tests/` | 10 files / 39 Vitest tests covering helpers and interactive components. |
| `db/migrations/` | Versioned SQL schema migrations applied by the migration script. |
| `scripts/migrate.mjs` | Idempotent migration runner with an advisory lock and `schema_migrations` tracking table. |
| `.github/workflows/ci.yml` | Lint, typecheck, test and build on push/pull request. |
| `Dockerfile`, `.dockerignore` | Production container build on Node 22. |

## How the app works

Pages under `app/` are Client Components where interactivity is needed (`"use client"`). They call the API routes with `fetch` and never connect to PostgreSQL directly. The receipt route wraps a client `ReceiptView` in `Suspense`; it fetches `/api/sales-history` and renders retry, not-found and invalid-ID states.

Both sales endpoints return slightly different shapes (`/api/sales` uses camelCase, `/api/sales-history` uses snake_case). `lib/format.ts` normalises them into one `Sale` type, so the shared sales table and reports work with either endpoint.

Checkout sends product IDs, quantities, the payment method and the optional order details. The API reads current prices and stock, saves a snapshot of each sold item, deducts stock, stores the order details and commits everything in one transaction. The cash-received field is a UI aid; the authoritative total always comes from the server.

Product editing uses `PATCH /api/products` for partial updates and `PUT /api/products` for full replacement of editable details. Both validate the product ID and fields, preserve `is_active`, and return `409` when a barcode belongs to another product. Stock quantity is changed through `/api/inventory` so every movement stays recorded.

Camera scanning uses the ZXing browser decoder and requests the rear camera on HTTPS/localhost. It decodes EAN-13/8, UPC-A/E, Code 128, Code 39, ITF and QR codes without depending on the native `BarcodeDetector` API. The scanner releases the camera automatically after a successful scan, when stopped manually, or when the component unmounts.

USB/RS-232 scanners that present as a serial port are read with the Web Serial API in Chrome or Edge on HTTPS/localhost. The user picks the device and baud rate (default 9600), then connected scans stay active for multiple reads. `\r`, `\n` and `\r\n` terminate a scan; a short idle timeout also flushes devices that omit a terminator. Ports and reader locks are released on disconnect, unmount or error. Unsupported browsers still support keyboard scanners and typed barcodes.

## Run locally

1. Install dependencies: `npm install` (or `npm ci`).
2. Copy `.env.example` to `.env.local` and set your PostgreSQL credentials. Never commit `.env.local`.
3. Apply the schema migrations: `npm run db:migrate`. This creates `products`, `inventory_movements`, `sales`, `sale_items` and the migration tracking table if they do not exist.
4. Start the app: `npm run dev`, then open <http://localhost:3000>.
5. Check <http://localhost:3000/api/db-test> to verify the database connection.

Migrations are versioned in `db/migrations/` and safe to rerun. Sample seed data is not bundled; create products through the dashboard or API.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with Turbopack. |
| `npm run build` | Production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | ESLint (Next.js core web vitals + TypeScript rules). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run db:migrate` | Apply pending SQL migrations to the configured PostgreSQL database. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |

## Deployment

- **CI:** `.github/workflows/ci.yml` installs with `npm ci`, then runs lint, typecheck, 39 tests and a production build on Node 22.
- **Docker:** `docker build -t stockpilot .` followed by `docker run -p 3000:3000 --env-file .env.local stockpilot`. Provide the database settings at runtime and apply migrations with `docker run --rm --env-file .env.local stockpilot npm run db:migrate` before first use.
- **Hosted Node platforms:** set the five `DB_*` environment variables in the platform's dashboard, run `npm ci && npm run db:migrate && npm run build`, then `npm start`.

## Security and dependency status

- Next.js and `eslint-config-next` are pinned to **16.4.6**, which fixes the advisories affecting 16.4.0.
- Vitest 5.1.2 and `@types/node` 22 are used for the test toolchain.
- `.env.local` is ignored by Git and was never committed.
- `npm audit` reports **0 vulnerabilities** at the current lockfile.

## Scope note

Product editing, camera and USB/serial barcode scanning, and automated database migrations are implemented. Sample seed data remains outside the repository; products can be created through the UI or API. No other requested frontend or project-level feature is incomplete.

## Project walkthrough / possible teacher questions

**What technologies did you use?**  
Next.js 16 with the App Router, React 19, TypeScript, Tailwind CSS 4, Vitest, `pg` on the server and GitHub Actions for CI.

**How does the frontend communicate with the database?**  
The browser sends HTTP requests to `/api/...` route handlers. Those handlers use the shared pool in `lib/db.ts` to run parameterised SQL.

**How is a barcode used?**  
It is stored on the product, used by the dashboard stock-adjustment form, typed or keyboard-scanned into the sales search field, read from a camera with the ZXing browser decoder, or read directly from a USB/RS-232 scanner through Web Serial.

**How do you edit a product?**  
The dashboard Edit button opens a prefilled form and sends `PATCH /api/products`. `PUT /api/products` is also available when a client needs to replace all editable fields. Stock changes still go through `/api/inventory` so they remain auditable.

**How is stock kept safe?**  
Inventory and checkout routes use transactions and `SELECT ... FOR UPDATE`. The UI also disables cart quantities above available stock, but the server remains authoritative.

**How are reports calculated?**  
`/reports` loads sales and products through the existing APIs, filters by date range in the browser and aggregates revenue, payment splits, top products and low-stock items in `lib/format.ts`.

**How are receipts printed?**  
The sales history links to `/receipt/[id]`. The route renders a client receipt view with retry states, and print CSS reduces it to a narrow paper layout and hides navigation/buttons.

**What has not been completed yet?**  
Nothing within the requested application scope. Database migrations are included; only optional sample seed data is left out.
