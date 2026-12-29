import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { getOrder } from "@/lib/server/orders";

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
