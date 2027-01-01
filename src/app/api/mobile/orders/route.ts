import { NextResponse } from "next/server";
import { collections } from "@/lib/server/db";
import { fail } from "@/lib/server/http";
import { requireMobileActor } from "@/lib/server/mobile-auth";
import type { OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The packing queue: approved orders to pack, then packed ones to send out. */
const QUEUE: OrderStatus[] = ["approved", "packed"];

export async function GET(request: Request) {
  try {
    const actor = await requireMobileActor(request);
    const { orders } = await collections();

    // Oldest first: the floor works through the queue in the order it arrived.
    const rows = await orders
      .find({ companyId: actor.companyId, status: { $in: QUEUE } })
      .sort({ createdAt: 1 })
      .limit(100)
      .toArray();

    return NextResponse.json({
      rows: rows.map((order) => ({
        id: order._id.toHexString(),
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        status: order.status,
        total: order.total,
        units: order.items.reduce((sum, item) => sum + item.quantity, 0),
        lines: order.items.length,
        warehouses: Array.from(new Set(order.items.map((item) => item.warehouseCode))),
        createdAt: order.createdAt,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}
