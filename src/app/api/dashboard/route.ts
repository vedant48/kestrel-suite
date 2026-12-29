import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { getDashboard } from "@/lib/server/queries";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "dashboard.view")) throw new OrderFailure("forbidden", "Your role cannot view the dashboard.");
    return NextResponse.json(await getDashboard(actor.companyId));
  } catch (error) {
    return fail(error);
  }
}
