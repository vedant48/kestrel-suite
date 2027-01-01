import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { deleteCustomer, updateCustomer } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().max(80).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  contactEmail: z.string().trim().max(160).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const result = await updateCustomer(actor, id, body);
    return NextResponse.json({ ok: true, message: result.message });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const result = await deleteCustomer(actor, id);
    return NextResponse.json(result);
  } catch (error) {
    return fail(error);
  }
}
