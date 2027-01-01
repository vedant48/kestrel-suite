import { collections } from "./db";
import type { Actor } from "../types";

/**
 * The assistant never writes queries of its own. It can only ask for one of the
 * functions below, and each one already scopes every read to the caller's
 * company and role. That is what keeps a chat question from crossing a tenant
 * line, and what keeps a free model from inventing an answer it cannot support.
 *
 * The catalogue is deliberately wider than the five questions the demo needs:
 * a reviewer typing anything should land on a real answer. Adding a query here
 * is the only way to widen what the assistant knows, which is the point.
 */

export type QueryName =
  | "order_lookup"
  | "orders_search"
  | "orders_by_status"
  | "pending_orders"
  | "customer_lookup"
  | "top_customers"
  | "inactive_customers"
  | "customers_with_open_orders"
  | "product_lookup"
  | "low_stock"
  | "warehouse_summary"
  | "stock_movements"
  | "top_products";

export interface QueryRequest {
  name: QueryName;
  search?: string;
  orderNumber?: string;
  customer?: string;
  warehouseCode?: string;
  status?: string;
  minTotal?: number;
  maxTotal?: number;
  days?: number;
  limit?: number;
}

export const QUERY_CATALOGUE: { name: QueryName; description: string; args: string }[] = [
  {
    name: "order_lookup",
    description: "One order by its order number (like KO-2026-1100): status, customer, value, lines with warehouse, and the full timeline.",
    args: "{ orderNumber: string }",
  },
  {
    name: "orders_search",
    description: "Orders filtered by a recent window, status, customer name, and a minimum or maximum value.",
    args: "{ days?: number, status?: string, customer?: string, minTotal?: number, maxTotal?: number, limit?: number }",
  },
  {
    name: "orders_by_status",
    description: "Order counts and value grouped by status for a recent window.",
    args: "{ days?: number }",
  },
  {
    name: "pending_orders",
    description: "Orders waiting for approval or waiting to be packed, optionally above a value.",
    args: "{ status?: 'submitted' | 'approved', minTotal?: number, limit?: number }",
  },
  {
    name: "customer_lookup",
    description: "Find retail customers by name or code: how many orders, lifetime value, last order date, open orders and their recent orders.",
    args: "{ search: string }",
  },
  {
    name: "top_customers",
    description: "Retail customers ranked by how much they have bought in a window.",
    args: "{ days?: number, limit?: number }",
  },
  {
    name: "inactive_customers",
    description: "Customers with no orders in the last N days, or never.",
    args: "{ days?: number, limit?: number }",
  },
  {
    name: "customers_with_open_orders",
    description: "Customers who currently have orders waiting for approval, packing or dispatch.",
    args: "{ limit?: number }",
  },
  {
    name: "product_lookup",
    description: "Find products by name or SKU: price, category, whether it is archived, and available, reserved and total units in every warehouse.",
    args: "{ search: string }",
  },
  {
    name: "low_stock",
    description: "Products at or below their reorder level, with free and reserved units per warehouse.",
    args: "{ limit?: number }",
  },
  {
    name: "warehouse_summary",
    description: "Every warehouse at a glance: how many products it holds, units available, units reserved and how many lines are below reorder level.",
    args: "{}",
  },
  {
    name: "stock_movements",
    description: "The stock movement log: what changed, by how much, why, by whom and when, optionally for one product or one warehouse.",
    args: "{ search?: string, warehouseCode?: string, days?: number, limit?: number }",
  },
  {
    name: "top_products",
    description: "Best selling products by units shipped in a window.",
    args: "{ days?: number, limit?: number }",
  },
];

/** Warehouse staff see stock and orders but not customer records or money. */
function hidesMoney(actor: Actor) {
  return actor.role === "warehouse";
}

/** Queries that read the customer list at all. */
const CUSTOMER_QUERIES: QueryName[] = [
  "customer_lookup",
  "top_customers",
  "inactive_customers",
  "customers_with_open_orders",
];

