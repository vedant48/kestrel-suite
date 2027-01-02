# Kestrel

A small retail operations suite for distributors that supply products to retail stores. One login, two connected apps (Kestrel Stock and Kestrel Orders), an assistant that answers questions from the live database, and a public brand page for a D2C label (Aurea).

Built for the Epigroww Senior Full Stack Developer assignment.

- Live app: https://kestrel-suite.vercel.app
- Brand page: https://kestrel-suite.vercel.app/brand
- Demo logins: see [Demo accounts](#demo-accounts)
- Architecture: [docs/architecture.svg](docs/architecture.svg), one picture of how a request reaches the database

## Screenshots

Every screenshot below is the deployed app on Vercel, signed in as the Aarambh admin, with the seeded data.

| | |
| --- | --- |
| ![Sign in](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| Sign in, with the demo logins for both companies | Suite home: live numbers for the signed-in company |
| ![Inventory](docs/screenshots/inventory.png) | ![Product detail](docs/screenshots/product-detail.png) |
| Kestrel Stock: every product, both warehouses, available and reserved side by side | A product, its stock by warehouse, and the movements that changed it |
| ![Orders](docs/screenshots/orders.png) | ![Order detail](docs/screenshots/order-detail.png) |
| Kestrel Orders: status tabs, sortable columns, server-side paging | One order: lines with the price they were placed at, and the full timeline |
| ![New order](docs/screenshots/new-order.png) | ![Customers](docs/screenshots/customers.png) |
| Creating an order as sales | Retail customers and what they have bought |
| ![Assistant](docs/screenshots/assistant.png) | ![Settings](docs/screenshots/settings.png) |
| The assistant answering a stock question from the live database | Assistant key: a company brings its own OpenRouter key, encrypted and never shown back |

## What it does

**Suite home.** One login for the whole suite, an app switcher between Stock and Orders, and a dashboard with live numbers: order value for the last 30 days, orders waiting for approval, approved orders waiting to be packed, products below their reorder level, order counts by status, top products, and the newest stock movements.

**Kestrel Stock.** Products with SKU, price and reorder level, stocked across two warehouses. Every warehouse shows available and reserved units separately. Every change writes a stock movement with who did it, when, why, how many units, and the balance after, and Stock history puts all of them in one paged list, newest first. Admins add and edit products from here. Search, category filter and pagination all run on the server.

**Kestrel Orders.** Retail store customers, and orders with several products. Admins add and edit customers; a customer's page lists what they have ordered and what it came to. Sales creates and submits, and can still change a draft; admin approves or rejects; warehouse packs and dispatches; anyone with the right role marks delivery. Each order carries a timeline: draft, submitted, approved, packed, dispatched, delivered, with rejected and cancelled sitting outside the happy path.

**The rules that connect both apps** (section D of the brief, and the part to read first in the code):

| Event | Stock effect |
| --- | --- |
| Approving an order | Reserves its units: `available` goes down, `reserved` goes up |
| Dispatching a packed order | Deducts the reservation: `reserved` goes down |
| Rejecting a submitted order | Nothing, because a submitted order never reserved anything |
| Cancelling an approved or packed order | Releases the reservation: `reserved` down, `available` up |

Stock can never go below zero, two approvals racing for the last units cannot both succeed, a repeated click or retried request cannot reserve or deduct twice, and a failure halfway through an approval leaves nothing behind.

**Assistant.** A chat inside the suite. It answers from the real database, streams its reply, logs tokens per request, and follows the same company and role limits as the person asking. It cannot invent data because it does not write queries: it picks from a fixed catalogue of thirteen server-side queries (`src/lib/server/assistant.ts`) covering one order by number, order searches by status, customer, date window or value band, customer lookups with lifetime value and open orders, top and inactive customers, customers with open orders, product lookups with price and stock per warehouse, low stock, a warehouse summary, the stock movement log, and best sellers. Each one already scopes every read to the caller's company and role, and warehouse users get no customer records or money. When nothing in the catalogue fits, it says what it can answer instead of claiming the data is missing. The questions people actually ask ("how many orders are in each status", "which products will run out first", "pending orders above 50,000") are matched on keywords before any model call, so they cost nothing and cannot come back empty; everything else goes to the planner model, which may only name queries from that catalogue, up to three per question.

**Aurea.** A public brand page for an invented candle label, in the same project, with GSAP scroll work (a pinned "ritual" section, reveal and parallax on the hero) that is skipped entirely when the visitor prefers reduced motion.

**Assistant key (admin).** Settings lets an admin paste the company's own OpenRouter key and pick the model it should use. The key is encrypted with AES-256-GCM under a key derived from `AUTH_SECRET` before it is stored, and the screen only ever shows the last four characters and the date it was saved; there is no path that returns it to a browser. Saving tests the exact key-and-model pair with one cheap call and refuses to store something that does not work, and the same test can be run again later from the screen. The assistant tries the company's model with the company's key, then the company's key with the fallback chain, then the app's key and chain, so a broken company key degrades instead of breaking. Every assistant usage row records which key paid and which model answered.

## Warehouse app (Android)

The packing floor does not sit at a desk, so the suite also ships a small Expo app in `mobile/`. It is warehouse-only: no assistant, no customers, no settings.

- Download the APK: [Releases](https://github.com/vedant48/kestrel-suite/releases/latest) (`kestrel-warehouse-1.0.0.apk`)
- Sign in with a warehouse account: `warehouse@aarambh.test` / `Kestrel@2027`

It has three screens: the packing queue (approved orders, then packed ones), an order with its lines and timeline, and Pack and Dispatch buttons. Plus a product lookup showing available and reserved per warehouse.

| | | |
| --- | --- | --- |
| ![Packing queue](docs/mobile/queue.png) | ![Order](docs/mobile/order.png) | ![Products](docs/mobile/products.png) |
| The queue, oldest first | An order: lines, timeline, the next move | Available and reserved, per warehouse |

The phone talks to the same server as the web app. `POST /api/mobile/auth` checks the password and refuses anyone who is not a warehouse user. Every other mobile route reads the role and company from that user's document rather than from the request, so a token cannot be edited to reach another company or to outlive a role change. Pack and dispatch call the same `packOrder` and `dispatchOrder` functions the web app uses, which means the status rule, the stock transaction and the error text are literally the same code on both.

To build one: `git tag mobile-v1.0.0 && git push origin mobile-v1.0.0`. The workflow in `.github/workflows/android-release.yml` prebuilds the Android project, runs `assembleRelease`, names the file after the version in `mobile/app.json`, and attaches it to the GitHub Release. It is signed with the debug keystore that ships with the React Native template, which is enough to sideload; a Play Store build would need its own key.

## Stack

- Next.js 16 (App Router, server components for reads, route handlers for writes), TypeScript
- MongoDB (official driver, no ODM) with multi-document transactions
- Auth.js v5 (NextAuth) with a credentials provider and JWT sessions
- Tailwind CSS 4 with a small design-token theme, hand-rolled shadcn-style primitives, TanStack Table for the data tables, lucide icons
- GSAP + ScrollTrigger for the brand page
- OpenRouter for the assistant (free model, configurable)
- Vitest + `mongodb-memory-server` for tests, plus an end-to-end smoke script (`scripts/smoke.mjs`)
- Deployed on Vercel, database on MongoDB Atlas free tier

## Architecture

![Architecture: browser to route handlers to the stock rules to MongoDB](docs/architecture.svg)

*The same shape as text, for a terminal or a diff:*

```
Browser
  |
  +- /login -------------> Auth.js credentials provider ---> users collection (bcrypt)
  |
  +- /dashboard, /inventory, /orders, /customers, /assistant
  |      server components --> src/lib/server/queries.ts --> MongoDB (company-scoped reads)
  |
  +- /api/* (route handlers) --> requireActor() --> can(role, capability)?
  |                                  |
  |                                  +- orders: createOrder / approve / pack / dispatch / deliver / cancel
  |                                  |      -> src/lib/server/orders.ts (state machine, transactions)
  |                                  |            -> src/lib/server/stock.ts (atomic stock primitives)
  |                                  |
  |                                  +- stock: adjustStock (inbound / correction)
  |
  +- /api/assistant --> planner (OpenRouter) --> fixed queries (company + role scoped) --> streamed answer
  |
  +- /brand --> public landing page (GSAP)
```

The session is the only place a company or a role comes from. No route handler trusts a company id or a role from the request body.

## Database design

All collections are keyed by `companyId` so every query can be scoped:

| Collection | What it holds | Indexes that matter |
| --- | --- | --- |
| `companies` | one row per tenant | - |
| `users` | name, email, bcrypt hash, role, `companyId` | unique `email`, (`companyId`, `role`) |
| `warehouses` | name, code, city | unique (`companyId`, `code`) |
| `products` | SKU, name, category, price, reorder level | unique (`companyId`, `sku`), (`companyId`, `name`), (`companyId`, `category`) |
| `stock` | `available` and `reserved` per product per warehouse | unique (`companyId`, `productId`, `warehouseId`), (`companyId`, `available`) |
| `stockMovements` | one row per change: type, deltas, balances after, reason, actor, order | (`companyId`, `createdAt`), (`companyId`, `productId`, `createdAt`), (`companyId`, `orderId`) |
| `customers` | retail stores | (`companyId`, `name`) |
| `orders` | items with the price captured at creation, status, timeline, totals | unique (`companyId`, `orderNumber`), (`companyId`, `status`, `createdAt`), (`companyId`, `createdAt`), (`companyId`, `customerId`) |
| `assistantUsage` | model, tokens, latency, status per request | (`companyId`, `createdAt`) |

Two numbers per stock row instead of one is the decision the whole assignment rests on. `available` is what can still be promised; `reserved` is already promised to an approved order but still on the shelf. Dispatch moves units out of `reserved`, cancellation moves them back to `available`, and nothing ever has to recompute a balance from history.

## How the stock rules are enforced

Everything lives in `src/lib/server/stock.ts` and `src/lib/server/orders.ts`.

1. **One conditional update per change.** Reserving is a single `findOneAndUpdate` with the filter `available >= quantity` and the update `$inc: { available: -quantity, reserved: +quantity }`. MongoDB applies the filter and the increment as one atomic operation on one document, so two approvals racing for the last five units cannot both match: the loser's filter no longer matches and it gets a clear message instead of a negative shelf.
2. **The status change is claimed the same way.** Moving an order from `submitted` to `approved` is a `findOneAndUpdate` filtered on the current status. A double click, a retried request, or a second person clicking at the same moment matches no document the second time, and the API answers "already approved" instead of reserving again.
3. **The claim and the stock change share one transaction.** `approve`, `dispatch` and `cancel` run their stock steps inside `session.withTransaction`. If one line of a three-line order is short, the other two reservations are rolled back with it, the order stays `submitted`, and no movement rows are written.
4. **Every change is written down.** Each primitive also inserts a `stockMovements` row with the deltas, the balances after, the reason, the actor and the order, inside the same transaction.

## Create, edit and delete

Everything below is admin-only except editing an order, which follows the same rule as creating one, and every check runs on the server with the company taken from the session.

- **Products.** Admin creates a product from Inventory → New product, with name, SKU, category, price, reorder level and an optional opening quantity per warehouse. Creating one writes a stock row for every warehouse in the company and a stock movement for each non-zero opening, so the history is right from the first day. SKUs are unique per company and a collision is refused by name. Editing lives on the product page. Deleting only happens when the product has no stock movements at all; the moment it has history it is **archived** instead, which hides it from the catalogue and the order form while keeping old orders and movements pointing at something real. Archived products are still reachable through Inventory → Show archived, and the response says which of the two happened. A product page with an archived product offers Restore, which puts it back in the catalogue without touching its stock or its history.
- **Customers.** Admin creates and edits from Customers → New customer. Only a name is required; city, phone and email are optional. A customer with orders cannot be deleted, and the refusal names how many orders they have, because those orders are the record of what was sold to whom.
- **Orders.** Sales and admin create orders, and a draft can still be edited: customer, lines and note, with the value recomputed from the catalogue. Once an order is submitted it is no longer editable; from there it moves forward or is cancelled. There is no delete: cancel is the path, and cancelling an approved or packed order hands its reserved units back.
- **Stock movements are immutable.** No endpoint edits or deletes one, and nothing in the UI offers to. They are the audit trail: every stock number in the app can be explained by the movements that produced it, and a log you can rewrite explains nothing.

## Setup

```bash
npm install
cp .env.example .env        # fill in the values below
npm run seed                # two companies, 300 products, 2,200 orders
npm run dev
```

`.env`:

```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=kestrel
AUTH_SECRET=<32+ random characters>
OPENROUTER_API_KEY=<key from openrouter.ai>
OPENROUTER_MODEL=nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free
```

The database needs to be a replica set for transactions. Atlas is one by default; a local `mongod` needs `--replSet`. The tests do not need any of this: they start their own in-memory replica set.

## Demo accounts

Every account uses the password `Kestrel@2027`.

| Company | Role | Email |
| --- | --- | --- |
| Aarambh Distributors | Admin | admin@aarambh.test |
| Aarambh Distributors | Sales | sales@aarambh.test |
| Aarambh Distributors | Warehouse | warehouse@aarambh.test |
| Nila Supply Co | Admin | admin@nila.test |
| Nila Supply Co | Sales | sales@nila.test |
| Nila Supply Co | Warehouse | warehouse@nila.test |

The two companies are separate tenants: signing in as Nila never shows Aarambh's products, orders or customers.

## Checks

```bash
npm run test        # the stock rules against a real in-memory MongoDB replica set
npm run typecheck   # TypeScript, no emit
npm run lint        # ESLint
npm run build       # production build
npm run smoke       # boots the built app, signs in as each role and walks an order end to end
```

`tests/stock.test.ts` covers: approval reserves, dispatch deducts, rejection touches nothing, cancellation releases (from approved and from packed), a short line rolls the whole approval back, two simultaneous approvals for the last units leave exactly one winner, repeated approve and repeated dispatch are no-ops, another company's admin cannot read or approve the order, and a stock adjustment cannot take a shelf below zero.

`tests/assistant-queries.test.ts` runs every assistant query against a seeded two-company database: one order by number with its lines and timeline, order searches by status, customer and value band, customer lookup by name and code, top and inactive customers, customers with open orders, product lookup with per-warehouse stock and archived state, the warehouse summary, the movement log by product and by warehouse, low stock skipping archived products, the warehouse role being refused customer records, and a sweep proving no query returns another company's rows.

`tests/catalog.test.ts` covers the catalogue rules: a duplicate SKU is refused by name, a new product gets a stock row in every warehouse and a movement for its opening stock, a product with movements is archived instead of deleted while one without is deleted outright, an archived product can be restored and comes back into the catalogue, a customer with orders cannot be deleted, a submitted order refuses editing, a draft's value is recomputed when a line changes, and a sales user is refused on both the product and customer endpoints.

`npm run smoke` is the same rules through the real HTTP surface: it seeds a database, starts the built server, signs in as admin, sales and warehouse, takes an order from draft to delivered while checking the stock numbers after each step, and confirms the other company gets a 404.

## Decisions worth knowing

- **No ODM.** The driver keeps the conditional updates visible. An ODM would hide exactly the operations the assignment is about.
- **The assistant cannot write queries.** It picks from thirteen fixed queries and the answer is built from their results. A free model cannot leak another tenant's data through a clever prompt, and cannot invent a number.
- **Prices are copied onto the order** when it is created, so a later catalogue change never rewrites an order that has already gone out.
- **`reserved` is a column, not a calculation.** It makes dispatch and cancellation single-document updates instead of scans over order history.
- **Permissions live in one map** (`src/lib/permissions.ts`) and every route handler asks it. The UI hides buttons with the same map, but hiding is never the guard.
- **Free tiers everywhere.** Atlas M0, Vercel hobby, OpenRouter free model. No paid service is required to run this.
- **One round trip per page.** The dashboard reads its numbers from two `$facet` pipelines run in parallel with the movement list and the product count; the list pages get their rows and their total from a single `$facet`. The first version awaited ten queries in a row on the dashboard, which is ten round trips, and that is where the second of waiting went.
- **The app runs next to the database.** `vercel.json` pins the functions to `bom1` because the Atlas cluster is in Mumbai. The default region put every query on a 250ms round trip to another continent.
- **Short caches, not stale data.** Dashboard aggregates are held for 30 seconds per company and list pages for 15, in process memory. A stock adjustment still shows up before anyone can click twice, and clicking back to a page you just left does not recompute it.

## Known gaps

- The assistant answers the common questions from keywords and the rest through a planner model. On a free model the planner is mostly right but not always: an unfamiliar question can still come back with no query, and then the assistant falls back to two default queries (low stock and order counts) and says plainly what it does not know. A paid model would be more reliable; the alternative is a wider set of keyword rules, which stops scaling once questions get specific.
- `stock.adjust` lets an admin or warehouse user add or remove units with a free-text reason. There is no approval step for corrections, which a real system would want.
- An order can only be edited while it is a draft. After submission it moves forward or is cancelled; there is no way back to draft, and no delete, because cancelling already releases the stock.
- No pagination on the customer list (48 rows in the seed), and the assistant caps its result sets at 20 rows.
- Atlas network access is open (`0.0.0.0/0`) because Vercel's serverless IPs are not fixed. A production deployment would use Atlas private endpoints.
- The brand page is a landing page only: no cart, no checkout, no CMS.
- The phone app needs a connection: there is no offline queue, so a dropped signal stops packing until it comes back. It also does only the two moves the floor needs, pack and dispatch; approving and cancelling stay on the web app.
- The company-key screen has been tested end to end on the failure path (a bad key is rejected with the provider's message and nothing is stored) and on the permission path (a non-admin gets 403 on read and write). The success path has only been exercised against the app's own key, because a second real OpenRouter key was not available to test with.

## Project layout

```
src/
  app/
    (suite)/            authenticated app: dashboard, inventory (and stock history), orders, customers, assistant
    api/                route handlers (auth, products, stock, orders, customers, assistant)
    brand/              public Aurea landing page
    login/              sign-in screen and server action
  components/           shell, data table, ui primitives, brand motion
  lib/
    server/             db, session, permissions checks, stock, orders, queries, assistant
    types.ts            domain types shared by server and client
docs/screenshots/       screenshots used above
docs/mobile/            screenshots of the phone app
mobile/                 Expo app for the warehouse, built into an APK by GitHub Actions
scripts/
  seed.ts               two companies, catalogue, warehouses, order history
  smoke.mjs             end-to-end pass over the built app
tests/
  stock.test.ts         the section D rules
```
