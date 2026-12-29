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

/** Dashboard numbers, all scoped to one company. */
export async function getDashboard(companyId: ObjectId) {
  const { orders, stock, products, movements } = await collections();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [valueRow] = await orders
    .aggregate([
      {
        $match: {
          companyId,
          createdAt: { $gte: since },
          status: { $nin: ["draft", "rejected", "cancelled"] },
        },
      },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } },
    ])
    .toArray();

  const statusRows = await orders
    .aggregate([{ $match: { companyId } }, { $group: { _id: "$status", count: { $sum: 1 } } }])
    .toArray();

  const [pending] = await orders
    .aggregate([
      { $match: { companyId, status: "submitted" } },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$total" } } },
    ])
    .toArray();

  const [awaitingPack] = await orders
    .aggregate([{ $match: { companyId, status: "approved" } }, { $group: { _id: null, count: { $sum: 1 } } }])
    .toArray();

  const lowStock = await stock
    .aggregate([
      { $match: { companyId } },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
      { $unwind: "$product" },
      { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] } } },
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
    ])
    .toArray();

  const [lowStockCount] = await stock
    .aggregate([
      { $match: { companyId } },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
      { $unwind: "$product" },
      { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] } } },
      { $count: "count" },
    ])
    .toArray();

  const topProducts = await orders
    .aggregate([
      {
        $match: {
          companyId,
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
      { $limit: 5 },
      { $project: { _id: 0, productId: "$_id", name: 1, sku: 1, units: 1, value: 1 } },
    ])
    .toArray();

  const recentOrders = await orders
    .find({ companyId }, { projection: { orderNumber: 1, customerName: 1, status: 1, total: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .limit(6)
    .toArray();

  const recentMovements = await movements
    .find({ companyId }, { projection: { productName: 1, type: 1, availableDelta: 1, reservedDelta: 1, warehouseCode: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .limit(6)
    .toArray();

  const totalProducts = await products.countDocuments({ companyId });

  return {
    orderValue30d: valueRow?.total ?? 0,
    orders30d: valueRow?.count ?? 0,
    statusBreakdown: statusRows.map((row) => ({ status: row._id as OrderStatus, count: row.count as number })),
    pendingOrders: pending?.count ?? 0,
    pendingValue: pending?.total ?? 0,
    awaitingPack: awaitingPack?.count ?? 0,
    lowStockCount: lowStockCount?.count ?? 0,
    lowStock,
    topProducts,
    recentOrders,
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
  available: number;
  reserved: number;
  warehouses: { warehouseId: string; code: string; available: number; reserved: number }[];
}

export async function listProducts(
  companyId: ObjectId,
  options: { search?: string; category?: string; page: number; pageSize: number; skip: number },
): Promise<Page<ProductRow>> {
  const { products, stock, warehouses } = await collections();
  const filter: Record<string, unknown> = { companyId };
  if (options.search) {
    const safe = options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ name: { $regex: safe, $options: "i" } }, { sku: { $regex: safe, $options: "i" } }];
  }
  if (options.category) filter.category = options.category;

  const [rows, total] = await Promise.all([
    products.find(filter).sort({ name: 1 }).skip(options.skip).limit(options.pageSize).toArray(),
    products.countDocuments(filter),
  ]);

  const ids = rows.map((row) => row._id);
  const [stockRows, warehouseRows] = await Promise.all([
    stock.find({ companyId, productId: { $in: ids } }).toArray(),
    warehouses.find({ companyId }).toArray(),
  ]);
  const codeById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row.code]));

  const byProduct = new Map<string, ProductRow["warehouses"]>();
  for (const row of stockRows) {
    const key = row.productId.toHexString();
    const list = byProduct.get(key) ?? [];
    list.push({
      warehouseId: row.warehouseId.toHexString(),
      code: codeById.get(row.warehouseId.toHexString()) ?? "",
      available: row.available,
      reserved: row.reserved,
    });
    byProduct.set(key, list);
  }

  return {
    rows: rows.map((row) => {
      const list = byProduct.get(row._id.toHexString()) ?? [];
      return {
        _id: row._id.toHexString(),
        sku: row.sku,
        name: row.name,
        category: row.category,
        unitPrice: row.unitPrice,
        reorderLevel: row.reorderLevel,
        available: list.reduce((sum, entry) => sum + entry.available, 0),
        reserved: list.reduce((sum, entry) => sum + entry.reserved, 0),
        warehouses: list.sort((a, b) => a.code.localeCompare(b.code)),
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

  const [rows, total] = await Promise.all([
    orders.find(filter).sort({ createdAt: -1 }).skip(options.skip).limit(options.pageSize).toArray(),
    orders.countDocuments(filter),
  ]);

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
