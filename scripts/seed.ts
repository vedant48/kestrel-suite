/**
 * Seeds two demo companies with catalogues, stock and order history.
 *
 * Run with: npm run seed
 *
 * Everything here is invented data. The script is deliberately deterministic:
 * a fixed random seed means the same numbers come out on every machine, which
 * makes screenshots and the video demo easy to reproduce.
 */
import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import type { OrderStatus, Role, TimelineEntry } from "../src/lib/types";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "kestrel";
if (!uri) {
  console.error("MONGODB_URI is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const PASSWORD = "Kestrel@2027";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20270102);
const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const money = (value: number) => Math.round(value * 100) / 100;

const CATEGORIES = [
  {
    code: "BEV",
    name: "Beverages",
    items: ["Masala Chai Blend", "Cold Brew Concentrate", "Tender Coconut Water", "Aam Panna", "Filter Coffee Decoction"],
    base: 180,
  },
  {
    code: "SNK",
    name: "Snacks",
    items: ["Roasted Makhana", "Banana Chips", "Multigrain Crackers", "Peanut Chikki", "Bhujia Sev"],
    base: 90,
  },
  {
    code: "HOM",
    name: "Home Care",
    items: ["Dishwash Gel", "Floor Cleaner", "Laundry Liquid", "Glass Cleaner", "Toilet Cleaner"],
    base: 210,
  },
  {
    code: "PER",
    name: "Personal Care",
    items: ["Neem Face Wash", "Aloe Vera Gel", "Coconut Hair Oil", "Charcoal Soap", "Sunscreen SPF 50"],
    base: 260,
  },
  {
    code: "STP",
    name: "Staples",
    items: ["Basmati Rice", "Toor Dal", "Groundnut Oil", "Rock Salt", "Whole Wheat Atta"],
    base: 340,
  },
  {
    code: "PKG",
    name: "Packaging",
    items: ["Kraft Carry Bag", "Paper Cup 200 ml", "Clamshell Box", "Stretch Wrap Roll", "Corrugated Sheet"],
    base: 120,
  },
];
const VARIANTS = [
  { label: "250 g", factor: 0.6 },
  { label: "500 g", factor: 1 },
  { label: "1 kg", factor: 1.8 },
  { label: "Pack of 6", factor: 2.4 },
  { label: "Case of 24", factor: 7.5 },
];

const STORE_NAMES = [
  "Sharma Kirana", "Green Basket", "Daily Needs Mart", "Sai Superstore", "Metro Provisions",
  "Ganesh General Store", "Family Bazaar", "City Grocers", "Anand Stores", "Freshline Retail",
  "Sri Balaji Traders", "New Age Mart", "Krishna Departmental", "Sunrise Provisions", "Corner Shop",
  "Village Haat", "Reliable Traders", "Nandini Stores", "Bharat Bazaar", "Star Needs",
  "Prakash Kirana", "Utsav Supermart", "Wellness Rack", "Ashoka Traders",
];
const CITIES = ["Pune", "Nashik", "Mumbai", "Thane", "Nagpur", "Kolhapur", "Aurangabad", "Solapur"];

const COMPANIES = [
  {
    name: "Aarambh Distributors",
    slug: "aarambh",
    prefix: "AD",
    domain: "aarambh.test",
    warehouses: [
      { name: "Pune Main", code: "PNQ-01", city: "Pune" },
      { name: "Nashik Depot", code: "NSK-02", city: "Nashik" },
    ],
    people: [
      { name: "Rhea Kapoor", role: "admin" as Role, email: "admin@aarambh.test" },
      { name: "Arjun Mehta", role: "sales" as Role, email: "sales@aarambh.test" },
      { name: "Sandeep Patil", role: "warehouse" as Role, email: "warehouse@aarambh.test" },
    ],
  },
  {
    name: "Nila Supply Co",
    slug: "nila",
    prefix: "NL",
    domain: "nila.test",
    warehouses: [
      { name: "Kochi Central", code: "COK-01", city: "Kochi" },
      { name: "Calicut Hub", code: "CLT-02", city: "Kozhikode" },
    ],
    people: [
      { name: "Meera Nair", role: "admin" as Role, email: "admin@nila.test" },
      { name: "Vikram Rao", role: "sales" as Role, email: "sales@nila.test" },
      { name: "Anita George", role: "warehouse" as Role, email: "warehouse@nila.test" },
    ],
  },
];

const STATUS_WEIGHTS: [OrderStatus, number][] = [
  ["delivered", 42],
  ["dispatched", 14],
  ["packed", 6],
  ["approved", 9],
  ["submitted", 10],
  ["draft", 6],
  ["rejected", 5],
  ["cancelled", 8],
];

function weightedStatus(): OrderStatus {
  const total = STATUS_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rand() * total;
  for (const [status, weight] of STATUS_WEIGHTS) {
    roll -= weight;
    if (roll <= 0) return status;
  }
  return "delivered";
}

const hours = (h: number) => h * 60 * 60 * 1000;

async function main() {
  const client = new MongoClient(uri!);
  await client.connect();
  const db = client.db(dbName);

  const companies = db.collection("companies");
  const users = db.collection("users");
  const warehouses = db.collection("warehouses");
  const products = db.collection("products");
  const stock = db.collection("stock");
  const movements = db.collection("stockMovements");
  const customers = db.collection("customers");
  const orders = db.collection("orders");
  const counters = db.collection("counters");

  console.log(`Seeding ${dbName} ...`);
  for (const name of [
    "companies", "users", "warehouses", "products", "stock", "stockMovements",
    "customers", "orders", "counters", "assistantUsage",
  ]) {
    await db.collection(name).deleteMany({});
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const now = Date.now();
  let totalProducts = 0;
  let totalOrders = 0;

  for (const company of COMPANIES) {
    const companyId = new ObjectId();
    await companies.insertOne({
      _id: companyId,
      name: company.name,
      slug: company.slug,
      createdAt: new Date(now - hours(24 * 400)),
    });

    const people = [];
    for (const person of company.people) {
      const _id = new ObjectId();
      people.push({ ...person, _id });
      await users.insertOne({
        _id,
        companyId,
        name: person.name,
        email: person.email,
        passwordHash,
        role: person.role,
        createdAt: new Date(now - hours(24 * 300)),
      });
    }
    const admin = people.find((p) => p.role === "admin")!;
    const salesRep = people.find((p) => p.role === "sales")!;
    const packer = people.find((p) => p.role === "warehouse")!;

    const warehouseDocs = [];
    for (const warehouse of company.warehouses) {
      const _id = new ObjectId();
      warehouseDocs.push({ ...warehouse, _id });
      await warehouses.insertOne({ _id, companyId, ...warehouse });
    }

    // Catalogue: 6 categories x 5 items x 5 variants = 150 products.
    const productDocs = [];
    for (const category of CATEGORIES) {
      let index = 0;
      for (const item of category.items) {
        for (const variant of VARIANTS) {
          index += 1;
          const _id = new ObjectId();
          const unitPrice = money(category.base * variant.factor * (0.9 + rand() * 0.35));
          productDocs.push({ _id, sku: `${company.prefix}-${category.code}-${String(index).padStart(3, "0")}`, name: `${item} ${variant.label}`, category: category.name, unitPrice });
          await products.insertOne({
            _id,
            companyId,
            sku: `${company.prefix}-${category.code}-${String(index).padStart(3, "0")}`,
            name: `${item} ${variant.label}`,
            category: category.name,
            unitPrice,
            reorderLevel: between(15, 45),
            createdAt: new Date(now - hours(24 * 380)),
          });
        }
      }
    }
    totalProducts += productDocs.length;

    const customerDocs = [];
    for (let i = 0; i < 24; i += 1) {
      const _id = new ObjectId();
      const name = `${STORE_NAMES[i % STORE_NAMES.length]}${i >= STORE_NAMES.length ? " II" : ""}`;
      customerDocs.push({ _id, name });
      await customers.insertOne({
        _id,
        companyId,
        name,
        code: `${company.prefix}-C${String(i + 1).padStart(3, "0")}`,
        city: pick(CITIES),
        contactEmail: `orders${i + 1}@${company.domain}`,
      });
    }

    // Opening stock: every product sits in both warehouses.
    const stockRows: { productId: ObjectId; warehouseId: ObjectId; available: number; reserved: number }[] = [];
    const stockKey = (p: ObjectId, w: ObjectId) => `${p.toHexString()}:${w.toHexString()}`;
    const stockMap = new Map<string, { available: number; reserved: number }>();
    const movementDocs: Record<string, unknown>[] = [];

    for (const product of productDocs) {
      for (const warehouse of warehouseDocs) {
        const opening = between(260, 900);
        stockRows.push({ productId: product._id, warehouseId: warehouse._id, available: opening, reserved: 0 });
        stockMap.set(stockKey(product._id, warehouse._id), { available: opening, reserved: 0 });
        movementDocs.push({
          companyId,
          productId: product._id,
          productName: product.name,
          warehouseId: warehouse._id,
          warehouseCode: warehouse.code,
          type: "inbound",
          availableDelta: opening,
          reservedDelta: 0,
          availableAfter: opening,
          reservedAfter: 0,
          reason: "Opening stock",
          actorId: admin._id,
          actorName: admin.name,
          createdAt: new Date(now - hours(24 * 370)),
        });
      }
    }
    await stock.insertMany(
      stockRows.map((row) => ({ ...row, companyId, updatedAt: new Date(now - hours(24 * 370)) })),
    );

    // Order history over the last 150 days.
    const orderDocs = [];
    const plan = [];
    for (let i = 0; i < 1100; i += 1) {
      const createdAt = new Date(now - between(1, 150) * 24 * hours(1) - between(0, 20) * hours(1));
      plan.push({ createdAt, status: weightedStatus() });
    }
    plan.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    let seq = 0;
    for (const slot of plan) {
      seq += 1;
      const lineCount = between(1, 4);
      const items = [];
      const used = new Set<string>();
      for (let l = 0; l < lineCount; l += 1) {
        const product = pick(productDocs);
        if (used.has(product._id.toHexString())) continue;
        used.add(product._id.toHexString());
        const warehouse = pick(warehouseDocs);
        items.push({
          productId: product._id,
          sku: product.sku,
          name: product.name,
          quantity: between(4, 32),
          unitPrice: product.unitPrice,
          warehouseId: warehouse._id,
          warehouseCode: warehouse.code,
        });
      }
      if (!items.length) continue;

      const needsReserve = ["approved", "packed", "dispatched", "delivered"].includes(slot.status);
      const needsDispatch = ["dispatched", "delivered"].includes(slot.status);

      if (needsReserve) {
        // Keep the shelf from going negative: restock first if this order would
        // take the last units, exactly like a real inbound delivery.
        for (const item of items) {
          const key = stockKey(item.productId, item.warehouseId);
          const row = stockMap.get(key)!;
          if (row.available < item.quantity) {
            const topUp = Math.max(200, item.quantity * 3);
            row.available += topUp;
            movementDocs.push({
              companyId,
              productId: item.productId,
              productName: item.name,
              warehouseId: item.warehouseId,
              warehouseCode: item.warehouseCode,
              type: "inbound",
              availableDelta: topUp,
              reservedDelta: 0,
              availableAfter: row.available,
              reservedAfter: row.reserved,
              reason: "Stock received from supplier",
              actorId: packer._id,
              actorName: packer.name,
              createdAt: new Date(slot.createdAt.getTime() - hours(6)),
            });
          }
          row.available -= item.quantity;
          row.reserved += item.quantity;
          movementDocs.push({
            companyId,
            productId: item.productId,
            productName: item.name,
            warehouseId: item.warehouseId,
            warehouseCode: item.warehouseCode,
            type: "reserve",
            availableDelta: -item.quantity,
            reservedDelta: item.quantity,
            availableAfter: row.available,
            reservedAfter: row.reserved,
            reason: `Order reserved`,
            actorId: admin._id,
            actorName: admin.name,
            createdAt: new Date(slot.createdAt.getTime() + hours(3)),
          });
        }
      }
      if (needsDispatch) {
        for (const item of items) {
          const row = stockMap.get(stockKey(item.productId, item.warehouseId))!;
          row.reserved -= item.quantity;
          movementDocs.push({
            companyId,
            productId: item.productId,
            productName: item.name,
            warehouseId: item.warehouseId,
            warehouseCode: item.warehouseCode,
            type: "dispatch",
            availableDelta: 0,
            reservedDelta: -item.quantity,
            availableAfter: row.available,
            reservedAfter: row.reserved,
            reason: `Order dispatched`,
            actorId: packer._id,
            actorName: packer.name,
            createdAt: new Date(slot.createdAt.getTime() + hours(30)),
          });
        }
      }

      const timeline: TimelineEntry[] = [
        { status: "draft", at: slot.createdAt, by: salesRep._id, byName: salesRep.name },
      ];
      const at = (h: number) => new Date(slot.createdAt.getTime() + hours(h));
      if (slot.status !== "draft") {
        timeline.push({ status: "submitted", at: at(1), by: salesRep._id, byName: salesRep.name });
      }
      if (["approved", "packed", "dispatched", "delivered"].includes(slot.status)) {
        timeline.push({ status: "approved", at: at(3), by: admin._id, byName: admin.name });
      }
      if (slot.status === "rejected") {
        timeline.push({ status: "rejected", at: at(4), by: admin._id, byName: admin.name, note: "Credit limit exceeded" });
      }
      if (["packed", "dispatched", "delivered"].includes(slot.status)) {
        timeline.push({ status: "packed", at: at(20), by: packer._id, byName: packer.name });
      }
      if (["dispatched", "delivered"].includes(slot.status)) {
        timeline.push({ status: "dispatched", at: at(30), by: packer._id, byName: packer.name });
      }
      if (slot.status === "delivered") {
        timeline.push({ status: "delivered", at: at(54), by: packer._id, byName: packer.name });
      }
      if (slot.status === "cancelled") {
        timeline.push({ status: "cancelled", at: at(6), by: admin._id, byName: admin.name, note: "Store asked to hold" });
      }

      const customer = pick(customerDocs);
      const total = money(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
      const orderNumber = `KO-${slot.createdAt.getFullYear()}-${String(seq).padStart(4, "0")}`;

      orderDocs.push({
        _id: new ObjectId(),
        companyId,
        orderNumber,
        customerId: customer._id,
        customerName: customer.name,
        status: slot.status,
        items,
        total,
        createdBy: salesRep._id,
        createdByName: salesRep.name,
        timeline,
        createdAt: slot.createdAt,
        updatedAt: timeline[timeline.length - 1].at,
      });

      for (const movement of movementDocs) {
        if (typeof movement.reason === "string" && movement.reason === "Order reserved") {
          (movement as Record<string, unknown>).orderNumber = orderNumber;
        }
      }
    }

    await orders.insertMany(orderDocs);
    totalOrders += orderDocs.length;

    // A dozen products sit below their reorder level so the dashboard has
    // something real to flag.
    const lowStockPicks = productDocs.slice(0, 12);
    for (const product of lowStockPicks) {
      const warehouse = warehouseDocs[0];
      const row = stockMap.get(stockKey(product._id, warehouse._id))!;
      const target = between(0, 9);
      const delta = target - row.available;
      if (delta === 0) continue;
      row.available = target;
      movementDocs.push({
        companyId,
        productId: product._id,
        productName: product.name,
        warehouseId: warehouse._id,
        warehouseCode: warehouse.code,
        type: "adjustment",
        availableDelta: delta,
        reservedDelta: 0,
        availableAfter: row.available,
        reservedAfter: row.reserved,
        reason: "Cycle count correction",
        actorId: packer._id,
        actorName: packer.name,
        createdAt: new Date(now - hours(30)),
      });
    }

    // Write the final numbers back and flush movements in chunks.
    const stockUpdates = stockRows.map((row) => {
      const current = stockMap.get(stockKey(row.productId, row.warehouseId))!;
      return {
        updateOne: {
          filter: { companyId, productId: row.productId, warehouseId: row.warehouseId },
          update: { $set: { available: current.available, reserved: current.reserved, updatedAt: new Date() } },
        },
      };
    });
    await stock.bulkWrite(stockUpdates);

    for (let i = 0; i < movementDocs.length; i += 2000) {
      await movements.insertMany(movementDocs.slice(i, i + 2000));
    }

    await counters.insertOne({ _id: `order:${companyId.toHexString()}:${new Date().getFullYear()}` as unknown as ObjectId, seq });

    console.log(
      `  ${company.name}: ${productDocs.length} products, ${orderDocs.length} orders, ${movementDocs.length} stock movements`,
    );
  }

  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("products").createIndex({ companyId: 1, sku: 1 }, { unique: true });
  await db.collection("stock").createIndex({ companyId: 1, productId: 1, warehouseId: 1 }, { unique: true });
  await db.collection("orders").createIndex({ companyId: 1, orderNumber: 1 }, { unique: true });

  console.log(`Done. ${totalProducts} products and ${totalOrders} orders.`);
  console.log(`Login for every account: ${PASSWORD}`);
  for (const company of COMPANIES) {
    for (const person of company.people) console.log(`  ${person.role.padEnd(9)} ${person.email}`);
  }
  await client.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
