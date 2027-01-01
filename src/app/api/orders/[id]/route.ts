import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { z } from "zod";
import { getOrder, updateOrder } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const order = await getOrder(actor, id);
    return NextResponse.json({
      order: {
        ...order,
        _id: order._id.toHexString(),
        companyId: order.companyId.toHexString(),
        customerId: order.customerId.toHexString(),
        createdBy: order.createdBy.toHexString(),
        items: order.items.map((item) => ({
          ...item,
          productId: item.productId.toHexString(),
          warehouseId: item.warehouseId.toHexString(),
        })),
        timeline: order.timeline.map((entry) => ({
          ...entry,
          by: entry.by ? entry.by.toHexString() : null,
        })),
      },
    });
  } catch (error) {
    return fail(error);
  }
}

const editSchema = z.object({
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
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const body = editSchema.parse(await request.json());
    const order = await updateOrder(actor, id, body);
    return NextResponse.json({
      id: order._id.toHexString(),
      orderNumber: order.orderNumber,
      total: order.total,
      message: `${order.orderNumber} was updated.`,
    });
  } catch (error) {
    return fail(error);
  }
}
