import { NextResponse } from "next/server";
import { fail } from "@/lib/server/http";
import { requireMobileActor } from "@/lib/server/mobile-auth";
import { dispatchOrder, OrderFailure, packOrder } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

/**
 * The phone can only do these two things, and both are the same functions the
 * web app calls, so the status rule, the stock transaction and the error text
 * cannot drift between the two.
 */
const actions = {
  pack: packOrder,
  dispatch: dispatchOrder,
} as const;

type ActionName = keyof typeof actions;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  try {
    const actor = await requireMobileActor(request);
    const { id, action } = await params;
    if (!(action in actions)) throw new OrderFailure("not_found", `This app cannot "${action}" an order.`);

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
