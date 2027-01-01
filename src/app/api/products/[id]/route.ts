import { NextResponse } from "next/server";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";
import { deleteProduct, updateProduct } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "products.view")) throw new OrderFailure("forbidden", "Your role cannot view products.");
    const { id } = await params;
    if (!ObjectId.isValid(id)) throw new OrderFailure("not_found", "Product not found.");

    const { products, stock, warehouses, movements } = await collections();
    const product = await products.findOne({ _id: new ObjectId(id), companyId: actor.companyId });
    if (!product) throw new OrderFailure("not_found", "Product not found.");

    const [stockRows, warehouseRows, history] = await Promise.all([
      stock.find({ companyId: actor.companyId, productId: product._id }).toArray(),
      warehouses.find({ companyId: actor.companyId }).toArray(),
      movements
        .find({ companyId: actor.companyId, productId: product._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
    ]);
    const byId = new Map(warehouseRows.map((row) => [row._id.toHexString(), row]));

    return NextResponse.json({
      product: {
        _id: product._id.toHexString(),
        sku: product.sku,
        name: product.name,
        category: product.category,
        unitPrice: product.unitPrice,
        reorderLevel: product.reorderLevel,
      },
      stock: stockRows.map((row) => ({
        warehouseId: row.warehouseId.toHexString(),
        warehouseName: byId.get(row.warehouseId.toHexString())?.name ?? "",
        warehouseCode: byId.get(row.warehouseId.toHexString())?.code ?? "",
        available: row.available,
        reserved: row.reserved,
      })),
      movements: history.map((row) => ({
        _id: row._id?.toHexString(),
        type: row.type,
        availableDelta: row.availableDelta,
        reservedDelta: row.reservedDelta,
        availableAfter: row.availableAfter,
        reservedAfter: row.reservedAfter,
        reason: row.reason,
        orderNumber: row.orderNumber ?? null,
        actorName: row.actorName,
        warehouseCode: row.warehouseCode,
        createdAt: row.createdAt,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  sku: z.string().trim().min(2).max(40).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  unitPrice: z.number().min(0).max(1000000).optional(),
  reorderLevel: z.number().int().min(0).max(100000).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const result = await updateProduct(actor, id, body);
    return NextResponse.json({ ok: true, message: result.message });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const result = await deleteProduct(actor, id);
    return NextResponse.json(result);
  } catch (error) {
    return fail(error);
  }
}
