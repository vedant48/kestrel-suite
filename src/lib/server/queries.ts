import { ObjectId } from "mongodb";
import { collections } from "./db";
import type { OrderStatus } from "../types";

export interface Page<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function pageParams(searchParams: URLSearchParams, defaultSize = 20) {
  const page = clamp(Number(searchParams.get("page") ?? 1) || 1, 1, 10000);
  const pageSize = clamp(Number(searchParams.get("pageSize") ?? defaultSize) || defaultSize, 5, 100);
  return { page, pageSize, skip: (page - 1) * pageSize };
}

/**
 * Dashboard numbers, all scoped to one company.
 *
 * This used to be ten awaited queries, one after another, which is ten network
 * round trips to Atlas and most of a second of waiting. Now it is four queries
 * that run at the same time, and the order numbers come from one $facet
 * pipeline instead of six separate group-bys.
 *
 * The result is cached for 30 seconds per company. The dashboard is a summary,
 * not a ledger: thirty seconds stale is invisible to a person clicking around,
 * and it makes coming back to the page instant.
 */
interface DashboardFacets {
  value?: { total: number; count: number }[];
  statuses?: { _id: OrderStatus; count: number }[];
  pending?: { count: number; total: number }[];
  awaitingPack?: { count: number }[];
  topProducts?: { productId: ObjectId; name: string; sku: string; units: number; value: number }[];
  recentOrders?: {
    _id: ObjectId;
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    total: number;
    createdAt: Date;
  }[];
}

interface StockFacets {
  rows?: {
    productId: ObjectId;
    sku: string;
    name: string;
    reorderLevel: number;
    available: number;
    reserved: number;
    warehouse: string;
  }[];
  count?: { count: number }[];
}

const dashboardCache = new Map<string, { at: number; value: Awaited<ReturnType<typeof readDashboard>> }>();
const DASHBOARD_TTL_MS = 30_000;

export async function getDashboard(companyId: ObjectId) {
  const key = companyId.toHexString();
  const hit = dashboardCache.get(key);
  if (hit && Date.now() - hit.at < DASHBOARD_TTL_MS) return hit.value;
  const value = await readDashboard(companyId);
  dashboardCache.set(key, { at: Date.now(), value });
  return value;
}

async function readDashboard(companyId: ObjectId) {
  const { orders, stock, products, movements } = await collections();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [orderFacets, stockFacets, recentMovements, totalProducts] = await Promise.all([
    orders
      .aggregate([
        { $match: { companyId } },
        {
          $facet: {
            value: [
              { $match: { createdAt: { $gte: since }, status: { $nin: ["draft", "rejected", "cancelled"] } } },
              { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } },
            ],
            statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            pending: [
              { $match: { status: "submitted" } },
              { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$total" } } },
            ],
            awaitingPack: [{ $match: { status: "approved" } }, { $group: { _id: null, count: { $sum: 1 } } }],
            topProducts: [
              { $match: { createdAt: { $gte: since }, status: { $in: ["dispatched", "delivered"] } } },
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
              { $limit: 5 },
              { $project: { _id: 0, productId: "$_id", name: 1, sku: 1, units: 1, value: 1 } },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 6 },
              { $project: { orderNumber: 1, customerName: 1, status: 1, total: 1, createdAt: 1 } },
            ],
          },
        },
      ])
      .toArray(),
    stock
      .aggregate([
        { $match: { companyId } },
        { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
        { $unwind: "$product" },
        { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] } } },
        {
          $facet: {
            rows: [
              { $lookup: { from: "warehouses", localField: "warehouseId", foreignField: "_id", as: "warehouse" } },
              { $unwind: "$warehouse" },
              { $sort: { available: 1 } },
              { $limit: 6 },
              {
                $project: {
                  _id: 0,
                  productId: "$product._id",
                  sku: "$product.sku",
                  name: "$product.name",
                  reorderLevel: "$product.reorderLevel",
                  available: 1,
                  reserved: 1,
                  warehouse: "$warehouse.code",
                },
              },
            ],
            count: [{ $count: "count" }],
          },
        },
      ])
      .toArray(),
    movements
      .find(
        { companyId },
        { projection: { productName: 1, type: 1, availableDelta: 1, reservedDelta: 1, warehouseCode: 1, createdAt: 1 } },
      )
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray(),
    products.countDocuments({ companyId }),
  ]);

  const facets = (orderFacets[0] ?? {}) as DashboardFacets;
  const valueRow = facets.value?.[0];
  const pending = facets.pending?.[0];
  const awaitingPack = facets.awaitingPack?.[0];
  const stockFacet = (stockFacets[0] ?? {}) as StockFacets;

  return {
    orderValue30d: valueRow?.total ?? 0,
    orders30d: valueRow?.count ?? 0,
    statusBreakdown: (facets.statuses ?? []).map((row) => ({ status: row._id, count: row.count })),
    pendingOrders: pending?.count ?? 0,
    pendingValue: pending?.total ?? 0,
    awaitingPack: awaitingPack?.count ?? 0,
    lowStockCount: stockFacet.count?.[0]?.count ?? 0,
    lowStock: stockFacet.rows ?? [],
    topProducts: facets.topProducts ?? [],
    recentOrders: facets.recentOrders ?? [],
    recentMovements,
    totalProducts,
  };
}

