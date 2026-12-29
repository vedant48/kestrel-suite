import { NextResponse } from "next/server";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { collections, getClient } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";
import { adjustStock } from "@/lib/server/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "stock.view")) throw new OrderFailure("forbidden", "Your role cannot view stock.");
    const url = new URL(request.url);
    const warehouseId = url.searchParams.get("warehouseId");
    const filter: Record<string, unknown> = { companyId: actor.companyId };
    if (warehouseId && ObjectId.isValid(warehouseId)) filter.warehouseId = new ObjectId(warehouseId);

    const { stock, products, warehouses } = await collections();
    const [rows, productRows, warehouseRows] = await Promise.all([
      stock.find(filter).toArray(),
      products.find({ companyId: actor.companyId }).toArray(),
      warehouses.find({ companyId: actor.companyId }).toArray(),
    ]);
    const productById = new Map(productRows.map((row) => [row._id.toHexString(), row]));
    const warehouseById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row]));

    return NextResponse.json({
      rows: rows.map((row) => ({
        productId: row.productId.toHexString(),
        sku: productById.get(row.productId.toHexString())?.sku ?? "",
        name: productById.get(row.productId.toHexString())?.name ?? "",
        reorderLevel: productById.get(row.productId.toHexString())?.reorderLevel ?? 0,
        warehouseId: row.warehouseId.toHexString(),
        warehouseCode: warehouseById.get(row.warehouseId.toHexString())?.code ?? "",
        available: row.available,
        reserved: row.reserved,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

const adjustSchema = z.object({
  productId: z.string(),
  warehouseId: z.string(),
  delta: z.number().int().refine((value) => value !== 0, "Enter a quantity other than zero."),
  reason: z.string().trim().min(3).max(200),
});

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "stock.adjust")) throw new OrderFailure("forbidden", "Your role cannot change stock.");
    const body = adjustSchema.parse(await request.json());
    if (!ObjectId.isValid(body.productId) || !ObjectId.isValid(body.warehouseId)) {
      throw new OrderFailure("invalid_input", "Unknown product or warehouse.");
    }

    const { products, stock, warehouses } = await collections();
    const product = await products.findOne({ _id: new ObjectId(body.productId), companyId: actor.companyId });
    if (!product) throw new OrderFailure("not_found", "Product not found.");
    const warehouse = await warehouses.findOne({
      _id: new ObjectId(body.warehouseId),
      companyId: actor.companyId,
    });
    if (!warehouse) throw new OrderFailure("not_found", "Warehouse not found.");
    const row = await stock.findOne({
      companyId: actor.companyId,
      productId: product._id,
      warehouseId: warehouse._id,
    });
    if (!row) throw new OrderFailure("not_found", "This product is not stocked in that warehouse.");

    const session = getClient().startSession();
    try {
      await session.withTransaction(async () => {
        await adjustStock(
          session,
          {
            productId: product._id,
            sku: product.sku,
            name: product.name,
            quantity: 0,
            unitPrice: product.unitPrice,
            warehouseId: warehouse._id,
            warehouseCode: warehouse.code,
          },
          body.delta,
          body.delta > 0 ? "inbound" : "adjustment",
          {
            companyId: actor.companyId,
            actorId: actor.userId,
            actorName: actor.name,
            reason: body.reason,
          },
        );
      });
    } finally {
      await session.endSession();
    }

    const after = await stock.findOne({
      companyId: actor.companyId,
      productId: product._id,
      warehouseId: warehouse._id,
    });
    return NextResponse.json({ available: after?.available ?? 0, reserved: after?.reserved ?? 0 });
  } catch (error) {
    return fail(error);
  }
}
