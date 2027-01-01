import { ObjectId } from "mongodb";
import { collections, getClient } from "./db";
import { can } from "../permissions";
import { OrderFailure } from "./orders";
import type { Actor } from "../types";

/**
 * Adding to the catalogue.
 *
 * A product is never just a row in `products`: the warehouse floor needs a stock
 * row for every warehouse from the first second, otherwise the product exists
 * but cannot be ordered, and the opening quantities need a movement so the
 * history starts with the truth instead of a number that appeared from nowhere.
 * All of that goes in one transaction.
 */
export interface CreateProductInput {
  name: string;
  sku: string;
  category: string;
  unitPrice: number;
  reorderLevel: number;
  openingStock?: { warehouseId: string; quantity: number }[];
}

export async function createProduct(actor: Actor, input: CreateProductInput) {
  if (!can(actor.role, "products.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can add products.");
  }

  const sku = input.sku.trim().toUpperCase();
  const { products, stock, warehouses, movements } = await collections();

  const existing = await products.findOne({ companyId: actor.companyId, sku });
  if (existing) {
    throw new OrderFailure("invalid_input", `SKU ${sku} is already used by ${existing.name}.`);
  }

  const warehouseRows = await warehouses.find({ companyId: actor.companyId }).sort({ code: 1 }).toArray();
  if (!warehouseRows.length) throw new OrderFailure("invalid_input", "Add a warehouse before products.");

  const opening = new Map<string, number>();
  for (const row of input.openingStock ?? []) {
    if (!warehouseRows.some((warehouse) => warehouse._id.toHexString() === row.warehouseId)) {
      throw new OrderFailure("invalid_input", "That warehouse is not in your company.");
    }
    if (!Number.isInteger(row.quantity) || row.quantity < 0) {
      throw new OrderFailure("invalid_input", "Opening stock must be a whole number, zero or more.");
    }
    if (row.quantity > 0) opening.set(row.warehouseId, row.quantity);
  }

  const productId = new ObjectId();
  const name = input.name.trim();
  const now = new Date();
  const session = getClient().startSession();

  try {
    await session.withTransaction(async () => {
      await products.insertOne(
        {
          _id: productId,
          companyId: actor.companyId,
          sku,
          name,
          category: input.category.trim(),
          unitPrice: input.unitPrice,
          reorderLevel: input.reorderLevel,
          createdAt: now,
        },
        { session },
      );

      for (const warehouse of warehouseRows) {
        const quantity = opening.get(warehouse._id.toHexString()) ?? 0;

        await stock.insertOne(
          {
            companyId: actor.companyId,
            productId,
            warehouseId: warehouse._id,
            available: quantity,
            reserved: 0,
            updatedAt: now,
          },
          { session },
        );

        if (quantity > 0) {
          await movements.insertOne(
            {
              companyId: actor.companyId,
              productId,
              productName: name,
              warehouseId: warehouse._id,
              warehouseCode: warehouse.code,
              type: "inbound",
              availableDelta: quantity,
              reservedDelta: 0,
              availableAfter: quantity,
              reservedAfter: 0,
              reason: "Opening stock",
              actorId: actor.userId,
              actorName: actor.name,
              createdAt: now,
            },
            { session },
          );
        }
      }
    });
  } finally {
    await session.endSession();
  }

  return { id: productId, sku, name };
}

export interface CreateCustomerInput {
  name: string;
  city?: string;
  contactPhone?: string;
  contactEmail?: string;
}

/** Customer codes are sequential per company, the way a shopkeeper would number them. */
async function nextCustomerCode(companyId: ObjectId): Promise<string> {
  const { customers } = await collections();
  const rows = await customers.find({ companyId }, { projection: { code: 1 } }).toArray();
  let highest = 0;
  for (const row of rows) {
    const match = /^C-(\d+)$/.exec(row.code ?? "");
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `C-${String(highest + 1).padStart(3, "0")}`;
}

export async function createCustomer(actor: Actor, input: CreateCustomerInput) {
  if (!can(actor.role, "customers.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can add customers.");
  }

  const name = input.name.trim();
  if (name.length < 2) throw new OrderFailure("invalid_input", "Give the store a name.");

  const { customers } = await collections();
  const duplicate = await customers.findOne({ companyId: actor.companyId, name });
  if (duplicate) {
    throw new OrderFailure("invalid_input", `${duplicate.name} is already in your customer list.`);
  }

  const _id = new ObjectId();
  const city = input.city?.trim();
  const contactPhone = input.contactPhone?.trim();
  const contactEmail = input.contactEmail?.trim();

  // Optional fields are left out entirely rather than stored as null, so a
  // customer with only a name really only has a name.
  await customers.insertOne({
    _id,
    companyId: actor.companyId,
    name,
    code: await nextCustomerCode(actor.companyId),
    ...(city ? { city } : {}),
    ...(contactPhone ? { contactPhone } : {}),
    ...(contactEmail ? { contactEmail } : {}),
  });

  return { id: _id, name };
}

export interface UpdateProductInput {
  name?: string;
  sku?: string;
  category?: string;
  unitPrice?: number;
  reorderLevel?: number;
}

export async function updateProduct(actor: Actor, productId: string, input: UpdateProductInput) {
  if (!can(actor.role, "products.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can edit products.");
  }
  if (!ObjectId.isValid(productId)) throw new OrderFailure("not_found", "Product not found.");

  const { products } = await collections();
  const product = await products.findOne({ _id: new ObjectId(productId), companyId: actor.companyId });
  if (!product) throw new OrderFailure("not_found", "Product not found.");

  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.category !== undefined) patch.category = input.category.trim();
  if (input.unitPrice !== undefined) patch.unitPrice = input.unitPrice;
  if (input.reorderLevel !== undefined) patch.reorderLevel = input.reorderLevel;

  if (input.sku !== undefined) {
    const sku = input.sku.trim().toUpperCase();
    if (sku !== product.sku) {
      const clash = await products.findOne({ companyId: actor.companyId, sku });
      if (clash) throw new OrderFailure("invalid_input", `SKU ${sku} is already used by ${clash.name}.`);
      patch.sku = sku;
    }
  }

  if (!Object.keys(patch).length) throw new OrderFailure("invalid_input", "Nothing to change.");

  await products.updateOne({ _id: product._id, companyId: actor.companyId }, { $set: patch });
  return { id: product._id, message: `${String(patch.name ?? product.name)} was updated.` };
}

