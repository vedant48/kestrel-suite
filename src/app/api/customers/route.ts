import { NextResponse } from "next/server";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "customers.view")) throw new OrderFailure("forbidden", "Your role cannot view customers.");
    const { customers, orders } = await collections();
    const rows = await customers.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray();

    const totals = await orders
      .aggregate([
        { $match: { companyId: actor.companyId, status: { $nin: ["draft", "rejected", "cancelled"] } } },
        { $group: { _id: "$customerId", total: { $sum: "$total" }, count: { $sum: 1 } } },
      ])
      .toArray();
    const byCustomer = new Map(totals.map((row) => [String(row._id), { total: row.total, count: row.count }]));

    return NextResponse.json({
      rows: rows.map((row) => ({
        _id: row._id.toHexString(),
        name: row.name,
        code: row.code,
        city: row.city,
        contactEmail: row.contactEmail,
        orderCount: byCustomer.get(row._id.toHexString())?.count ?? 0,
        orderValue: byCustomer.get(row._id.toHexString())?.total ?? 0,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  contactEmail: z.string().trim().email(),
});

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "customers.manage")) throw new OrderFailure("forbidden", "Only an admin can add customers.");
    const body = createSchema.parse(await request.json());
    const { customers } = await collections();
    const count = await customers.countDocuments({ companyId: actor.companyId });
    const _id = new ObjectId();
    await customers.insertOne({
      _id,
      companyId: actor.companyId,
      name: body.name,
      code: `C-${String(count + 1).padStart(3, "0")}`,
      city: body.city,
      contactEmail: body.contactEmail,
    });
    return NextResponse.json({ id: _id.toHexString() }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
