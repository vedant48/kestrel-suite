/**
 * The assistant's query catalogue, run against a real database.
 *
 * Two companies are seeded so every query can be checked twice: once for the
 * rows it should return, and once for the rows it must never return. The role
 * rules are checked here too, because a warehouse user asking the assistant the
 * same question must not get customer names or money back.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { ObjectId } from "mongodb";
import type { Actor } from "@/lib/types";

let replSet: MongoMemoryReplSet;
let db: typeof import("@/lib/server/db");
let assistant: typeof import("@/lib/server/assistant");

const companyA = new ObjectId();
const companyB = new ObjectId();
const warehouseA1 = new ObjectId();
const warehouseA2 = new ObjectId();
const warehouseB1 = new ObjectId();
const productA1 = new ObjectId();
const productA2 = new ObjectId();
const productArchived = new ObjectId();
const productB1 = new ObjectId();
const customerA1 = new ObjectId();
const customerA2 = new ObjectId();
const customerIdle = new ObjectId();
const customerB1 = new ObjectId();

const admin: Actor = {
  userId: new ObjectId(),
  name: "Rhea Kapoor",
  email: "admin@aarambh.test",
  companyId: companyA,
  role: "admin",
};
const warehouseUser: Actor = {
  userId: new ObjectId(),
  name: "Sandeep Patil",
  email: "warehouse@aarambh.test",
  companyId: companyA,
  role: "warehouse",
};

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  process.env.MONGODB_URI = replSet.getUri();
  process.env.MONGODB_DB = "kestrel_assistant_queries_test";
  process.env.AUTH_SECRET = "test-secret";

  db = await import("@/lib/server/db");
  assistant = await import("@/lib/server/assistant");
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
    { _id: companyA, name: "Aarambh Distributors", slug: "aarambh", createdAt: new Date() },
    { _id: companyB, name: "Nila Foods", slug: "nila", createdAt: new Date() },
  ]);
  await warehouses.insertMany([
    { _id: warehouseA1, companyId: companyA, name: "Pune Main", code: "PNQ-01", city: "Pune" },
    { _id: warehouseA2, companyId: companyA, name: "Nashik Depot", code: "NSK-02", city: "Nashik" },
    { _id: warehouseB1, companyId: companyB, name: "Kochi Central", code: "COK-01", city: "Kochi" },
  ]);
  await products.insertMany([
    { _id: productA1, companyId: companyA, sku: "AD-BEV-018", name: "Aam Panna 1 kg", category: "Beverages", unitPrice: 375, reorderLevel: 28, createdAt: new Date() },
    { _id: productA2, companyId: companyA, sku: "AD-PER-006", name: "Aloe Vera Gel 250 g", category: "Personal care", unitPrice: 135, reorderLevel: 20, createdAt: new Date() },
    { _id: productArchived, companyId: companyA, sku: "AD-BEV-900", name: "Retired Drink", category: "Beverages", unitPrice: 90, reorderLevel: 5, archived: true, createdAt: new Date() },
    { _id: productB1, companyId: companyB, sku: "NL-SNK-001", name: "Banana Chips 200 g", category: "Snacks", unitPrice: 60, reorderLevel: 10, createdAt: new Date() },
  ]);
  await stock.insertMany([
    { companyId: companyA, productId: productA1, warehouseId: warehouseA1, available: 312, reserved: 29, updatedAt: new Date() },
    { companyId: companyA, productId: productA1, warehouseId: warehouseA2, available: 515, reserved: 57, updatedAt: new Date() },
    { companyId: companyA, productId: productA2, warehouseId: warehouseA1, available: 5, reserved: 0, updatedAt: new Date() },
    { companyId: companyA, productId: productArchived, warehouseId: warehouseA1, available: 100, reserved: 0, updatedAt: new Date() },
    { companyId: companyB, productId: productB1, warehouseId: warehouseB1, available: 40, reserved: 0, updatedAt: new Date() },
  ]);
  await customers.insertMany([
    { _id: customerA1, companyId: companyA, name: "Anand Stores", code: "C-001", city: "Pune" },
    { _id: customerA2, companyId: companyA, name: "Sunrise Provisions", code: "C-002", city: "Nagpur" },
    { _id: customerIdle, companyId: companyA, name: "Metro Provisions", code: "C-003", city: "Thane" },
    { _id: customerB1, companyId: companyB, name: "Kochi Mart", code: "C-001", city: "Kochi" },
  ]);

  const line = (productId: ObjectId, name: string, sku: string, quantity: number, unitPrice: number, warehouseCode: string) => ({
    productId,
    sku,
    name,
    quantity,
    unitPrice,
    warehouseId: warehouseA1,
    warehouseCode,
  });

  await orders.insertMany([
    {
      _id: new ObjectId(),
      companyId: companyA,
      orderNumber: "KO-2026-0001",
      customerId: customerA1,
      customerName: "Anand Stores",
      status: "approved",
      items: [line(productA1, "Aam Panna 1 kg", "AD-BEV-018", 2, 375, "PNQ-01")],
      total: 750,
      createdBy: admin.userId,
      createdByName: "Arjun Mehta",
      timeline: [
        { status: "draft", at: daysAgo(5), by: admin.userId, byName: "Arjun Mehta" },
        { status: "submitted", at: daysAgo(5), by: admin.userId, byName: "Arjun Mehta" },
        { status: "approved", at: daysAgo(4), by: admin.userId, byName: "Rhea Kapoor" },
      ],
      createdAt: daysAgo(5),
      updatedAt: daysAgo(4),
    },
    {
      _id: new ObjectId(),
      companyId: companyA,
      orderNumber: "KO-2026-0002",
      customerId: customerA2,
      customerName: "Sunrise Provisions",
      status: "delivered",
      items: [line(productA1, "Aam Panna 1 kg", "AD-BEV-018", 4, 375, "PNQ-01")],
      total: 1500,
      createdBy: admin.userId,
      createdByName: "Arjun Mehta",
      timeline: [{ status: "delivered", at: daysAgo(198), by: admin.userId, byName: "Sandeep Patil" }],
      createdAt: daysAgo(200),
      updatedAt: daysAgo(198),
    },
    {
      _id: new ObjectId(),
      companyId: companyA,
      orderNumber: "KO-2026-0003",
      customerId: customerA2,
      customerName: "Sunrise Provisions",
      status: "submitted",
      items: [line(productA2, "Aloe Vera Gel 250 g", "AD-PER-006", 1, 135, "PNQ-01")],
      total: 135,
      createdBy: admin.userId,
      createdByName: "Arjun Mehta",
      timeline: [{ status: "submitted", at: daysAgo(2), by: admin.userId, byName: "Arjun Mehta" }],
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
    {
      _id: new ObjectId(),
      companyId: companyB,
      orderNumber: "KO-2026-9001",
      customerId: customerB1,
      customerName: "Kochi Mart",
      status: "approved",
      items: [line(productB1, "Banana Chips 200 g", "NL-SNK-001", 3, 60, "COK-01")],
      total: 180,
      createdBy: admin.userId,
      createdByName: "Vikram Rao",
      timeline: [{ status: "approved", at: daysAgo(1), by: admin.userId, byName: "Meera Nair" }],
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
  ]);

  await movements.insertMany([
    {
      companyId: companyA,
      productId: productA1,
      productName: "Aam Panna 1 kg",
      warehouseId: warehouseA1,
      warehouseCode: "PNQ-01",
      type: "inbound",
      availableDelta: 312,
      reservedDelta: 0,
      availableAfter: 312,
      reservedAfter: 0,
      reason: "Opening stock",
      actorId: admin.userId,
      actorName: "Rhea Kapoor",
      createdAt: daysAgo(3),
    },
    {
      companyId: companyA,
      productId: productA1,
      productName: "Aam Panna 1 kg",
      warehouseId: warehouseA2,
      warehouseCode: "NSK-02",
      type: "inbound",
      availableDelta: 515,
      reservedDelta: 0,
      availableAfter: 515,
      reservedAfter: 0,
      reason: "Opening stock",
      actorId: admin.userId,
      actorName: "Rhea Kapoor",
      createdAt: daysAgo(3),
    },
  ]);
});

describe("order queries", () => {
  it("finds one order by number with its lines and timeline", async () => {
    const result = (await assistant.runQuery(admin, { name: "order_lookup", orderNumber: "ko-2026-0001" })) as {
      found: boolean;
      order: { status: string; customer: string; total: number; lines: unknown[]; timeline: unknown[] };
    };
    expect(result.found).toBe(true);
    expect(result.order.status).toBe("approved");
    expect(result.order.customer).toBe("Anand Stores");
    expect(result.order.total).toBe(750);
    expect(result.order.lines).toHaveLength(1);
    expect(result.order.timeline).toHaveLength(3);
  });

  it("keeps customer names and money away from the warehouse role", async () => {
    const result = (await assistant.runQuery(warehouseUser, { name: "order_lookup", orderNumber: "KO-2026-0001" })) as {
      order: { customer?: string; total?: number; status: string };
    };
    expect(result.order.status).toBe("approved");
    expect(result.order.customer).toBeUndefined();
    expect(result.order.total).toBeUndefined();
  });

  it("does not find another company's order", async () => {
    const result = (await assistant.runQuery(admin, { name: "order_lookup", orderNumber: "KO-2026-9001" })) as {
      found: boolean;
    };
    expect(result.found).toBe(false);
  });

  it("searches orders by status, customer and value band", async () => {
    const approved = (await assistant.runQuery(admin, { name: "orders_search", status: "approved" })) as {
      rows: { number: string }[];
    };
    expect(approved.rows.map((row) => row.number)).toEqual(["KO-2026-0001"]);

    const forSunrise = (await assistant.runQuery(admin, { name: "orders_search", customer: "sunrise", days: 365 })) as {
      rows: { number: string }[];
    };
    expect(forSunrise.rows).toHaveLength(2);

    const big = (await assistant.runQuery(admin, { name: "orders_search", days: 365, minTotal: 1000 })) as {
      rows: { number: string }[];
    };
    expect(big.rows.map((row) => row.number)).toEqual(["KO-2026-0002"]);

    const small = (await assistant.runQuery(admin, { name: "orders_search", days: 365, maxTotal: 200 })) as {
      rows: { number: string }[];
    };
    expect(small.rows.map((row) => row.number)).toEqual(["KO-2026-0003"]);
  });
});

describe("customer queries", () => {
  it("finds a customer by name or code with their value and open orders", async () => {
    const byName = (await assistant.runQuery(admin, { name: "customer_lookup", search: "anand" })) as {
      rows: { name: string; orders: number; lifetimeValue: number; openOrders: number }[];
    };
    expect(byName.rows[0]).toMatchObject({ name: "Anand Stores", orders: 1, lifetimeValue: 750, openOrders: 1 });

    const byCode = (await assistant.runQuery(admin, { name: "customer_lookup", search: "C-002" })) as {
      rows: { name: string; orders: number; lifetimeValue: number }[];
    };
    expect(byCode.rows[0]).toMatchObject({ name: "Sunrise Provisions", orders: 2, lifetimeValue: 1635 });
  });

  it("ranks customers by what they spent", async () => {
    const result = (await assistant.runQuery(admin, { name: "top_customers", days: 365, limit: 5 })) as {
      rows: { name: string; value: number }[];
    };
    expect(result.rows[0]).toMatchObject({ name: "Sunrise Provisions", value: 1635 });
    expect(result.rows.map((row) => row.name)).not.toContain("Kochi Mart");
  });

  it("finds customers who have not ordered recently", async () => {
    const result = (await assistant.runQuery(admin, { name: "inactive_customers", days: 30 })) as {
      rows: { name: string }[];
    };
    expect(result.rows.map((row) => row.name)).toEqual(["Metro Provisions"]);
  });

  it("lists customers with open orders", async () => {
    const result = (await assistant.runQuery(admin, { name: "customers_with_open_orders" })) as {
      rows: { name: string; openOrders: number }[];
    };
    expect(result.rows.map((row) => row.name).sort()).toEqual(["Anand Stores", "Sunrise Provisions"]);
  });

  it("refuses customer records for the warehouse role", async () => {
    const result = (await assistant.runQuery(warehouseUser, { name: "customer_lookup", search: "anand" })) as {
      restricted?: boolean;
      rows?: unknown[];
    };
    expect(result.restricted).toBe(true);
    expect(result.rows).toBeUndefined();
  });
});

describe("stock queries", () => {
  it("shows a product's price, category, archived state and stock in every warehouse", async () => {
    const result = (await assistant.runQuery(admin, { name: "product_lookup", search: "Aam Panna" })) as {
      rows: { price: number; category: string; archived: boolean; availableUnits: number; reservedUnits: number; onHandUnits: number; warehouses: unknown[] }[];
    };
    expect(result.rows[0]).toMatchObject({
      price: 375,
      category: "Beverages",
      archived: false,
      availableUnits: 827,
      reservedUnits: 86,
      onHandUnits: 913,
    });
    expect(result.rows[0].warehouses).toHaveLength(2);
  });

  it("finds a product when the words arrive out of order", async () => {
    const result = (await assistant.runQuery(admin, { name: "product_lookup", search: "Panna Aam" })) as {
      rows: { sku: string }[];
    };
    expect(result.rows.map((row) => row.sku)).toContain("AD-BEV-018");
  });

  it("finds a customer when the words arrive out of order", async () => {
    const result = (await assistant.runQuery(admin, { name: "customer_lookup", search: "Stores Anand" })) as {
      rows: { name: string }[];
    };
    expect(result.rows.map((row) => row.name)).toContain("Anand Stores");
  });

  it("says when a product is archived", async () => {
    const result = (await assistant.runQuery(admin, { name: "product_lookup", search: "AD-BEV-900" })) as {
      rows: { archived: boolean }[];
    };
    expect(result.rows[0].archived).toBe(true);
  });

  it("summarises every warehouse", async () => {
    const result = (await assistant.runQuery(admin, { name: "warehouse_summary" })) as {
      rows: { code: string; availableUnits: number; productsBelowReorder: number }[];
    };
    const pune = result.rows.find((row) => row.code === "PNQ-01");
    expect(pune?.availableUnits).toBe(417);
    expect(pune?.productsBelowReorder).toBe(1);
    expect(result.rows.map((row) => row.code)).not.toContain("COK-01");
  });

  it("reads the movement log by product and by warehouse", async () => {
    const forProduct = (await assistant.runQuery(admin, { name: "stock_movements", search: "Aam Panna", days: 30 })) as {
      total: number;
      rows: { warehouse: string }[];
    };
    expect(forProduct.total).toBe(2);

    const forWarehouse = (await assistant.runQuery(admin, { name: "stock_movements", warehouseCode: "NSK-02", days: 30 })) as {
      total: number;
    };
    expect(forWarehouse.total).toBe(1);
  });

  it("lists what is below reorder level and skips archived products", async () => {
    const result = (await assistant.runQuery(admin, { name: "low_stock", limit: 10 })) as {
      rows: { sku: string }[];
    };
    const skus = result.rows.map((row) => row.sku);
    expect(skus).toContain("AD-PER-006");
    expect(skus).not.toContain("AD-BEV-900");
  });
});

describe("company isolation", () => {
  it("never returns another company's rows", async () => {
    const product = (await assistant.runQuery(admin, { name: "product_lookup", search: "Banana" })) as { rows: unknown[] };
    const customer = (await assistant.runQuery(admin, { name: "customer_lookup", search: "Kochi" })) as { rows: unknown[] };
    const orders = (await assistant.runQuery(admin, { name: "orders_search", days: 365 })) as { rows: { number: string }[] };
    const movements = (await assistant.runQuery(admin, { name: "stock_movements", days: 365, limit: 20 })) as {
      rows: unknown[];
    };

    expect(product.rows).toHaveLength(0);
    expect(customer.rows).toHaveLength(0);
    expect(orders.rows.map((row) => row.number)).not.toContain("KO-2026-9001");
    expect(movements.rows).toHaveLength(2);
  });
});