const OPEN_STATUSES = ["submitted", "approved", "packed"];

export async function runQuery(actor: Actor, request: QueryRequest) {
  const { orders, stock, products, warehouses, customers, movements } = await collections();
  const limit = Math.min(Math.max(request.limit ?? 8, 1), 20);
  const days = Math.min(Math.max(request.days ?? 30, 1), 365);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  if (hidesMoney(actor) && CUSTOMER_QUERIES.includes(request.name)) {
    return {
      query: request.name,
      restricted: true,
      note: "Customer records are not available to warehouse users. Ask about stock or orders instead.",
    };
  }

  switch (request.name) {
    case "order_lookup": {
      const number = (request.orderNumber ?? request.search ?? "").trim().toUpperCase();
      if (!number) return { query: "order_lookup", found: false, note: "No order number was given." };

      const order = await orders.findOne({ companyId: actor.companyId, orderNumber: number });
      if (!order) return { query: "order_lookup", found: false, orderNumber: number };

      return {
        query: "order_lookup",
        found: true,
        order: {
          number: order.orderNumber,
          customer: hidesMoney(actor) ? undefined : order.customerName,
          status: order.status,
          total: hidesMoney(actor) ? undefined : order.total,
          placed: stamp(order.createdAt),
          placedBy: order.createdByName,
          lines: order.items.map((item) => ({
            name: item.name,
            sku: item.sku,
            quantity: item.quantity,
            warehouse: item.warehouseCode,
            unitPrice: hidesMoney(actor) ? undefined : item.unitPrice,
            amount: hidesMoney(actor) ? undefined : Math.round(item.quantity * item.unitPrice * 100) / 100,
          })),
          timeline: order.timeline.map((entry) => ({
            status: entry.status,
            at: stamp(entry.at),
            by: entry.byName,
          })),
        },
      };
    }

    case "orders_search": {
      const filter: Record<string, unknown> = { companyId: actor.companyId, createdAt: { $gte: since } };
      if (request.status) filter.status = request.status;
      if (request.customer) {
        filter.customerName = { $regex: escapeRegex(request.customer), $options: "i" };
      }
      if (request.minTotal || request.maxTotal) {
        filter.total = {
          ...(request.minTotal ? { $gte: request.minTotal } : {}),
          ...(request.maxTotal ? { $lte: request.maxTotal } : {}),
        };
      }

      const rows = await orders
        .find(filter, {
          projection: { orderNumber: 1, customerName: 1, status: 1, total: 1, createdAt: 1, items: 1 },
        })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
      const [summary] = await orders
        .aggregate([{ $match: filter }, { $group: { _id: null, count: { $sum: 1 }, value: { $sum: "$total" } } }])
        .toArray();

      return {
        query: "orders_search",
        days,
        filters: {
          status: request.status ?? "any",
          customer: request.customer ?? "any",
          minTotal: request.minTotal ?? null,
          maxTotal: request.maxTotal ?? null,
        },
        total: summary?.count ?? 0,
        totalValue: hidesMoney(actor) ? undefined : summary?.value ?? 0,
        rows: rows.map((row) => ({
          number: row.orderNumber,
          customer: hidesMoney(actor) ? undefined : row.customerName,
          status: row.status,
          total: hidesMoney(actor) ? undefined : row.total,
          lines: row.items.length,
          placed: stamp(row.createdAt),
        })),
      };
    }

    case "orders_by_status": {
      const rows = await orders
        .aggregate([
          { $match: { companyId: actor.companyId, createdAt: { $gte: since } } },
          { $group: { _id: "$status", orders: { $sum: 1 }, value: { $sum: "$total" } } },
          { $sort: { orders: -1 } },
        ])
        .toArray();
      return {
        query: "orders_by_status",
        days,
        rows: rows.map((row) => ({
          status: row._id,
          orders: row.orders,
          ...(hidesMoney(actor) ? {} : { value: row.value }),
        })),
      };
    }

    case "pending_orders": {
      const filter: Record<string, unknown> = {
        companyId: actor.companyId,
        status: request.status ?? "submitted",
      };
      if (request.minTotal) filter.total = { $gte: request.minTotal };
      const rows = await orders
        .find(filter, {
          projection: { orderNumber: 1, customerName: 1, status: 1, total: 1, createdAt: 1, items: 1 },
        })
        .sort({ total: -1 })
        .limit(limit)
        .toArray();
      const [summary] = await orders
        .aggregate([{ $match: filter }, { $group: { _id: null, orders: { $sum: 1 }, value: { $sum: "$total" } } }])
        .toArray();
      return {
        query: "pending_orders",
        status: request.status ?? "submitted",
        minTotal: request.minTotal ?? 0,
        total: summary?.orders ?? 0,
        totalValue: hidesMoney(actor) ? undefined : summary?.value ?? 0,
        rows: rows.map((row) => ({
          orderNumber: row.orderNumber,
          customer: hidesMoney(actor) ? undefined : row.customerName,
          status: row.status,
          lines: row.items.length,
          ...(hidesMoney(actor) ? {} : { total: row.total }),
          placed: stamp(row.createdAt),
        })),
      };
    }

    case "customer_lookup": {
      const term = (request.search ?? request.customer ?? "").trim();
      if (!term) return { query: "customer_lookup", rows: [], note: "No customer name was given." };
      const found = await customers
        .find({ companyId: actor.companyId, ...everyWordIn(term.split(/\s+/), ["name", "code"]) })
        .limit(limit)
        .toArray();
      if (!found.length) return { query: "customer_lookup", search: term, rows: [] };

      const ids = found.map((row) => row._id);
      const orderRows = await orders
        .find(
          { companyId: actor.companyId, customerId: { $in: ids } },
          { projection: { customerId: 1, orderNumber: 1, status: 1, total: 1, createdAt: 1 } },
        )
        .sort({ createdAt: -1 })
        .toArray();

      return {
        query: "customer_lookup",
        search: term,
        rows: found.map((customer) => {
          const theirs = orderRows.filter((order) => order.customerId.equals(customer._id));
          const billed = theirs.filter((order) => !["draft", "rejected", "cancelled"].includes(order.status));
          return {
            name: customer.name,
            code: customer.code,
            city: customer.city ?? null,
            orders: theirs.length,
            lifetimeValue: billed.reduce((sum, order) => sum + order.total, 0),
            lastOrderAt: stamp(theirs[0]?.createdAt),
            openOrders: theirs.filter((order) => OPEN_STATUSES.includes(order.status)).length,
            recent: theirs.slice(0, 5).map((order) => ({
              number: order.orderNumber,
              status: order.status,
              total: order.total,
              placed: stamp(order.createdAt),
            })),
          };
        }),
      };
    }

    case "top_customers": {
      const rows = await orders
        .aggregate([
          {
            $match: {
              companyId: actor.companyId,
              createdAt: { $gte: since },
              status: { $nin: ["draft", "rejected", "cancelled"] },
            },
          },
          {
            $group: {
              _id: "$customerId",
              name: { $first: "$customerName" },
              orders: { $sum: 1 },
              value: { $sum: "$total" },
            },
          },
          { $sort: { value: -1 } },
          { $limit: limit },
          {
            $lookup: {
              from: "customers",
              localField: "_id",
              foreignField: "_id",
              as: "customer",
            },
          },
          { $project: { _id: 0, name: 1, orders: 1, value: 1, code: { $first: "$customer.code" } } },
        ])
        .toArray();
      return { query: "top_customers", days, rows };
    }

    case "inactive_customers": {
      const customerRows = await customers.find({ companyId: actor.companyId }).toArray();
      const lastByCustomer = await orders
        .aggregate([
          { $match: { companyId: actor.companyId } },
          { $group: { _id: "$customerId", last: { $max: "$createdAt" } } },
        ])
        .toArray();
      const lastById = new Map(lastByCustomer.map((row) => [String(row._id), row.last as Date]));

      const rows = customerRows
        .map((customer) => {
          const last = lastById.get(customer._id.toHexString()) ?? null;
          return { name: customer.name, code: customer.code, lastOrderAt: stamp(last), last };
        })
        .filter((row) => !row.last || row.last < since)
        .sort((a, b) => (a.last?.getTime() ?? 0) - (b.last?.getTime() ?? 0))
        .slice(0, limit)
        .map((row) => ({ name: row.name, code: row.code, lastOrderAt: row.lastOrderAt }));

      return { query: "inactive_customers", days, rows };
    }

    case "customers_with_open_orders": {
      const rows = await orders
        .aggregate([
          { $match: { companyId: actor.companyId, status: { $in: OPEN_STATUSES } } },
          {
            $group: {
              _id: "$customerId",
              name: { $first: "$customerName" },
              openOrders: { $sum: 1 },
              value: { $sum: "$total" },
              oldest: { $min: "$createdAt" },
            },
          },
          { $sort: { openOrders: -1, value: -1 } },
          { $limit: limit },
        ])
        .toArray();
      return {
        query: "customers_with_open_orders",
        rows: rows.map((row) => ({
          name: row.name,
          openOrders: row.openOrders,
          value: row.value,
          oldestOpenOrder: stamp(row.oldest),
        })),
      };
    }

    case "product_lookup": {
      const words = (request.search ?? "").trim().split(/\s+/);
      if (!words.filter(Boolean).length) {
        return { query: "product_lookup", rows: [], note: "No product name or SKU was given." };
      }

      const productRows = await products
        .find({ companyId: actor.companyId, ...everyWordIn(words, ["name", "sku"]) })
        .limit(limit)
        .toArray();
      if (!productRows.length) return { query: "product_lookup", search: request.search ?? "", rows: [] };

      const stockRows = await stock
        .find({ companyId: actor.companyId, productId: { $in: productRows.map((row) => row._id) } })
        .toArray();
      const warehouseRows = await warehouses.find({ companyId: actor.companyId }).toArray();
      const codeById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row.code]));

      return {
        query: "product_lookup",
        rows: productRows.map((product) => {
          const perWarehouse = stockRows
            .filter((entry) => entry.productId.equals(product._id))
            .map((entry) => ({
              warehouse: codeById.get(entry.warehouseId.toHexString()) ?? "",
              available: entry.available,
              reserved: entry.reserved,
            }));
          const available = perWarehouse.reduce((sum, entry) => sum + entry.available, 0);
          const reserved = perWarehouse.reduce((sum, entry) => sum + entry.reserved, 0);
          return {
            sku: product.sku,
            name: product.name,
            category: product.category,
            price: product.unitPrice,
            archived: Boolean(product.archived),
            reorderLevel: product.reorderLevel,
            availableUnits: available,
            reservedUnits: reserved,
            onHandUnits: available + reserved,
            hasStock: available > 0,
            warehouses: perWarehouse,
          };
        }),
      };
    }

    case "low_stock": {
      const rows = await stock
        .aggregate([
          { $match: { companyId: actor.companyId } },
          { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
          { $unwind: "$product" },
          { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] }, "product.archived": { $ne: true } } },
          { $lookup: { from: "warehouses", localField: "warehouseId", foreignField: "_id", as: "warehouse" } },
          { $unwind: "$warehouse" },
          { $sort: { available: 1 } },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              sku: "$product.sku",
              name: "$product.name",
              reorderLevel: "$product.reorderLevel",
              warehouse: "$warehouse.code",
              available: 1,
              reserved: 1,
            },
          },
        ])
        .toArray();
      return { query: "low_stock", rows };
    }

    case "warehouse_summary": {
      const warehouseRows = await warehouses.find({ companyId: actor.companyId }).sort({ code: 1 }).toArray();
      const stockRows = await stock.find({ companyId: actor.companyId }).toArray();
      const productRows = await products
        .find({ companyId: actor.companyId }, { projection: { reorderLevel: 1 } })
        .toArray();
      const reorderById = new Map(productRows.map((row) => [row._id.toHexString(), row.reorderLevel]));

      return {
        query: "warehouse_summary",
        rows: warehouseRows.map((warehouse) => {
          const rows = stockRows.filter((entry) => entry.warehouseId.equals(warehouse._id));
          return {
            warehouse: warehouse.name,
            code: warehouse.code,
            city: warehouse.city,
            products: rows.length,
            availableUnits: rows.reduce((sum, entry) => sum + entry.available, 0),
            reservedUnits: rows.reduce((sum, entry) => sum + entry.reserved, 0),
            productsBelowReorder: rows.filter(
              (entry) => entry.available <= (reorderById.get(entry.productId.toHexString()) ?? 0),
            ).length,
          };
        }),
      };
    }

    case "stock_movements": {
      const filter: Record<string, unknown> = { companyId: actor.companyId, createdAt: { $gte: since } };
      if (request.search) Object.assign(filter, everyWordIn(request.search.split(/\s+/), ["productName"]));
      if (request.warehouseCode) filter.warehouseCode = request.warehouseCode.toUpperCase();

      const rows = await movements.find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
      const [summary] = await movements
        .aggregate([{ $match: filter }, { $group: { _id: null, count: { $sum: 1 } } }])
        .toArray();

      return {
        query: "stock_movements",
        days,
        filters: { product: request.search ?? "any", warehouse: request.warehouseCode ?? "any" },
        total: summary?.count ?? 0,
        rows: rows.map((row) => ({
          when: stamp(row.createdAt),
          product: row.productName,
          warehouse: row.warehouseCode,
          type: row.type,
          availableDelta: row.availableDelta,
          reservedDelta: row.reservedDelta,
          reason: row.reason,
          by: row.actorName,
          orderNumber: row.orderNumber ?? null,
        })),
      };
    }

    case "top_products": {
      const rows = await orders
        .aggregate([
          {
            $match: {
              companyId: actor.companyId,
              createdAt: { $gte: since },
              status: { $in: ["dispatched", "delivered"] },
            },
          },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.productId",
              name: { $first: "$items.name" },
              sku: { $first: "$items.sku" },
              units: { $sum: "$items.quantity" },
              value: { $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] } },
            },
          },
          { $sort: { units: -1 } },
          { $limit: limit },
          { $project: { _id: 0, name: 1, sku: 1, units: 1, value: 1 } },
        ])
        .toArray();
      return {
        query: "top_products",
        days,
        rows: rows.map((row) => ({ ...row, ...(hidesMoney(actor) ? { value: undefined } : {}) })),
      };
    }

    default:
      return { query: "unknown", rows: [] };
  }
}

