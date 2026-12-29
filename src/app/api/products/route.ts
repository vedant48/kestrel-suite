import { NextResponse } from "next/server";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { listProducts, pageParams } from "@/lib/server/queries";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "products.view")) throw new OrderFailure("forbidden", "Your role cannot view products.");
    const url = new URL(request.url);
    const { page, pageSize, skip } = pageParams(url.searchParams, 20);
    const result = await listProducts(actor.companyId, {
      search: url.searchParams.get("search") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      page,
      pageSize,
      skip,
    });
    return NextResponse.json(result);
  } catch (error) {
    return fail(error);
  }
}

const createSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  unitPrice: z.number().min(0).max(1000000),
  reorderLevel: z.number().int().min(0).max(100000),
  openingStock: z.number().int().min(0).max(1000000).default(0),
});

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "products.manage")) {
      throw new OrderFailure("forbidden", "Only an admin can add products.");
    }
    const body = createSchema.parse(await request.json());
    const { products, stock, warehouses, movements } = await collections();

    const existing = await products.findOne({ companyId: actor.companyId, sku: body.sku.toUpperCase() });
    if (existing) throw new OrderFailure("invalid_input", `SKU ${body.sku} already exists.`);

    const productId = new ObjectId();
    const warehouseRows = await warehouses.find({ companyId: actor.companyId }).toArray();
    if (!warehouseRows.length) throw new OrderFailure("invalid_input", "Add a warehouse before products.");

    await products.insertOne({
      _id: productId,
      companyId: actor.companyId,
      sku: body.sku.toUpperCase(),
      name: body.name,
      category: body.category,
      unitPrice: body.unitPrice,
      reorderLevel: body.reorderLevel,
      createdAt: new Date(),
    });

    for (const warehouse of warehouseRows) {
      await stock.insertOne({
        companyId: actor.companyId,
        productId,
        warehouseId: warehouse._id,
        available: body.openingStock,
        reserved: 0,
        updatedAt: new Date(),
      });
      if (body.openingStock > 0) {
        await movements.insertOne({
          companyId: actor.companyId,
          productId,
          productName: body.name,
          warehouseId: warehouse._id,
          warehouseCode: warehouse.code,
          type: "inbound",
          availableDelta: body.openingStock,
          reservedDelta: 0,
          availableAfter: body.openingStock,
          reservedAfter: 0,
          reason: "Opening stock",
          actorId: actor.userId,
          actorName: actor.name,
          createdAt: new Date(),
        });
      }
    }

    return NextResponse.json({ id: productId.toHexString() }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
