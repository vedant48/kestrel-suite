import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { restoreProduct } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const result = await restoreProduct(actor, id);
    return NextResponse.json({ ok: true, message: result.message });
  } catch (error) {
    return fail(error);
  }
}