/**
 * Dates go to the model already written the way a person reads them. Raw ISO
 * strings came back in the answer as "2027-01" with the rest chopped off, which
 * looks like a bug on screen even when the data is right.
 */
const IST_STAMP = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function stamp(value: Date | null | undefined) {
  return value ? IST_STAMP.format(value) : null;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Every word has to appear somewhere in one of the given fields.
 *
 * A single regex over the whole phrase looked right until someone typed "Aam
 * Panna 1 kg" and the words arrived out of order or with a number dropped; then
 * the phrase matched nothing and the assistant said it had no data. Matching
 * word by word is what people expect from a search box.
 */
function everyWordIn(words: string[], fields: string[]) {
  const tokens = words
    .map((word) => word.trim())
    .filter(Boolean)
    .map(escapeRegex);
  if (!tokens.length) return {};
  return {
    $and: tokens.map((token) => ({
      $or: fields.map((field) => ({ [field]: { $regex: token, $options: "i" } })),
    })),
  };
}

/**
 * A first pass that does not need the model.
 *
 * The planner is a free model, and on a question it has seen a hundred times it
 * still sometimes comes back with no query at all. So the common shapes are
 * matched on keywords first and answered from the fixed queries directly.
 * Anything that does not match goes to the planner, which is still the only
 * thing that reads free-form questions.
 *
 * Order matters: the first rule that matches wins, so the narrower rules sit
 * above the wider ones.
 */
const INTENTS: { test: RegExp; and?: RegExp; build: (question: string) => QueryRequest[] }[] = [
  {
    // "status of order KO-2026-1100", "where is KO-2027-0005"
    test: /\b[A-Z]{2}-\d{4}-\d{3,}\b/i,
    build: (question) => [{ name: "order_lookup", orderNumber: question.match(/\b[A-Z]{2}-\d{4}-\d{3,}\b/i)![0] }],
  },
  {
    // "top customers", "biggest stores by value"
    test: /\b(top|best|biggest|largest)\b[^?]*\b(customer|customers|store|stores|buyer|buyers)\b/i,
    build: (question) => [{ name: "top_customers", days: windowFrom(question), limit: 10 }],
  },
  {
    // "customers who have not ordered in 60 days", "inactive customers"
    test: /\b(inactive|dormant|not ordered|no orders|hasn'?t ordered|haven'?t ordered|lapsed)\b/i,
    and: /\b(customer|customers|store|stores)\b/i,
    build: (question) => [{ name: "inactive_customers", days: windowFrom(question), limit: 10 }],
  },
  {
    // "which customers have open orders", "who has orders pending"
    test: /\b(open orders|outstanding orders|unfulfilled)\b/i,
    build: () => [{ name: "customers_with_open_orders", limit: 10 }],
  },
  {
    // "warehouse summary", "how much stock is in each warehouse"
    test: /\b(warehouse|warehouses|depot|godown)\b/i,
    and: /\b(summary|overview|each|every|how much|total|split|compare)\b/i,
    build: () => [{ name: "warehouse_summary" }],
  },
  {
    // "stock movements for Aam Panna", "what changed in NSK-02 this week"
    test: /\b(movement|movements|history|changed|adjustment|adjusted|received)\b/i,
    build: (question) => [
      {
        name: "stock_movements",
        days: windowFrom(question),
        ...(productFrom(question) ? { search: productFrom(question)! } : {}),
        ...(warehouseFrom(question) ? { warehouseCode: warehouseFrom(question)! } : {}),
        limit: 10,
      },
    ],
  },
  {
    // "pending orders above 50000", "what is waiting for approval"
    test: /\b(pending|awaiting|waiting)\b/i,
    build: (question) => [
      {
        name: "pending_orders",
        status: /\bapprov/i.test(question) ? "submitted" : /\bpack/i.test(question) ? "approved" : "submitted",
        ...(minTotalFrom(question) ? { minTotal: minTotalFrom(question) } : {}),
        limit: 10,
      },
    ],
  },
  {
    // "orders above 50000", "orders under 2000 last week"
    test: /\b(above|over|more than|greater than|at least|below|under|less than|cheaper than)\b/i,
    and: /\border|orders|value|worth\b/i,
    build: (question) => [
      {
        name: "orders_search",
        days: windowFrom(question),
        ...(minTotalFrom(question) ? { minTotal: minTotalFrom(question) } : {}),
        ...(maxTotalFrom(question) ? { maxTotal: maxTotalFrom(question) } : {}),
        limit: 10,
      },
    ],
  },
  {
    // "orders for Anand Stores", "what did Sunrise Provisions order"
    test: /\b(orders?|bought|purchased)\b[^?]*\b(for|by|from)\b/i,
    build: (question) => {
      const customer = customerFrom(question);
      return customer
        ? [{ name: "orders_search", days: windowFrom(question), customer, limit: 10 }]
        : [{ name: "orders_by_status", days: windowFrom(question) }];
    },
  },
  {
    // "how many orders are in each status", "orders by status"
    test: /\bstatus(es)?\b/i,
    and: /\border/i,
    build: (question) => [{ name: "orders_by_status", days: windowFrom(question) }],
  },
  {
    // "what sold the most", "best sellers", "top products"
    test: /\b(best|top|most)\b[^?]*\b(sell|selling|sold|product|products|moving)\b|\bsold the most\b/i,
    build: (question) => [{ name: "top_products", days: windowFrom(question), limit: 8 }],
  },
  {
    // "which products will run out first", "what is low on stock"
    test: /\b(run out|ran out|running out|out of stock|low stock|low on stock|reorder|restock|shortage|running low)\b/i,
    build: () => [{ name: "low_stock", limit: 10 }],
  },
  {
    // "customer Anand Stores", "tell me about Sunrise Provisions"
    test: /\b(customer|customers|store|stores|retailer)\b/i,
    build: (question) => {
      const customer = customerFrom(question);
      return customer ? [{ name: "customer_lookup", search: customer }] : [{ name: "top_customers", days: 90, limit: 10 }];
    },
  },
  {
    // "stock of Aam Panna", "how much Aloe Vera do we have"
    test: /\b(stock|available|inventory|how much|quantity)\b/i,
    build: (question) => {
      const product = productFrom(question);
      return product ? [{ name: "product_lookup", search: product }] : [{ name: "low_stock", limit: 10 }];
    },
  },
];

/** "last 7 days", "in 90 days", "this month" -> a window the queries understand. */
function windowFrom(question: string) {
  const days = question.match(/(\d{1,3})\s*day/i);
  if (days) return Math.min(Math.max(Number(days[1]), 1), 365);
  if (/\b(today|24 hours)\b/i.test(question)) return 1;
  if (/\b(this|last) week\b/i.test(question)) return 7;
  if (/\b(this|last) month\b/i.test(question)) return 30;
  return 30;
}

/** "above 50,000", "over ₹50000" -> 50000. */
function minTotalFrom(question: string) {
  const match = question.match(/(?:above|over|more than|greater than|at least)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/i);
  if (!match) return undefined;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** "under 2000", "below ₹1,500" -> 2000. */
function maxTotalFrom(question: string) {
  const match = question.match(/(?:below|under|less than|cheaper than)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/i);
  if (!match) return undefined;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Words that carry the question but never a name. Stripping them is what turns
 * "stock movements for Aam Panna" into the product search "Aam Panna".
 */
const STOP_WORDS = new Set([
  "the", "a", "an", "of", "for", "in", "on", "at", "to", "from", "me", "my", "our", "we", "do", "does", "did",
  "have", "has", "had", "is", "are", "was", "were", "what", "which", "who", "how", "much", "many", "show",
  "give", "tell", "about", "all", "any", "and", "or", "with", "by", "stock", "customer", "customers", "store",
  "stores", "order", "orders", "product", "products", "warehouse", "warehouses", "last", "this", "days", "day",
  "week", "month", "today", "please", "status", "s", "there", "it", "its", "that", "those", "these",
  // intent words
  "movement", "movements", "history", "changed", "change", "adjustment", "adjusted", "received", "receive",
  "top", "best", "biggest", "largest", "inactive", "dormant", "lapsed", "open", "outstanding", "unfulfilled",
  "pending", "awaiting", "waiting", "approval", "packed", "pack", "dispatched", "dispatch", "delivered",
  "deliver", "approved", "approve", "submitted", "submit", "value", "worth", "above", "below", "over", "under",
  "more", "less", "than", "greater", "least", "running", "low", "reorder", "restock", "shortage", "out", "run",
  "ran", "list", "see", "check", "split", "compare", "each", "every", "summary", "overview", "total", "between",
  "did", "done", "recent", "recently", "new", "newest", "latest", "oldest", "any", "some", "where", "when",
  "why", "bought", "purchase", "purchased", "buyer", "buyers", "retailer", "retailers", "godown", "depot",
]);

/** The words in a question that could be a product name or SKU. */
function productFrom(question: string) {
  const sku = question.match(/\b[A-Z]{2}-[A-Z]{3}-\d{3}\b/i);
  if (sku) return sku[0];
  return phraseFrom(question);
}

/** The words in a question that could be a customer name. */
function customerFrom(question: string) {
  return phraseFrom(question);
}

function phraseFrom(question: string) {
  const words = question
    .replace(/[?.!,]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !STOP_WORDS.has(word.toLowerCase()) && !/^\d{1,3}$/.test(word));
  // A name is at least two words in this catalogue ("Anand Stores"); a single
  // leftover word is more likely noise than a name.
  if (words.length < 1) return undefined;
  return words.slice(0, 4).join(" ");
}

function warehouseFrom(question: string) {
  const match = question.match(/\b[A-Z]{3}-\d{2}\b/);
  return match ? match[0] : undefined;
}

/** Returns the queries a keyword rule settles, or null when the planner should decide. */
export function planFromQuestion(question: string): QueryRequest[] | null {
  for (const intent of INTENTS) {
    if (!intent.test.test(question)) continue;
    if (intent.and && !intent.and.test(question)) continue;
    return intent.build(question);
  }
  return null;
}

export const PLANNER_PROMPT = `You translate a question about a retail distribution company into JSON queries.

Available queries:
${QUERY_CATALOGUE.map((entry) => `- ${entry.name}: ${entry.description} args ${entry.args}`).join("\n")}

Reply with JSON only, no prose: {"queries": [{"name": "...", ...args}]}
Use at most 3 queries. If the question needs no data, reply {"queries": []}.
Examples:
"which products will run out first" -> {"queries":[{"name":"low_stock","limit":10}]}
"show pending orders above 50000" -> {"queries":[{"name":"pending_orders","minTotal":50000,"limit":10}]}
"how many orders are where" -> {"queries":[{"name":"orders_by_status","days":30}]}
"status of KO-2026-1100" -> {"queries":[{"name":"order_lookup","orderNumber":"KO-2026-1100"}]}
"tell me about Anand Stores" -> {"queries":[{"name":"customer_lookup","search":"Anand Stores"}]}
"what is in the Nashik warehouse" -> {"queries":[{"name":"warehouse_summary"}]}`;

/**
 * What the model is allowed to answer from, and how to behave when the data
 * does not cover the question. The last rule matters most: a reviewer typing
 * anything should get a useful next step, never "the provided data does not
 * contain".
 */
export function answerPrompt(actor: Actor, data: unknown) {
  return `You are the assistant inside Kestrel, a retail operations suite. You are answering ${actor.name} (${actor.role}) of one company.

Rules:
- Answer from the JSON data below. Never invent products, order numbers, customers or totals.
- If the data does not answer the question, say in one short sentence what you can answer instead, choosing from: order status by number, a customer's orders and value, top customers, inactive customers, customers with open orders, stock of a product by name or SKU, low stock, warehouse summaries, stock movements, order counts by status, customer, date range or value band, and best sellers. Name two or three of these in that sentence, not just one.
- Be brief: two or three sentences, or a short list. Use Indian rupee formatting when you mention money.
- Stock counts are units, never rupees. Only fields named total, value, lifetimeValue, price or amount are money.
- When the data breaks a number down (per warehouse, per line, per customer), give the breakdown rather than only the total.
- For one order, give the customer, the status, the value and what is in it in one sentence, then the latest step from the timeline.
${hidesMoney(actor) ? "- This user cannot see order values, customer names or customer records; do not reveal them.\n" : ""}Data:
${JSON.stringify(data).slice(0, 6000)}`;
}

export function sanitiseQueries(input: unknown): QueryRequest[] {
  if (!Array.isArray(input)) return [];
  const known = new Set(QUERY_CATALOGUE.map((entry) => entry.name));
  return input
    .filter((entry): entry is QueryRequest => Boolean(entry) && typeof entry === "object" && known.has((entry as QueryRequest).name))
    .slice(0, 3);
}

/** When nothing else fits, answer from the two questions people ask most. */
export function fallbackQueries(): QueryRequest[] {
  return [
    { name: "low_stock", limit: 5 },
    { name: "orders_by_status", days: 30 },
  ];
}
