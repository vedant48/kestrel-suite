import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { listOrders, pageParams } from "@/lib/server/queries";
import { createOrder, OrderFailure } from "@/lib/server/orders";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "orders.view")) throw new OrderFailure("forbidden", "Your role cannot view orders.");
    const url = new URL(request.url);
    const { page, pageSize, skip } = pageParams(url.searchParams, 20);
    const result = await listOrders(actor.companyId, {
      status: url.searchParams.get("status") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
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
  customerId: z.string(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        warehouseId: z.string(),
        quantity: z.number().int().positive().max(100000),
      }),
    )
    .min(1)
    .max(30),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(["draft", "submitted"]).default("draft"),
});

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "orders.create")) {
      throw new OrderFailure("forbidden", "Your role cannot create orders.");
    }
    const body = createSchema.parse(await request.json());
    const order = await createOrder(actor, body);
    return NextResponse.json({ id: order._id.toHexString(), orderNumber: order.orderNumber }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
