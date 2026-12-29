import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { collections } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    const { warehouses } = await collections();
    const rows = await warehouses.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray();
    return NextResponse.json({
      rows: rows.map((row) => ({
        _id: row._id.toHexString(),
        name: row.name,
        code: row.code,
        city: row.city,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}
