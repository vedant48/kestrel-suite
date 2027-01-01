/**
 * Create, edit and delete across the catalogue.
 *
 * The interesting cases are the refusals: a duplicate SKU, a product that has
 * history (it gets archived, never deleted), a customer that has orders, and an
 * order that has left draft. Those are the rules that keep the records honest,
 * so they are tested against a real database rather than mocks.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { ObjectId } from "mongodb";
import type { Actor } from "@/lib/types";

let replSet: MongoMemoryReplSet;
let db: typeof import("@/lib/server/db");
let catalog: typeof import("@/lib/server/catalog");
let queries: typeof import("@/lib/server/queries");
let ordersApi: typeof import("@/lib/server/orders");

const company = new ObjectId();
const otherCompany = new ObjectId();
const warehouseA = new ObjectId();
const warehouseB = new ObjectId();
const productId = new ObjectId();
const customerId = new ObjectId();

const admin: Actor = {
  userId: new ObjectId(),
  name: "Rhea Kapoor",
  email: "admin@aarambh.test",
  companyId: company,
  role: "admin",
};
const sales: Actor = {
  userId: new ObjectId(),
  name: "Arjun Mehta",
  email: "sales@aarambh.test",
  companyId: company,
  role: "sales",
};

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  process.env.MONGODB_URI = replSet.getUri();
  process.env.MONGODB_DB = "kestrel_catalog_test";
  process.env.AUTH_SECRET = "test-secret";

  db = await import("@/lib/server/db");
  catalog = await import("@/lib/server/catalog");
  queries = await import("@/lib/server/queries");
  ordersApi = await import("@/lib/server/orders");
});

afterAll(async () => {
  await replSet?.stop();
});

beforeEach(async () => {
  const { companies, warehouses, products, stock, customers, orders, movements } = await db.collections();
  await Promise.all([
    companies.deleteMany({}),
    warehouses.deleteMany({}),
    products.deleteMany({}),
    stock.deleteMany({}),
    customers.deleteMany({}),
    orders.deleteMany({}),
    movements.deleteMany({}),
  ]);

  await companies.insertMany([
    { _id: company, name: "Aarambh Distributors", slug: "aarambh", createdAt: new Date() },
    { _id: otherCompany, name: "Nila Foods", slug: "nila", createdAt: new Date() },
  ]);
  await warehouses.insertMany([
    { _id: warehouseA, companyId: company, name: "Pune Main", code: "PNQ-01", city: "Pune" },
    { _id: warehouseB, companyId: company, name: "Nashik Depot", code: "NSK-02", city: "Nashik" },
  ]);
  await products.insertOne({
    _id: productId,
    companyId: company,
    sku: "AD-BEV-001",
    name: "Cold Brew Concentrate",
    category: "Beverages",
    unitPrice: 400,
    reorderLevel: 10,
    createdAt: new Date(),
  });
  await stock.insertMany([
    { companyId: company, productId, warehouseId: warehouseA, available: 100, reserved: 0, updatedAt: new Date() },
    { companyId: company, productId, warehouseId: warehouseB, available: 50, reserved: 0, updatedAt: new Date() },
  ]);
  await customers.insertOne({
    _id: customerId,
    companyId: company,
    name: "Anand Stores",
    code: "C-001",
    city: "Aurangabad",
  });
});

describe("products", () => {
  it("refuses a SKU that another product already uses", async () => {
    await expect(
      catalog.createProduct(admin, {
        name: "Cold Brew 2",
        sku: "ad-bev-001",
        category: "Beverages",
        unitPrice: 10,
        reorderLevel: 0,
      }),
    ).rejects.toThrow(/already used by Cold Brew Concentrate/);
  });

  it("gives a new product a stock row in every warehouse and a movement for opening stock", async () => {
    const created = await catalog.createProduct(admin, {
      name: "Makhana 250 g",
      sku: "AD-SNK-900",
      category: "Snacks",
      unitPrice: 55,
      reorderLevel: 5,
      openingStock: [{ warehouseId: warehouseA.toHexString(), quantity: 12 }],
    });

    const { stock, movements } = await db.collections();
    const rows = await stock.find({ productId: created.id }).toArray();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.warehouseId.equals(warehouseA))?.available).toBe(12);
    expect(rows.find((row) => row.warehouseId.equals(warehouseB))?.available).toBe(0);

    const moves = await movements.find({ productId: created.id }).toArray();
    expect(moves).toHaveLength(1);
    expect(moves[0].type).toBe("inbound");
    expect(moves[0].availableDelta).toBe(12);
    expect(moves[0].reason).toBe("Opening stock");
  });

  it("archives a product that has movements instead of deleting it", async () => {
    const { movements, products } = await db.collections();
    await movements.insertOne({
      companyId: company,
      productId,
      productName: "Cold Brew Concentrate",
      warehouseId: warehouseA,
      warehouseCode: "PNQ-01",
      type: "inbound",
      availableDelta: 100,
      reservedDelta: 0,
      availableAfter: 100,
      reservedAfter: 0,
      reason: "Opening stock",
      actorId: admin.userId,
      actorName: admin.name,
      createdAt: new Date(),
    });

    const result = await catalog.deleteProduct(admin, productId.toHexString());
    expect(result.archived).toBe(true);
    expect(result.message).toContain("archived");

    const after = await products.findOne({ _id: productId });
    expect(after?.archived).toBe(true);
  });

  it("restores an archived product to the catalogue", async () => {
    const { movements, products } = await db.collections();
    await movements.insertOne({
      companyId: company,
      productId,
      productName: "Cold Brew Concentrate",
      warehouseId: warehouseA,
      warehouseCode: "PNQ-01",
      type: "inbound",
      availableDelta: 100,
      reservedDelta: 0,
      availableAfter: 100,
      reservedAfter: 0,
      reason: "Opening stock",
      actorId: admin.userId,
      actorName: admin.name,
      createdAt: new Date(),
    });

    await catalog.deleteProduct(admin, productId.toHexString());
    expect((await products.findOne({ _id: productId }))?.archived).toBe(true);

    const result = await catalog.restoreProduct(admin, productId.toHexString());
    expect(result.message).toContain("back in the catalogue");

    const restored = await products.findOne({ _id: productId });
    expect(restored?.archived).toBe(false);
    expect(restored?.archivedAt).toBeUndefined();

    const page = await queries.listProducts(company, { page: 1, pageSize: 20, skip: 0 });
    expect(page.rows.some((row) => row._id === productId.toHexString())).toBe(true);

    await expect(catalog.restoreProduct(admin, productId.toHexString())).rejects.toThrow(
      /already in the catalogue/,
    );
  });

  it("deletes a product that has no movements, stock rows included", async () => {
    const created = await catalog.createProduct(admin, {
      name: "Paper Cups",
      sku: "AD-PKG-900",
      category: "Packaging",
      unitPrice: 20,
      reorderLevel: 0,
    });

    const result = await catalog.deleteProduct(admin, created.id.toHexString());
    expect(result.archived).toBe(false);

    const { products, stock } = await db.collections();
    expect(await products.findOne({ _id: created.id })).toBeNull();
    expect(await stock.countDocuments({ productId: created.id })).toBe(0);
  });
});

describe("customers", () => {
  it("refuses to delete a customer that has orders", async () => {
    await ordersApi.createOrder(admin, {
      customerId: customerId.toHexString(),
      items: [{ productId: productId.toHexString(), warehouseId: warehouseA.toHexString(), quantity: 1 }],
      status: "draft",
    });

    await expect(catalog.deleteCustomer(admin, customerId.toHexString())).rejects.toThrow(
      /Anand Stores has 1 order, so it cannot be deleted/,
    );
  });

  it("deletes a customer with no orders", async () => {
    const created = await catalog.createCustomer(admin, { name: "Sunrise Provisions" });
    const { customers } = await db.collections();
    const row = await customers.findOne({ _id: created.id });
    expect(row?.code).toBe("C-002");
    expect(row?.city).toBeUndefined();

    const result = await catalog.deleteCustomer(admin, created.id.toHexString());
    expect(result.message).toContain("deleted");
    expect(await customers.findOne({ _id: created.id })).toBeNull();
  });
});

describe("permissions", () => {
  it("refuses sales on products and customers", async () => {
    await expect(
      catalog.createProduct(sales, {
        name: "Anything",
        sku: "X-1",
        category: "Snacks",
        unitPrice: 1,
        reorderLevel: 0,
      }),
    ).rejects.toThrow(/Only an admin can add products/);

    await expect(catalog.createCustomer(sales, { name: "Anything" })).rejects.toThrow(
      /Only an admin can add customers/,
    );
  });
});

describe("editing orders", () => {
  it("refuses to edit an order once it is submitted", async () => {
    const order = await ordersApi.createOrder(admin, {
      customerId: customerId.toHexString(),
      items: [{ productId: productId.toHexString(), warehouseId: warehouseA.toHexString(), quantity: 2 }],
      status: "draft",
    });
    await ordersApi.submitOrder(admin, order._id.toHexString());

    await expect(
      ordersApi.updateOrder(admin, order._id.toHexString(), {
        customerId: customerId.toHexString(),
        items: [{ productId: productId.toHexString(), warehouseId: warehouseA.toHexString(), quantity: 5 }],
      }),
    ).rejects.toThrow(/Only a draft can be edited/);
  });

  it("recomputes the value when a draft line changes", async () => {
    const order = await ordersApi.createOrder(admin, {
      customerId: customerId.toHexString(),
      items: [{ productId: productId.toHexString(), warehouseId: warehouseA.toHexString(), quantity: 2 }],
      status: "draft",
    });
    expect(order.total).toBe(800);

    const updated = await ordersApi.updateOrder(admin, order._id.toHexString(), {
      customerId: customerId.toHexString(),
      items: [{ productId: productId.toHexString(), warehouseId: warehouseB.toHexString(), quantity: 5 }],
      notes: "Changed the split",
    });

    expect(updated.total).toBe(2000);
    expect(updated.items[0].quantity).toBe(5);
    expect(updated.items[0].warehouseCode).toBe("NSK-02");
    expect(updated.notes).toBe("Changed the split");
  });
});
