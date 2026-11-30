# StockPilot

StockPilot is an inventory, point-of-sale (POS), replenishment and compliance app built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and PostgreSQL. The browser talks to Next.js API routes with `fetch`; the routes use `pg` and parameterised SQL.

## Requirements

- Node.js **22.12+** (CI and Docker use Node 22).
- PostgreSQL configured through `.env.local`.
- A browser with camera access for camera barcode scanning. Chrome or Edge on HTTPS/localhost is needed for USB/serial scanners. Keyboard scanners and manual entry work everywhere.

## What is implemented

- **Inventory dashboard:** product list, search, add, edit, delete, stock adjustments and movement history.
- **Replenishment:** reorder point, minimum stock, maximum stock and lead time on every product; demand forecasting from the last 30 days of sales; LOW/WATCH/OK status, days of cover and suggested reorder quantity.
- **Low-stock notice:** opening the inventory page shows a five-second visual alert when products are low; no sounds are played. The alerts panel lists all LOW/WATCH forecasts.
- **Barcode scanning:** keyboard scanners, ZXing camera decoding and native Web Serial USB/RS-232 scanners.
- **POS checkout:** search/scan to cart, quantity controls, cash/UPI/card payment and a compact expandable **Details** button on cart items for order date, customer, ship date, created by and bank account.
- **Batch, serial and expiry tracking:** receive batches with expiry dates, suppliers and serial numbers; sales consume tracked batches first-expiry-first-out and store batch/serial traceability with each sale item.
- **GST invoicing:** optional GSTIN, GST rate, place of supply, invoice number/date and e-way bill number. The server computes taxable value and CGST/SGST (intra-state) or IGST (inter-state). Receipts show the invoice and printable CSV/JSON exports are available.
- **Integrations:** configurable webhooks for storefronts, marketplaces, POS, couriers and accounting. Stock changes emit signed `stock.updated` events. Live provider APIs remain disabled until credentials are supplied.
- **Users and roles:** built-in email/password login with scrypt password hashing and signed HttpOnly session cookies. Roles are Staff, Supervisor and Admin with permission-based UI and API access.
- **Support and profile UI:** support icon/page, profile icon/menu, role-aware menu options, user management and a change-password form.
- **Sales history and receipts:** searchable full history, expandable order details and GST/batch traceability on printable receipts.
- **Reports:** revenue, sales count, units sold, average sale, payment-method split, top products, a profit/loss trend curve and forecast-driven replenishment alerts. The curve shows tax-exclusive profit by period with ▲/▼ changes against the previous period; when no cost prices are recorded it switches to a clearly-labelled net sales trend so the graph still rises and falls. Cost price is optional per product and snapshotted onto each sale line; profit uses tax-exclusive revenue so GST is never counted as profit.
- **Operations:** idempotent migrations, a user seed script, Vitest/RTL tests, typecheck/lint scripts, CI and Docker support.

## Login credentials

Run `npm run db:migrate` and `npm run db:seed` after configuring the database. The seed script creates three accounts with the same default password:

| Role | Email | Default password |
| --- | --- | --- |
| Admin | `admin@stockpilot.local` | `StockPilot@2026!` |
| Supervisor | `supervisor@stockpilot.local` | `StockPilot@2026!` |
| Staff | `staff@stockpilot.local` | `StockPilot@2026!` |

Override these with `SEED_ADMIN_EMAIL`, `SEED_SUPERVISOR_EMAIL`, `SEED_STAFF_EMAIL` and `SEED_USER_PASSWORD` in `.env.local` before seeding. Change the password from **Profile** after first login. Set `AUTH_SECRET` to a long random value before deploying.

### Role permissions

| Area | Staff | Supervisor | Admin |
| --- | --- | --- | --- |
| View products, sales, batches, stock history, reports | ✅ | ✅ | ✅ |
| Create sales | ✅ | ✅ | ✅ |
| Add/edit products, stock movements, batches, settings | — | ✅ | ✅ |
| Manage users, integrations and security settings | — | — | ✅ |

## Project structure

| Path | Responsibility |
| --- | --- |
| `app/page.tsx` | Dashboard with products, thresholds, stock adjustments and batch receiving. |
| `app/sales/page.tsx` | POS screen with scan-to-cart, order details, GST fields and checkout. |
| `app/sales-history/page.tsx` | Searchable full sales history. |
| `app/reports/page.tsx` | Reports, analytics and replenishment forecasts. |
| `app/receipt/[id]/page.tsx` | Printable receipt route. |
| `app/login/page.tsx` | Built-in email/password sign-in. |
| `app/profile/page.tsx` | Profile, permissions and password change. |
| `app/support/page.tsx` | Support icon page with help topics. |
| `app/users/page.tsx` | Admin user and role management. |
| `app/integrations/page.tsx` | Admin webhook integration configuration. |
| `app/api/products/route.ts` | Product GET, POST, PATCH, PUT and soft-delete. |
| `app/api/inventory/route.ts` | Transactional stock changes with batch/serial support. |
| `app/api/sales/route.ts` | Sales history and transactional checkout with GST/batch logic. |
| `app/api/sales-history/route.ts` | Complete sales history with line items and traceability. |
| `app/api/alerts/route.ts` | Reorder point and demand forecast data. |
| `app/api/batches/route.ts` | Batch/serial/expiry receiving and traceability. |
| `app/api/invoices/route.ts` | GST invoice CSV/JSON export. |
| `app/api/integrations/route.ts` | Integration webhook configuration. |
| `app/api/auth/*`, `app/api/users/route.ts` | Login, logout, session, password and user APIs. |
| `lib/auth.ts`, `lib/permissions.ts` | Session signing, password hashing and role permissions. |
| `lib/forecast.ts` | Replenishment calculations; low-stock notices are shown visually in the UI. |
| `lib/compliance.ts` | GST breakup, invoice numbering and export building. |
| `lib/integrations.ts` | Signed webhook dispatch and event logging. |
| `lib/format.ts` | Currency/date helpers and sales normalisation. |
| `components/` | Reusable navigation, auth, scanner, stock, batch, compliance and receipt components. |
| `db/migrations/` | Versioned SQL migrations applied by the migration script. |
| `scripts/migrate.mjs`, `scripts/seed-users.mjs` | Migration runner and user seed script. |

