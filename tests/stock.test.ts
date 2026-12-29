/**
 * The rules from section D of the brief, tested against a real MongoDB
 * replica set (the in-memory server below), because the guarantees we make
 * depend on real transactions and real atomic updates - not on mocks.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { ObjectId } from "mongodb";
import type { Actor, Order } from "@/lib/types";

let replSet: MongoMemoryReplSet;
let db: typeof import("@/lib/server/db");
let ordersApi: typeof import("@/lib/server/orders");
let stockApi: typeof import("@/lib/server/stock");

const companyA = new ObjectId();
const companyB = new ObjectId();
const warehouseA = new ObjectId();
const customerA = new ObjectId();

const admin: Actor = {
  userId: new ObjectId(),
  name: "Rhea Kapoor",
  email: "admin@aarambh.test",
  companyId: companyA,
  role: "admin",
};
const sales: Actor = {
  userId: new ObjectId(),
  name: "Arjun Mehta",
  email: "sales@aarambh.test",
  companyId: companyA,
  role: "sales",
};
const packer: Actor = {
  userId: new ObjectId(),
  name: "Sandeep Patil",
  email: "warehouse@aarambh.test",
  companyId: companyA,
  role: "warehouse",
};
const outsider: Actor = {
  userId: new ObjectId(),
  name: "Meera Nair",
  email: "admin@nila.test",
  companyId: companyB,
  role: "admin",
};

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  process.env.MONGODB_URI = replSet.getUri();
  process.env.MONGODB_DB = "kestrel_test";
  process.env.AUTH_SECRET = "test-secret";

  db = await import("@/lib/server/db");
  stockApi = await import("@/lib/server/stock");
  ordersApi = await import("@/lib/server/orders");
});

afterAll(async () => {
  await db.getClient().close().catch(() => undefined);
  await replSet.stop();
});

async function reset() {
  const { companies, users, warehouses, products, stock, movements, customers, orders, counters } =
    await db.collections();
  await Promise.all([
    companies.deleteMany({}),
    users.deleteMany({}),
    warehouses.deleteMany({}),
    products.deleteMany({}),
    stock.deleteMany({}),
    movements.deleteMany({}),
    customers.deleteMany({}),
    orders.deleteMany({}),
    counters.deleteMany({}),
  ]);

  await companies.insertMany([
    { _id: companyA, name: "Aarambh Distributors", slug: "aarambh", createdAt: new Date() },
    { _id: companyB, name: "Nila Supply Co", slug: "nila", createdAt: new Date() },
  ]);
  await warehouses.insertOne({ _id: warehouseA, companyId: companyA, name: "Pune Main", code: "PNQ-01", city: "Pune" });
  await customers.insertOne({
    _id: customerA,
    companyId: companyA,
    name: "Sharma Kirana",
    code: "AD-C001",
    city: "Pune",
    contactEmail: "orders1@aarambh.test",
  });
}

/** Creates a product with a fixed amount of free stock in the one warehouse. */
async function makeProduct(sku: string, available: number, unitPrice = 120) {
  const { products, stock } = await db.collections();
  const productId = new ObjectId();
  await products.insertOne({
    _id: productId,
    companyId: companyA,
    sku,
    name: `Product ${sku}`,
    category: "Beverages",
    unitPrice,
    reorderLevel: 10,
    createdAt: new Date(),
  });
  await stock.insertOne({
    companyId: companyA,
    productId,
    warehouseId: warehouseA,
    available,
    reserved: 0,
    updatedAt: new Date(),
  });
  return productId;
}

async function stockOf(productId: ObjectId) {
  const { stock } = await db.collections();
  const row = await stock.findOne({ companyId: companyA, productId, warehouseId: warehouseA });
  return { available: row?.available ?? -1, reserved: row?.reserved ?? -1 };
}

async function submittedOrder(items: { productId: ObjectId; quantity: number }[]): Promise<Order> {
  const order = await ordersApi.createOrder(sales, {
    customerId: customerA.toHexString(),
    items: items.map((item) => ({
      productId: item.productId.toHexString(),
      warehouseId: warehouseA.toHexString(),
      quantity: item.quantity,
    })),
    status: "submitted",
  });
  return order;
}