export interface ProductRow {
  _id: string;
  sku: string;
  name: string;
  category: string;
  unitPrice: number;
  reorderLevel: number;
  archived: boolean;
  available: number;
  reserved: number;
  warehouses: { warehouseId: string; code: string; available: number; reserved: number }[];
}

/**
 * A tiny per-process cache for list pages.
 *
 * These pages are read far more often than the data changes, and the numbers
 * have to be right: fifteen seconds is short enough that a stock adjustment
 * shows up before anyone can click twice, and long enough that paging back and
 * forth does not re-run the aggregation.
 */
const listCache = new Map<string, { at: number; value: unknown }>();
const LIST_TTL_MS = 15_000;

async function cached<T>(key: string, read: () => Promise<T>): Promise<T> {
  const hit = listCache.get(key);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.value as T;
  const value = await read();
  listCache.set(key, { at: Date.now(), value });
  return value;
}

export async function listProducts(
  companyId: ObjectId,
  options: {
    search?: string;
    category?: string;
    archived?: "only" | "all";
    page: number;
    pageSize: number;
    skip: number;
  },
): Promise<Page<ProductRow>> {
  return cached(`products:${companyId.toHexString()}:${JSON.stringify(options)}`, () => readProducts(companyId, options));
}

async function readProducts(
  companyId: ObjectId,
  options: {
    search?: string;
    category?: string;
    archived?: "only" | "all";
    page: number;
    pageSize: number;
    skip: number;
  },
): Promise<Page<ProductRow>> {
  const { products } = await collections();
  const filter: Record<string, unknown> = { companyId };
  if (options.archived === "only") filter.archived = true;
  else if (options.archived !== "all") filter.archived = { $ne: true };
  if (options.search) {
    const safe = options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ name: { $regex: safe, $options: "i" } }, { sku: { $regex: safe, $options: "i" } }];
  }
  if (options.category) filter.category = options.category;

  // One round trip: the page of products, their stock in every warehouse, the
  // company's warehouse codes and the total count, all in a single $facet.
  const [facet] = await products
    .aggregate([
      { $match: filter },
      {
        $facet: {
          rows: [
            { $sort: { name: 1 } },
            { $skip: options.skip },
            { $limit: options.pageSize },
            {
              $lookup: {
                from: "stock",
                let: { productId: "$_id" },
                pipeline: [
                  { $match: { $expr: { $eq: ["$productId", "$$productId"] }, companyId } },
                  { $project: { warehouseId: 1, available: 1, reserved: 1 } },
                ],
                as: "stockRows",
              },
            },
            {
              $lookup: {
                from: "warehouses",
                pipeline: [{ $match: { companyId } }, { $project: { code: 1 } }],
                as: "warehouseDocs",
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ])
    .toArray();

  const rows = (facet?.rows ?? []) as {
    _id: ObjectId;
    sku: string;
    name: string;
    category: string;
    unitPrice: number;
    reorderLevel: number;
    archived?: boolean;
    stockRows: { warehouseId: ObjectId; available: number; reserved: number }[];
    warehouseDocs: { _id: ObjectId; code: string }[];
  }[];
  const total = (facet?.total?.[0]?.count ?? 0) as number;

  return {
    rows: rows.map((row) => {
      const codeById = new Map(row.warehouseDocs.map((entry) => [entry._id.toHexString(), entry.code]));
      const warehouses = row.stockRows
        .map((entry) => ({
          warehouseId: entry.warehouseId.toHexString(),
          code: codeById.get(entry.warehouseId.toHexString()) ?? "",
          available: entry.available,
          reserved: entry.reserved,
        }))
        .sort((a, b) => a.code.localeCompare(b.code));
      return {
        _id: row._id.toHexString(),
        sku: row.sku,
        name: row.name,
        category: row.category,
        unitPrice: row.unitPrice,
        reorderLevel: row.reorderLevel,
        archived: Boolean(row.archived),
        available: warehouses.reduce((sum, entry) => sum + entry.available, 0),
        reserved: warehouses.reduce((sum, entry) => sum + entry.reserved, 0),
        warehouses,
      };
    }),
    page: options.page,
    pageSize: options.pageSize,
    total,
    pageCount: Math.max(1, Math.ceil(total / options.pageSize)),
  };
}

export async function listOrders(
  companyId: ObjectId,
  options: { status?: string; search?: string; page: number; pageSize: number; skip: number },
) {
  return cached(`orders:${companyId.toHexString()}:${JSON.stringify(options)}`, () => readOrders(companyId, options));
}

async function readOrders(
  companyId: ObjectId,
  options: { status?: string; search?: string; page: number; pageSize: number; skip: number },
) {
  const { orders } = await collections();
  const filter: Record<string, unknown> = { companyId };
  if (options.status && options.status !== "all") filter.status = options.status;
  if (options.search) {
    const safe = options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { orderNumber: { $regex: safe, $options: "i" } },
      { customerName: { $regex: safe, $options: "i" } },
    ];
  }

  // The page and the count in one round trip.
  const [facet] = await orders
    .aggregate([
      { $match: filter },
      {
        $facet: {
          rows: [
            { $sort: { createdAt: -1 } },
            { $skip: options.skip },
            { $limit: options.pageSize },
            {
              $project: {
                orderNumber: 1,
                customerName: 1,
                status: 1,
                total: 1,
                createdAt: 1,
                items: 1,
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ])
    .toArray();

  const rows = (facet?.rows ?? []) as {
    _id: ObjectId;
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    total: number;
    createdAt: Date;
    items: { quantity: number }[];
  }[];
  const total = (facet?.total?.[0]?.count ?? 0) as number;

  return {
    rows: rows.map((row) => ({
      _id: row._id.toHexString(),
      orderNumber: row.orderNumber,
      customerName: row.customerName,
      status: row.status,
      total: row.total,
      items: row.items.length,
      units: row.items.reduce((sum, item) => sum + item.quantity, 0),
      createdAt: row.createdAt,
    })),
    page: options.page,
    pageSize: options.pageSize,
    total,
    pageCount: Math.max(1, Math.ceil(total / options.pageSize)),
  };
}

export async function listMovements(
  companyId: ObjectId,
  options: { productId?: string; warehouseId?: string; type?: string; page: number; pageSize: number; skip: number },
) {
  const { movements } = await collections();
  const filter: Record<string, unknown> = { companyId };
  if (options.productId && ObjectId.isValid(options.productId)) {
    filter.productId = new ObjectId(options.productId);
  }
  if (options.warehouseId && ObjectId.isValid(options.warehouseId)) {
    filter.warehouseId = new ObjectId(options.warehouseId);
  }
  if (options.type) filter.type = options.type;

  const [rows, total] = await Promise.all([
    movements.find(filter).sort({ createdAt: -1 }).skip(options.skip).limit(options.pageSize).toArray(),
    movements.countDocuments(filter),
  ]);

  return {
    rows,
    page: options.page,
    pageSize: options.pageSize,
    total,
    pageCount: Math.max(1, Math.ceil(total / options.pageSize)),
  };
}
