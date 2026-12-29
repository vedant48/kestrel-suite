import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import {
  approveOrder,
  cancelOrder,
  deliverOrder,
  dispatchOrder,
  OrderFailure,
  packOrder,
  rejectOrder,
  submitOrder,
} from "@/lib/server/orders";

export const dynamic = "force-dynamic";

const actions = {
  submit: submitOrder,
  approve: approveOrder,
  reject: rejectOrder,
  pack: packOrder,
  dispatch: dispatchOrder,
  deliver: deliverOrder,
  cancel: cancelOrder,
} as const;

type ActionName = keyof typeof actions;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  try {
    const actor = await requireActor();
    const { id, action } = await params;
    if (!(action in actions)) throw new OrderFailure("not_found", `Unknown action "${action}".`);

    const result = await actions[action as ActionName](actor, id);
    return NextResponse.json({
      status: result.order.status,
      changed: result.changed,
      orderNumber: result.order.orderNumber,
      message: result.changed
        ? `${result.order.orderNumber} is now ${result.order.status}.`
        : `${result.order.orderNumber} was already ${result.order.status}.`,
    });
  } catch (error) {
    return fail(error);
  }
}
