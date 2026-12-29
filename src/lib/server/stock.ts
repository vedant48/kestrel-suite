import type { ClientSession, ObjectId } from "mongodb";
import { collections } from "./db";
import type { MovementType, OrderItem } from "../types";

/**
 * Stock primitives.
 *
 * Each product in each warehouse keeps two numbers:
 *   available - units free to promise to a new order
 *   reserved  - units already promised to an approved order but still on the shelf
 *
 * Every change is one conditional update:
 *
 *   findOneAndUpdate(
 *     { available: { $gte: qty } },
 *     { $inc: { available: -qty, reserved: qty } }
 *   )
 *
 * MongoDB checks the filter and applies the increment as a single atomic
 * operation on one document. If two approvals race for the last 5 units, only
 * one of them still matches `available >= 5`; the other gets no document back
 * and we roll the whole order back. That is what keeps stock from going below
 * zero without any application-level locking.
 */

export class StockFailure extends Error {
  constructor(
    readonly code: "insufficient_stock" | "not_found",
    message: string,
    readonly detail?: { sku?: string; productName?: string; warehouseCode?: string; requested?: number; available?: number },
  ) {
    super(message);
    this.name = "StockFailure";
  }
}

interface MovementContext {
  companyId: ObjectId;
  actorId: ObjectId;
  actorName: string;
  reason: string;
  orderId?: ObjectId;
  orderNumber?: string;
}

async function writeMovement(
  session: ClientSession,
  item: OrderItem,
  type: MovementType,
  deltas: { available: number; reserved: number },
  after: { available: number; reserved: number },
  ctx: MovementContext,
) {
  const { movements } = await collections();
  await movements.insertOne(
    {
      companyId: ctx.companyId,
      productId: item.productId,
      productName: item.name,
      warehouseId: item.warehouseId,
      warehouseCode: item.warehouseCode,
      type,
      availableDelta: deltas.available,
      reservedDelta: deltas.reserved,
      availableAfter: after.available,
      reservedAfter: after.reserved,
      reason: ctx.reason,
      orderId: ctx.orderId,
      orderNumber: ctx.orderNumber,
      actorId: ctx.actorId,
      actorName: ctx.actorName,
      createdAt: new Date(),
    },
    { session },
  );
}

/** Approving an order moves units from available to reserved. */
export async function reserveForOrder(session: ClientSession, item: OrderItem, ctx: MovementContext) {
  const { stock } = await collections();
  const updated = await stock.findOneAndUpdate(
    {
      companyId: ctx.companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      available: { $gte: item.quantity },
    },
    {
      $inc: { available: -item.quantity, reserved: item.quantity },
      $set: { updatedAt: new Date() },
    },
    { session, returnDocument: "after" },
  );

  if (!updated) {
    const current = await stock.findOne(
      {
        companyId: ctx.companyId,
        productId: item.productId,
        warehouseId: item.warehouseId,
      },
      { session },
    );
    throw new StockFailure(
      "insufficient_stock",
      `${item.name} (${item.sku}) has only ${current?.available ?? 0} units free in ${item.warehouseCode}, but this order needs ${item.quantity}.`,
      {
        sku: item.sku,
        productName: item.name,
        warehouseCode: item.warehouseCode,
        requested: item.quantity,
        available: current?.available ?? 0,
      },
    );
  }

  await writeMovement(
    session,
    item,
    "reserve",
    { available: -item.quantity, reserved: item.quantity },
    { available: updated.available, reserved: updated.reserved },
    ctx,
  );
  return updated;
}

/** Cancelling an approved or packed order gives the reserved units back. */
export async function releaseForOrder(session: ClientSession, item: OrderItem, ctx: MovementContext) {
  const { stock } = await collections();
  const updated = await stock.findOneAndUpdate(
    {
      companyId: ctx.companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      reserved: { $gte: item.quantity },
    },
    {
      $inc: { available: item.quantity, reserved: -item.quantity },
      $set: { updatedAt: new Date() },
    },
    { session, returnDocument: "after" },
  );

  if (!updated) {
    throw new StockFailure(
      "insufficient_stock",
      `Cannot release ${item.quantity} units of ${item.sku} in ${item.warehouseCode}: fewer units are reserved than this order holds.`,
      { sku: item.sku, warehouseCode: item.warehouseCode, requested: item.quantity },
    );
  }

  await writeMovement(
    session,
    item,
    "release",
    { available: item.quantity, reserved: -item.quantity },
    { available: updated.available, reserved: updated.reserved },
    ctx,
  );
  return updated;
}

/** Dispatching a packed order takes the reserved units out of the warehouse for good. */
export async function dispatchForOrder(session: ClientSession, item: OrderItem, ctx: MovementContext) {
  const { stock } = await collections();
  const updated = await stock.findOneAndUpdate(
    {
      companyId: ctx.companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      reserved: { $gte: item.quantity },
    },
    {
      $inc: { reserved: -item.quantity },
      $set: { updatedAt: new Date() },
    },
    { session, returnDocument: "after" },
  );

  if (!updated) {
    throw new StockFailure(
      "insufficient_stock",
      `Cannot dispatch ${item.quantity} units of ${item.sku}: reserved stock is lower than the order quantity.`,
      { sku: item.sku, warehouseCode: item.warehouseCode, requested: item.quantity },
    );
  }

  await writeMovement(
    session,
    item,
    "dispatch",
    { available: 0, reserved: -item.quantity },
    { available: updated.available, reserved: updated.reserved },
    ctx,
  );
  return updated;
}

/** Goods in, or a manual correction. Negative corrections cannot go below zero. */
export async function adjustStock(
  session: ClientSession,
  item: OrderItem,
  delta: number,
  type: Extract<MovementType, "inbound" | "adjustment">,
  ctx: MovementContext,
) {
  const { stock } = await collections();
  const filter: Record<string, unknown> = {
    companyId: ctx.companyId,
    productId: item.productId,
    warehouseId: item.warehouseId,
  };
  if (delta < 0) filter.available = { $gte: Math.abs(delta) };

  const updated = await stock.findOneAndUpdate(
    filter,
    { $inc: { available: delta }, $set: { updatedAt: new Date() } },
    { session, returnDocument: "after" },
  );

  if (!updated) {
    throw new StockFailure(
      "insufficient_stock",
      `Cannot remove ${Math.abs(delta)} units of ${item.sku}: available stock is lower than that.`,
      { sku: item.sku, warehouseCode: item.warehouseCode, requested: Math.abs(delta) },
    );
  }

  await writeMovement(
    session,
    item,
    type,
    { available: delta, reserved: 0 },
    { available: updated.available, reserved: updated.reserved },
    ctx,
  );
  return updated;
}
