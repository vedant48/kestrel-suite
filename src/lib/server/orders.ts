import { ObjectId, type ClientSession } from "mongodb";
import { collections, getClient } from "./db";
import { can, type Capability } from "../permissions";
import { reserveForOrder, releaseForOrder, dispatchForOrder } from "./stock";
import type { Actor, Order, OrderItem, OrderStatus, TimelineEntry } from "../types";

export class OrderFailure extends Error {
  constructor(
    readonly code: "not_found" | "forbidden" | "invalid_state" | "insufficient_stock" | "invalid_input",
    message: string,
    readonly detail?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OrderFailure";
  }
}

function assertCan(actor: Actor, capability: Capability) {
  if (!can(actor.role, capability)) {
    throw new OrderFailure("forbidden", `Your role (${actor.role}) cannot do this.`);
  }
}

function entry(status: OrderStatus, actor: Actor, note?: string): TimelineEntry {
  return { status, at: new Date(), by: actor.userId, byName: actor.name, note };
}

export function orderTotal(items: { quantity: number; unitPrice: number }[]): number {
  const sum = items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
  return Math.round(sum * 100) / 100;
}

async function nextOrderNumber(companyId: ObjectId): Promise<string> {
  const { counters } = await collections();
  const year = new Date().getFullYear();
  const key = `order:${companyId.toHexString()}:${year}`;
  const counter = await counters.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  const seq = Number(counter?.seq ?? 1);
  return `KO-${year}-${String(seq).padStart(4, "0")}`;
}

export interface CreateOrderInput {
  customerId: string;
  items: { productId: string; warehouseId: string; quantity: number }[];
  notes?: string;
  status?: "draft" | "submitted";
}

/**
 * Everything an order needs from the catalogue, checked the same way whether the
 * order is being created or edited. Prices, names and warehouse codes are copied
 * at this moment, so a later price change does not rewrite an order already sent.
 */
async function buildOrderParts(
  actor: Actor,
  input: { customerId: string; items: { productId: string; warehouseId: string; quantity: number }[] },
): Promise<{ customer: { _id: ObjectId; name: string }; items: OrderItem[] }> {
  const { customers, products, stock, warehouses } = await collections();

  if (!ObjectId.isValid(input.customerId)) throw new OrderFailure("invalid_input", "Pick a customer.");
  const customer = await customers.findOne({
    _id: new ObjectId(input.customerId),
    companyId: actor.companyId,
  });
  if (!customer) throw new OrderFailure("invalid_input", "Customer not found for your company.");
  if (!input.items.length) throw new OrderFailure("invalid_input", "Add at least one product.");

  const items: OrderItem[] = [];
  for (const line of input.items) {
    if (!ObjectId.isValid(line.productId) || !ObjectId.isValid(line.warehouseId)) {
      throw new OrderFailure("invalid_input", "Each line needs a product and a warehouse.");
    }
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new OrderFailure("invalid_input", "Quantity must be a whole number above zero.");
    }
    const product = await products.findOne({
      _id: new ObjectId(line.productId),
      companyId: actor.companyId,
    });
    if (!product) throw new OrderFailure("invalid_input", "A product on this order is not in your catalogue.");

    const stockRow = await stock.findOne({
      companyId: actor.companyId,
      productId: product._id,
      warehouseId: new ObjectId(line.warehouseId),
    });
    if (!stockRow) throw new OrderFailure("invalid_input", `${product.name} is not stocked in that warehouse.`);

    const warehouse = await warehouses.findOne({
      _id: new ObjectId(line.warehouseId),
      companyId: actor.companyId,
    });
    if (!warehouse) throw new OrderFailure("invalid_input", "Unknown warehouse.");

    items.push({
      productId: product._id,
      sku: product.sku,
      name: product.name,
      quantity: line.quantity,
      unitPrice: product.unitPrice,
      warehouseId: warehouse._id,
      warehouseCode: warehouse.code,
    });
  }

  return { customer, items };
}

/**
 * Builds an order from the catalogue. Prices, names and warehouse codes are
 * copied at this moment, so a later price change does not rewrite an order that
 * has already gone out.
 */
export async function createOrder(actor: Actor, input: CreateOrderInput): Promise<Order> {
  assertCan(actor, "orders.create");
  const { orders } = await collections();
  const { customer, items } = await buildOrderParts(actor, input);

  const now = new Date();
  const status = input.status ?? "draft";
  const timeline: TimelineEntry[] = [entry("draft", actor)];
  if (status === "submitted") timeline.push(entry("submitted", actor));

  const order: Order = {
    _id: new ObjectId(),
    companyId: actor.companyId,
    orderNumber: await nextOrderNumber(actor.companyId),
    customerId: customer._id,
    customerName: customer.name,
    status,
    items,
    total: orderTotal(items),
    notes: input.notes?.trim() || undefined,
    createdBy: actor.userId,
    createdByName: actor.name,
    timeline,
    createdAt: now,
    updatedAt: now,
  };

  await orders.insertOne(order);
  return order;
}

export async function getOrder(actor: Actor, orderId: string): Promise<Order> {
  assertCan(actor, "orders.view");
  if (!ObjectId.isValid(orderId)) throw new OrderFailure("not_found", "Order not found.");
  const { orders } = await collections();
  const order = await orders.findOne({ _id: new ObjectId(orderId), companyId: actor.companyId });
  if (!order) throw new OrderFailure("not_found", "Order not found.");
  return order as unknown as Order;
}

