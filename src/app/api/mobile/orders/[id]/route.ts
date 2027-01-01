import { NextResponse } from "next/server";
import { fail } from "@/lib/server/http";
import { requireMobileActor } from "@/lib/server/mobile-auth";
import { getOrder } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireMobileActor(request);
    const { id } = await params;
    const order = await getOrder(actor, id);

    return NextResponse.json({
      order: {
        id: order._id.toHexString(),
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        status: order.status,
        total: order.total,
        notes: order.notes ?? null,
        createdAt: order.createdAt,
        items: order.items.map((item) => ({
          name: item.name,
          sku: item.sku,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          warehouseCode: item.warehouseCode,
        })),
        timeline: order.timeline.map((entry) => ({
          status: entry.status,
          at: entry.at,
          byName: entry.byName,
          note: entry.note ?? null,
        })),
      },
    });
  } catch (error) {
    return fail(error);
  }
}