describe("stock rules", () => {
  beforeEach(async () => {
    await reset();
  });

  it("approving an order reserves its stock instead of deducting it", async () => {
    const productId = await makeProduct("BEV-001", 50);
    const order = await submittedOrder([{ productId, quantity: 8 }]);

    await ordersApi.approveOrder(admin, order._id.toHexString());

    expect(await stockOf(productId)).toEqual({ available: 42, reserved: 8 });
    const { movements } = await db.collections();
    const rows = await movements.find({ orderId: order._id }).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: "reserve", availableDelta: -8, reservedDelta: 8, actorName: admin.name });
  });

  it("dispatching a packed order deducts the reserved stock", async () => {
    const productId = await makeProduct("BEV-002", 30);
    const order = await submittedOrder([{ productId, quantity: 10 }]);
    const id = order._id.toHexString();

    await ordersApi.approveOrder(admin, id);
    await ordersApi.packOrder(packer, id);
    expect(await stockOf(productId)).toEqual({ available: 20, reserved: 10 });

    await ordersApi.dispatchOrder(packer, id);
    expect(await stockOf(productId)).toEqual({ available: 20, reserved: 0 });

    const { orders } = await db.collections();
    const saved = await orders.findOne({ _id: order._id });
    expect(saved?.status).toBe("dispatched");
    expect(saved?.timeline.map((entry: { status: string }) => entry.status)).toEqual([
      "draft",
      "submitted",
      "approved",
      "packed",
      "dispatched",
    ]);
  });

  it("rejecting an order reserves nothing", async () => {
    const productId = await makeProduct("BEV-003", 25);
    const order = await submittedOrder([{ productId, quantity: 6 }]);

    await ordersApi.rejectOrder(admin, order._id.toHexString());

    expect(await stockOf(productId)).toEqual({ available: 25, reserved: 0 });
    const { movements } = await db.collections();
    expect(await movements.countDocuments({ orderId: order._id })).toBe(0);
  });

  it("cancelling an approved order releases the reservation", async () => {
    const productId = await makeProduct("BEV-004", 40);
    const order = await submittedOrder([{ productId, quantity: 15 }]);
    const id = order._id.toHexString();

    await ordersApi.approveOrder(admin, id);
    expect(await stockOf(productId)).toEqual({ available: 25, reserved: 15 });

    await ordersApi.cancelOrder(admin, id);
    expect(await stockOf(productId)).toEqual({ available: 40, reserved: 0 });
  });

  it("cancelling a packed order releases the reservation too", async () => {
    const productId = await makeProduct("BEV-005", 40);
    const order = await submittedOrder([{ productId, quantity: 12 }]);
    const id = order._id.toHexString();

    await ordersApi.approveOrder(admin, id);
    await ordersApi.packOrder(packer, id);
    await ordersApi.cancelOrder(admin, id);

    expect(await stockOf(productId)).toEqual({ available: 40, reserved: 0 });
  });

  it("gives a clear message when a line is short and changes nothing", async () => {
    const plenty = await makeProduct("BEV-006", 50);
    const scarce = await makeProduct("BEV-007", 3);
    const order = await submittedOrder([
      { productId: plenty, quantity: 10 },
      { productId: scarce, quantity: 5 },
    ]);

    await expect(ordersApi.approveOrder(admin, order._id.toHexString())).rejects.toThrow(/only 3 units free/);

    // The whole approval rolled back: the first line was not reserved either.
    expect(await stockOf(plenty)).toEqual({ available: 50, reserved: 0 });
    expect(await stockOf(scarce)).toEqual({ available: 3, reserved: 0 });

    const { orders, movements } = await db.collections();
    const saved = await orders.findOne({ _id: order._id });
    expect(saved?.status).toBe("submitted");
    expect(await movements.countDocuments({ orderId: order._id })).toBe(0);
  });

  it("lets only one of two simultaneous approvals take the last units", async () => {
    const productId = await makeProduct("BEV-008", 5);
    const first = await submittedOrder([{ productId, quantity: 5 }]);
    const second = await submittedOrder([{ productId, quantity: 5 }]);

    const results = await Promise.allSettled([
      ordersApi.approveOrder(admin, first._id.toHexString()),
      ordersApi.approveOrder(admin, second._id.toHexString()),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(String((rejected[0] as PromiseRejectedResult).reason)).toMatch(/units free/);

    const after = await stockOf(productId);
    expect(after).toEqual({ available: 0, reserved: 5 });

    const { orders } = await db.collections();
    const statuses = (await orders.find({ companyId: companyA }).toArray())
      .map((order) => order.status)
      .sort();
    expect(statuses).toEqual(["approved", "submitted"]);
  });

  it("treats a repeated approval as done instead of reserving twice", async () => {
    const productId = await makeProduct("BEV-009", 30);
    const order = await submittedOrder([{ productId, quantity: 7 }]);
    const id = order._id.toHexString();

    const first = await ordersApi.approveOrder(admin, id);
    const second = await ordersApi.approveOrder(admin, id);

    expect(first.changed).toBe(true);
    expect(second.changed).toBe(false);
    expect(await stockOf(productId)).toEqual({ available: 23, reserved: 7 });

    const { movements } = await db.collections();
    expect(await movements.countDocuments({ orderId: order._id, type: "reserve" })).toBe(1);
  });

  it("treats a repeated dispatch as done instead of deducting twice", async () => {
    const productId = await makeProduct("BEV-010", 30);
    const order = await submittedOrder([{ productId, quantity: 4 }]);
    const id = order._id.toHexString();

    await ordersApi.approveOrder(admin, id);
    await ordersApi.packOrder(packer, id);
    await ordersApi.dispatchOrder(packer, id);
    const again = await ordersApi.dispatchOrder(packer, id);

    expect(again.changed).toBe(false);
    expect(await stockOf(productId)).toEqual({ available: 26, reserved: 0 });
  });

  it("keeps companies apart: another company's admin cannot touch the order", async () => {
    const productId = await makeProduct("BEV-011", 30);
    const order = await submittedOrder([{ productId, quantity: 5 }]);
    const id = order._id.toHexString();

    await expect(ordersApi.approveOrder(outsider, id)).rejects.toThrow(/not found/i);
    await expect(ordersApi.getOrder(outsider, id)).rejects.toThrow(/not found/i);
    expect(await stockOf(productId)).toEqual({ available: 30, reserved: 0 });
  });

  it("refuses stock changes that would take a shelf below zero", async () => {
    const productId = await makeProduct("BEV-012", 5);
    const { movements } = await db.collections();
    const client = db.getClient();
    const session = client.startSession();

    await expect(
      session.withTransaction(async () => {
        await stockApi.adjustStock(
          session,
          {
            productId,
            sku: "BEV-012",
            name: "Product BEV-012",
            quantity: 0,
            unitPrice: 120,
            warehouseId: warehouseA,
            warehouseCode: "PNQ-01",
          },
          -9,
          "adjustment",
          {
            companyId: companyA,
            actorId: admin.userId,
            actorName: admin.name,
            reason: "Cycle count correction",
          },
        );
      }),
    ).rejects.toThrow(/lower than that/);

    await session.endSession();
    expect(await stockOf(productId)).toEqual({ available: 5, reserved: 0 });
    expect(await movements.countDocuments({ companyId: companyA })).toBe(0);
  });
});
