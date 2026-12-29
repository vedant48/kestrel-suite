import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { listMovements, pageParams } from "@/lib/server/queries";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "stock.view")) throw new OrderFailure("forbidden", "Your role cannot view stock.");
    const url = new URL(request.url);
    const { page, pageSize, skip } = pageParams(url.searchParams, 25);
    const result = await listMovements(actor.companyId, {
      productId: url.searchParams.get("productId") ?? undefined,
      warehouseId: url.searchParams.get("warehouseId") ?? undefined,
      type: url.searchParams.get("type") ?? undefined,
      page,
      pageSize,
      skip,
    });
    return NextResponse.json(result);
  } catch (error) {
    return fail(error);
  }
}
