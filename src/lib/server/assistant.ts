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
