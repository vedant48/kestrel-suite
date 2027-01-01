import { MongoClient, type Db } from "mongodb";
import type {
  AssistantUsage,
  CompanyAiSettings,
  Company,
  Customer,
  Order,
  Product,
  StockDoc,
  StockMovement,
  User,
  Warehouse,
} from "../types";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "kestrel";

if (!uri) {
  throw new Error("MONGODB_URI is not set. Copy .env.example to .env and fill it in.");
}

// Next reloads modules in development, so the client lives on globalThis and is
// created once per process instead of once per reload.
const globalForDb = globalThis as unknown as {
  kestrelClient?: MongoClient;
  kestrelIndexes?: Promise<void>;
};

export function getClient(): MongoClient {
  if (!globalForDb.kestrelClient) {
    globalForDb.kestrelClient = new MongoClient(uri!, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
  }
  return globalForDb.kestrelClient;
}

export async function getDb(): Promise<Db> {
  const client = getClient();
  await client.connect();
  return client.db(dbName);
}

export async function ensureIndexes(): Promise<void> {
  if (!globalForDb.kestrelIndexes) {
    globalForDb.kestrelIndexes = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection("users").createIndex({ email: 1 }, { unique: true }),
        db.collection("users").createIndex({ companyId: 1, role: 1 }),
        db.collection("warehouses").createIndex({ companyId: 1, code: 1 }, { unique: true }),
        db.collection("products").createIndex({ companyId: 1, sku: 1 }, { unique: true }),
        db.collection("products").createIndex({ companyId: 1, name: 1 }),
        db.collection("products").createIndex({ companyId: 1, category: 1 }),
        db
          .collection("stock")
          .createIndex({ companyId: 1, productId: 1, warehouseId: 1 }, { unique: true }),
        db.collection("stock").createIndex({ companyId: 1, available: 1 }),
        db
          .collection("stockMovements")
          .createIndex({ companyId: 1, createdAt: -1 })
          .catch(() => undefined),
        db.collection("stockMovements").createIndex({ companyId: 1, productId: 1, createdAt: -1 }),
        db.collection("stockMovements").createIndex({ companyId: 1, orderId: 1 }),
        db.collection("customers").createIndex({ companyId: 1, name: 1 }),
        db.collection("orders").createIndex({ companyId: 1, createdAt: -1 }),
        db.collection("orders").createIndex({ companyId: 1, status: 1, createdAt: -1 }),
        db.collection("orders").createIndex({ companyId: 1, customerId: 1 }),
        db.collection("orders").createIndex({ companyId: 1, orderNumber: 1 }, { unique: true }),
        db.collection("assistantUsage").createIndex({ companyId: 1, createdAt: -1 }),
        db.collection("companyAiSettings").createIndex({ companyId: 1 }, { unique: true }),
      ]);
    })().catch((error) => {
      globalForDb.kestrelIndexes = undefined;
      throw error;
    });
  }
  return globalForDb.kestrelIndexes;
}

export async function collections() {
  const db = await getDb();
  return {
    companies: db.collection<Company>("companies"),
    users: db.collection<User>("users"),
    warehouses: db.collection<Warehouse>("warehouses"),
    products: db.collection<Product>("products"),
    stock: db.collection<StockDoc>("stock"),
    movements: db.collection<StockMovement>("stockMovements"),
    customers: db.collection<Customer>("customers"),
    orders: db.collection<Order>("orders"),
    counters: db.collection<{ _id: string; seq: number }>("counters"),
    assistantUsage: db.collection<AssistantUsage>("assistantUsage"),
    companyAiSettings: db.collection<CompanyAiSettings>("companyAiSettings"),
  };
}
