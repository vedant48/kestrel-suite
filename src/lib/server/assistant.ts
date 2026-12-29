import { collections } from "./db";
import type { Actor } from "../types";

/**
 * The assistant never writes queries of its own. It can only ask for one of the
 * functions below, and each one already scopes every read to the caller's
 * company and role. That is what keeps a chat question from crossing a tenant
 * line, and what keeps a free model from inventing an answer it cannot support.
 */

export type QueryName = "low_stock" | "orders_by_status" | "pending_orders" | "product_lookup" | "top_products";

export interface QueryRequest {
  name: QueryName;
  search?: string;
  status?: string;
  minTotal?: number;
  days?: number;
  limit?: number;
}

export const QUERY_CATALOGUE: { name: QueryName; description: string; args: string }[] = [
  { name: "low_stock", description: "Products at or below their reorder level, with free and reserved units per warehouse.", args: "{ limit?: number }" },
  { name: "orders_by_status", description: "Order counts and value grouped by status for a recent window.", args: "{ days?: number }" },
  { name: "pending_orders", description: "Orders waiting for approval, optionally above a value.", args: "{ status?: 'submitted' | 'approved', minTotal?: number, limit?: number }" },
  { name: "product_lookup", description: "Find products by name or SKU and show stock in every warehouse.", args: "{ search: string }" },
  { name: "top_products", description: "Best selling products by units shipped in a window.", args: "{ days?: number, limit?: number }" },
];

/** Warehouse staff see stock and orders but not customer money. */
function hidesMoney(actor: Actor) {
  return actor.role === "warehouse";
}

export async function runQuery(actor: Actor, request: QueryRequest) {
  const { orders, stock, products, warehouses } = await collections();
  const limit = Math.min(Math.max(request.limit ?? 8, 1), 20);
  const days = Math.min(Math.max(request.days ?? 30, 1), 365);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  switch (request.name) {
    case "low_stock": {
      const rows = await stock
        .aggregate([
          { $match: { companyId: actor.companyId } },
          { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
          { $unwind: "$product" },
          { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] } } },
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
        totalValue: hidesMoney(actor) ? undefined : (summary?.value ?? 0),
        rows: rows.map((row) => ({
          orderNumber: row.orderNumber,
          customer: hidesMoney(actor) ? undefined : row.customerName,
          status: row.status,
          lines: row.items.length,
          ...(hidesMoney(actor) ? {} : { total: row.total }),
          placed: row.createdAt,
        })),
      };
    }

    case "product_lookup": {
      const search = (request.search ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rows = await products
        .find({
          companyId: actor.companyId,
          $or: [{ name: { $regex: search, $options: "i" } }, { sku: { $regex: search, $options: "i" } }],
        })
        .limit(limit)
        .toArray();
      const stockRows = await stock
        .find({ companyId: actor.companyId, productId: { $in: rows.map((row) => row._id) } })
        .toArray();
      const warehouseRows = await warehouses.find({ companyId: actor.companyId }).toArray();
      const codeById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row.code]));
      return {
        query: "product_lookup",
        rows: rows.map((row) => ({
          sku: row.sku,
          name: row.name,
          reorderLevel: row.reorderLevel,
          stock: stockRows
            .filter((entry) => entry.productId.equals(row._id))
            .map((entry) => ({
              warehouse: codeById.get(entry.warehouseId.toHexString()) ?? "",
              available: entry.available,
              reserved: entry.reserved,
            })),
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
 * A first pass that does not need the model.
 *
 * The planner below is a free model, and on a question it has seen a hundred
 * times ("how many orders are in each status?") it still sometimes comes back
 * with no query at all, which left the assistant answering "the data does not
 * include that" to a question the database answers in one group-by. So the
 * common questions are matched on keywords first and answered from the fixed
 * queries directly. Anything that does not match goes to the planner exactly
 * as before, and the planner is still the only thing that reads free-form
 * questions.
 *
 * Order matters: the first rule that matches wins, so the narrower rules sit
 * above the wider ones.
 */
const INTENTS: { test: RegExp; and?: RegExp; build: (question: string) => QueryRequest[] }[] = [
  {
    // "how many orders are in each status", "orders by status", "status breakdown"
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
    // "which products will run out first", "what is low on stock", "below reorder level"
    test: /\b(run out|ran out|running out|out of stock|low stock|low on stock|reorder|restock|shortage|running low)\b/i,
    build: () => [{ name: "low_stock", limit: 10 }],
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

/** Returns the queries a keyword rule settles, or null when the planner should decide. */
export function planFromQuestion(question: string): QueryRequest[] | null {
  // A question about one specific order ("status of KO-2026-1100") is not the
  // status breakdown, and there is no per-order query in the catalogue, so let
  // the planner see it and answer honestly rather than showing it counts.
  if (/\bKO-\d{4}-\d+/i.test(question)) return null;
  for (const intent of INTENTS) {
    if (!intent.test.test(question)) continue;
    if (intent.and && !intent.and.test(question)) continue;
    return intent.build(question);
  }
  return null;
}

/** The model is allowed to name a query, never to invent one. */
export function sanitiseQueries(input: unknown): QueryRequest[] {
  if (!Array.isArray(input)) return [];
  const known = new Set(QUERY_CATALOGUE.map((entry) => entry.name));
  return input
    .filter((entry): entry is QueryRequest => Boolean(entry) && typeof entry === "object" && known.has((entry as QueryRequest).name))
    .slice(0, 3);
}

/**
 * Last resort when neither the keywords nor the planner produced a query:
 * give the answer prompt something real to work with instead of nothing.
 */
export function fallbackQueries(): QueryRequest[] {
  return [
    { name: "low_stock", limit: 5 },
    { name: "orders_by_status", days: 30 },
  ];
}

export const PLANNER_PROMPT = `You translate a question about a retail distribution company into JSON queries.

Available queries:
${QUERY_CATALOGUE.map((entry) => `- ${entry.name}: ${entry.description} args ${entry.args}`).join("\n")}

Reply with JSON only, no prose: {"queries": [{"name": "...", ...args}]}
Use at most 3 queries. If the question needs no data, reply {"queries": []}.
Examples:
"which products will run out first" -> {"queries":[{"name":"low_stock","limit":10}]}
"show pending orders above 50000" -> {"queries":[{"name":"pending_orders","minTotal":50000,"limit":10}]}
"how many orders are where" -> {"queries":[{"name":"orders_by_status","days":30}]}`;

export function answerPrompt(actor: Actor, data: unknown) {
  return `You are the assistant inside Kestrel, a retail operations suite. You are answering ${actor.name} (${actor.role}) of one company.

Rules:
- Answer only from the JSON data below. If it does not contain the answer, say what is missing in one sentence.
- Be brief: two or three sentences, or a short list. Use Indian rupee formatting when you mention money.
- Never invent products, order numbers or totals.
${hidesMoney(actor) ? "- This user cannot see order values or customer names; do not reveal them.\n" : ""}
Data:
${JSON.stringify(data).slice(0, 6000)}`;
}