/**
 * Deleting a product is only safe while it has no history. The moment it has
 * movements, an old order or an old movement would point at nothing, so it is
 * archived instead and the caller is told which of the two happened.
 */
export async function deleteProduct(actor: Actor, productId: string) {
  if (!can(actor.role, "products.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can delete products.");
  }
  if (!ObjectId.isValid(productId)) throw new OrderFailure("not_found", "Product not found.");

  const { products, stock, movements } = await collections();
  const product = await products.findOne({ _id: new ObjectId(productId), companyId: actor.companyId });
  if (!product) throw new OrderFailure("not_found", "Product not found.");

  const movementCount = await movements.countDocuments({
    companyId: actor.companyId,
    productId: product._id,
  });

  if (movementCount > 0) {
    await products.updateOne(
      { _id: product._id, companyId: actor.companyId },
      { $set: { archived: true, archivedAt: new Date() } },
    );
    return {
      archived: true,
      message: `${product.name} has ${movementCount} stock movement${movementCount === 1 ? "" : "s"}, so it was archived instead of deleted.`,
    };
  }

  const session = getClient().startSession();
  try {
    await session.withTransaction(async () => {
      await stock.deleteMany({ companyId: actor.companyId, productId: product._id }, { session });
      await products.deleteOne({ _id: product._id, companyId: actor.companyId }, { session });
    });
  } finally {
    await session.endSession();
  }

  return { archived: false, message: `${product.name} was deleted.` };
}

/** Putting an archived product back into the catalogue. Stock and history are untouched. */
export async function restoreProduct(actor: Actor, productId: string) {
  if (!can(actor.role, "products.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can restore products.");
  }
  if (!ObjectId.isValid(productId)) throw new OrderFailure("not_found", "Product not found.");

  const { products } = await collections();
  const product = await products.findOne({ _id: new ObjectId(productId), companyId: actor.companyId });
  if (!product) throw new OrderFailure("not_found", "Product not found.");
  if (!product.archived) {
    throw new OrderFailure("invalid_input", `${product.name} is already in the catalogue.`);
  }

  await products.updateOne(
    { _id: product._id, companyId: actor.companyId },
    { $set: { archived: false }, $unset: { archivedAt: "" } },
  );

  return { id: product._id, message: `${product.name} is back in the catalogue.` };
}

export interface UpdateCustomerInput {
  name?: string;
  city?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export async function updateCustomer(actor: Actor, customerId: string, input: UpdateCustomerInput) {
  if (!can(actor.role, "customers.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can edit customers.");
  }
  if (!ObjectId.isValid(customerId)) throw new OrderFailure("not_found", "Customer not found.");

  const { customers } = await collections();
  const customer = await customers.findOne({ _id: new ObjectId(customerId), companyId: actor.companyId });
  if (!customer) throw new OrderFailure("not_found", "Customer not found.");

  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length < 2) throw new OrderFailure("invalid_input", "Give the store a name.");
    if (name !== customer.name) {
      const clash = await customers.findOne({ companyId: actor.companyId, name });
      if (clash) throw new OrderFailure("invalid_input", `${clash.name} is already in your customer list.`);
      patch.name = name;
    }
  }
  if (input.city !== undefined) patch.city = input.city.trim() || undefined;
  if (input.contactPhone !== undefined) patch.contactPhone = input.contactPhone.trim() || undefined;
  if (input.contactEmail !== undefined) patch.contactEmail = input.contactEmail.trim() || undefined;

  if (!Object.keys(patch).length) throw new OrderFailure("invalid_input", "Nothing to change.");

  await customers.updateOne({ _id: customer._id, companyId: actor.companyId }, { $set: patch });
  return { id: customer._id, message: `${String(patch.name ?? customer.name)} was updated.` };
}

/** A customer with orders stays: those orders are the record of what was sold to whom. */
export async function deleteCustomer(actor: Actor, customerId: string) {
  if (!can(actor.role, "customers.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can delete customers.");
  }
  if (!ObjectId.isValid(customerId)) throw new OrderFailure("not_found", "Customer not found.");

  const { customers, orders } = await collections();
  const customer = await customers.findOne({ _id: new ObjectId(customerId), companyId: actor.companyId });
  if (!customer) throw new OrderFailure("not_found", "Customer not found.");

  const orderCount = await orders.countDocuments({
    companyId: actor.companyId,
    customerId: customer._id,
  });
  if (orderCount > 0) {
    throw new OrderFailure(
      "invalid_state",
      `${customer.name} has ${orderCount} order${orderCount === 1 ? "" : "s"}, so it cannot be deleted.`,
    );
  }

  await customers.deleteOne({ _id: customer._id, companyId: actor.companyId });
  return { message: `${customer.name} was deleted.` };
}