## How the app works

Pages under `app/` are Client Components where interactivity is needed. They call the API routes with `fetch`; cookies are sent automatically on the same origin. Server routes call `authorize(request, permission)` before reading or mutating data.

Checkout is authoritative on the server. It locks product rows with `SELECT ... FOR UPDATE`, verifies stock, uses database prices, consumes tracked batches first-expiry-first-out, marks sold serial numbers, writes inventory movements, calculates GST and commits everything in one transaction. Cash received is only a UI helper; the server total is final.

Integrations are deliberately configuration-only. When an integration is enabled with an `http(s)` webhook URL, inventory and sale mutations POST a signed `stock.updated` JSON event and record the result in `integration_events`. No marketplace, courier or e-way bill provider API is called automatically.

## Run locally

1. Install dependencies: `npm install` (or `npm ci`).
2. Copy `.env.example` to `.env.local` and set your PostgreSQL credentials. Never commit `.env.local`.
3. Apply migrations: `npm run db:migrate`.
4. Seed login users: `npm run db:seed`.
5. Start the app: `npm run dev`, then open <http://localhost:3000>.
6. Sign in with one of the seeded accounts above.
7. Check <http://localhost:3000/api/db-test> to verify the database connection.

Migrations are versioned in `db/migrations/` and safe to rerun. Sample product data is not bundled; create products through the dashboard or API.

## Android APK

`android/` is a Capacitor WebView wrapper around the running StockPilot web app. It is not a standalone offline build: a production Next.js server and PostgreSQL must be running and reachable from the Android device at the URL in `capacitor.config.ts` (currently the HTTPS tunnel `https://perceived-address-likewise-tribes.trycloudflare.com`, backed by `npm run start -- --port 3002`). A production server is required because the development server's HMR WebSocket does not work through the tunnel. The Cloudflare Quick Tunnel URL is temporary; if the tunnel restarts, update `capacitor.config.ts` with the new URL and rebuild the APK.

To rebuild a debug APK:

1. Install a JDK 21 and Android SDK platform 36 with build-tools 36.0.0, then set `JAVA_HOME` and `ANDROID_HOME`.
2. Run `npm install && npx cap sync android`.
3. Run `cd android && ./gradlew assembleDebug` (Windows: `gradlew.bat assembleDebug`).
4. Install `android/app/build/outputs/apk/debug/app-debug.apk` on the device.

The APK allows cleartext HTTP for the LAN URL and requests the `CAMERA` permission for barcode scanning.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with Turbopack. |
| `npm run build` | Production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | ESLint (Next.js core web vitals + TypeScript rules). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run db:migrate` | Apply pending SQL migrations. |
| `npm run db:seed` | Seed admin/supervisor/staff accounts. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |

## Deployment

- **CI:** `.github/workflows/ci.yml` installs with `npm ci`, then runs lint, typecheck, tests and a production build on Node 22.
- **Docker:** `docker build -t stockpilot .`, then `docker run -p 3000:3000 --env-file .env.local stockpilot`. Apply migrations and seed users before first use with the corresponding `npm run` commands in a one-off container.
- **Hosted Node platforms:** set `DATABASE_URL` (or `DB_*`), `AUTH_SECRET` and `GST_STATE_CODE`, run `npm ci && npm run db:migrate && npm run db:seed && npm run build`, then `npm start`. See `DEPLOYMENT.md` for the always-on Vercel + Neon setup.

## Security and dependency status

- Passwords are hashed with Node `crypto.scrypt` using a random salt; sessions are HMAC-signed HttpOnly cookies.
- API routes enforce permissions independently of the UI.
- Webhook signatures use `AUTH_SECRET` via `X-StockPilot-Signature`.
- `.env.local` is ignored by Git and was never committed.
- `npm audit --audit-level=moderate` reports 0 vulnerabilities at the current lockfile.

## Scope note

Live marketplace/courier synchronization and direct e-way bill generation are intentionally not enabled: they require provider accounts and credentials. The app stores the required GST/invoice data and provides signed webhook configuration plus CSV/JSON invoice export so those providers can be connected later.
