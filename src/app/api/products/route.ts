import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { listProducts, pageParams } from "@/lib/server/queries";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";
import { createProduct } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "products.view")) throw new OrderFailure("forbidden", "Your role cannot view products.");
    const url = new URL(request.url);
    const { page, pageSize, skip } = pageParams(url.searchParams, 20);
    const archivedParam = url.searchParams.get("archived");
    const result = await listProducts(actor.companyId, {
      search: url.searchParams.get("search") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      archived: archivedParam === "only" || archivedParam === "all" ? archivedParam : undefined,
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
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().min(2).max(40),
  category: z.string().trim().min(2).max(60),
  unitPrice: z.number().min(0).max(1000000),
  reorderLevel: z.number().int().min(0).max(100000),
  openingStock: z
    .array(
      z.object({
        warehouseId: z.string(),
        quantity: z.number().int().min(0).max(1000000),
      }),
    )
    .max(20)
    .optional(),
});

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const body = createSchema.parse(await request.json());
    const product = await createProduct(actor, body);
    return NextResponse.json({ id: product.id.toHexString(), sku: product.sku }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