/**
 * Claims one status transition, and runs the stock step inside the same
 * transaction.
 *
 * The update filter lists the statuses we accept `from`. MongoDB applies it
 * atomically, so a second click, a retried request or a race between two people
 * can only ever win once: the loser matches no document and is answered with
 * the order's current state instead of moving it again.
 */
async function transition(
  actor: Actor,
  orderId: string,
  capability: Capability,
  from: OrderStatus[],
  to: OrderStatus,
  stockStep?: (order: Order, session: ClientSession) => Promise<void>,
): Promise<{ order: Order; changed: boolean }> {
  assertCan(actor, capability);
  if (!ObjectId.isValid(orderId)) throw new OrderFailure("not_found", "Order not found.");

  const client = getClient();
  const { orders } = await collections();
  const session = client.startSession();
  let outcome: { order: Order; changed: boolean } | null = null;

  try {
    await session.withTransaction(async () => {
      const claimed = await orders.findOneAndUpdate(
        { _id: new ObjectId(orderId), companyId: actor.companyId, status: { $in: from } },
        {
          $set: { status: to, updatedAt: new Date() },
          $push: { timeline: entry(to, actor) },
        },
        { session, returnDocument: "after" },
      );

      if (!claimed) {
        const current = await orders.findOne(
          { _id: new ObjectId(orderId), companyId: actor.companyId },
          { session },
        );
        if (!current) throw new OrderFailure("not_found", "Order not found.");

        const alreadyDone: OrderStatus[] = [to];
        if (to === "approved") alreadyDone.push("packed", "dispatched", "delivered");
        if (to === "dispatched") alreadyDone.push("delivered");

        if (alreadyDone.includes(current.status as OrderStatus)) {
          outcome = { order: current as unknown as Order, changed: false };
          return;
        }
        throw new OrderFailure(
          "invalid_state",
          `Order ${current.orderNumber} is ${current.status}, so it cannot become ${to}.`,
        );
      }

      const order = claimed as unknown as Order;
      if (stockStep) await stockStep(order, session);
      outcome = { order, changed: true };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome) throw new OrderFailure("invalid_state", "Could not update this order.");
  return outcome;
}

export async function submitOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.submit", ["draft"], "submitted");
}

/** Approving reserves every line. If one line is short, the transaction rolls back and nothing is reserved. */
export async function approveOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.approve", ["submitted"], "approved", async (order, session) => {
    for (const item of order.items) {
      await reserveForOrder(session, item, {
        companyId: order.companyId,
        actorId: actor.userId,
        actorName: actor.name,
        reason: `Order ${order.orderNumber} approved`,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    }
  });
}

/** Rejecting touches no stock, because a submitted order never reserved any. */
export async function rejectOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.reject", ["submitted"], "rejected");
}

export async function packOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.pack", ["approved"], "packed");
}

/** Dispatching turns the reservation into a real stock-out. */
export async function dispatchOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.dispatch", ["packed"], "dispatched", async (order, session) => {
    for (const item of order.items) {
      await dispatchForOrder(session, item, {
        companyId: order.companyId,
        actorId: actor.userId,
        actorName: actor.name,
        reason: `Order ${order.orderNumber} dispatched`,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    }
  });
}

export async function deliverOrder(actor: Actor, orderId: string) {
  return transition(actor, orderId, "orders.deliver", ["dispatched"], "delivered");
}

/** Cancelling an approved or packed order hands its reserved units back to available. */
export async function cancelOrder(actor: Actor, orderId: string) {
  assertCan(actor, "orders.cancel");
  const order = await getOrder(actor, orderId);
  if (order.status === "draft" || order.status === "submitted") {
    return transition(actor, orderId, "orders.cancel", ["draft", "submitted"], "cancelled");
  }
  if (actor.role === "sales") {
    throw new OrderFailure("forbidden", "Only an admin can cancel an order that is already approved.");
  }
  return transition(actor, orderId, "orders.cancel", ["approved", "packed"], "cancelled", async (o, session) => {
    for (const item of o.items) {
      await releaseForOrder(session, item, {
        companyId: o.companyId,
        actorId: actor.userId,
        actorName: actor.name,
        reason: `Order ${o.orderNumber} cancelled`,
        orderId: o._id,
        orderNumber: o.orderNumber,
      });
    }
  });
}

/**
 * Editing an order. Only a draft can change, and the status is part of the
 * update filter so an edit cannot land on an order that was submitted in the
 * meantime.
 */
export async function updateOrder(
  actor: Actor,
  orderId: string,
  input: { customerId: string; items: { productId: string; warehouseId: string; quantity: number }[]; notes?: string },
): Promise<Order> {
  assertCan(actor, "orders.create");
  if (!ObjectId.isValid(orderId)) throw new OrderFailure("not_found", "Order not found.");

  const { orders } = await collections();
  const current = await orders.findOne({ _id: new ObjectId(orderId), companyId: actor.companyId });
  if (!current) throw new OrderFailure("not_found", "Order not found.");
  if (current.status !== "draft") {
    throw new OrderFailure(
      "invalid_state",
      `${current.orderNumber} is ${current.status}. Only a draft can be edited.`,
    );
  }

  const { customer, items } = await buildOrderParts(actor, input);

  const updated = await orders.findOneAndUpdate(
    { _id: current._id, companyId: actor.companyId, status: "draft" },
    {
      $set: {
        customerId: customer._id,
        customerName: customer.name,
        items,
        total: orderTotal(items),
        notes: input.notes?.trim() || undefined,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw new OrderFailure("invalid_state", `${current.orderNumber} changed while you were editing it. Reload and try again.`);
  }
  return updated as unknown as Order;
}
