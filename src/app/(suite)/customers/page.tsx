import Link from "next/link";
import { Plus } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { can } from "@/lib/permissions";
import { collections } from "@/lib/server/db";
import { money } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card, CardHeader } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const actor = await currentActor();
  if (!actor) return null;
  const { customers, orders } = await collections();

  const [rows, totals] = await Promise.all([
    customers.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray(),
    orders
      .aggregate([
        { $match: { companyId: actor.companyId, status: { $nin: ["draft", "rejected", "cancelled"] } } },
        { $group: { _id: "$customerId", total: { $sum: "$total" }, count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);
  const byCustomer = new Map(totals.map((row) => [String(row._id), row]));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Kestrel Orders"
        title="Retail customers"
        description="The stores you supply."
        action={
          can(actor.role, "customers.manage") ? (
            <Link
              href="/customers/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-medium text-[#171006] hover:bg-[#f6c463]"
            >
              <Plus className="h-4 w-4" /> New customer
            </Link>
          ) : null
        }
      />
      <Card className="overflow-hidden">
        <CardHeader title={`${rows.length} stores`} hint="Lifetime value counts approved orders" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-[11px] uppercase tracking-wide text-dim">
                <th className="px-5 py-2 font-medium">Store</th>
                <th className="px-5 py-2 font-medium">City</th>
                <th className="px-5 py-2 font-medium">Contact</th>
                <th className="px-5 py-2 text-right font-medium">Orders</th>
                <th className="px-5 py-2 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const stat = byCustomer.get(row._id.toHexString());
                return (
                  <tr key={row._id.toHexString()} className="border-b border-line-soft/60 last:border-0">
                    <td className="px-5 py-3">
                      <Link href={`/customers/${row._id.toHexString()}`} className="group block">
                        <p className="text-[13px] text-chalk group-hover:text-amber">{row.name}</p>
                        <p className="font-mono text-[11px] text-dim">{row.code}</p>
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-[13px] text-mist">{row.city}</td>
                    <td className="px-5 py-3 text-[13px] text-dim">
                      {row.contactEmail ?? row.contactPhone ?? "–"}
                    </td>
                    <td className="px-5 py-3 text-right text-[13px] text-mist">{stat?.count ?? 0}</td>
                    <td className="px-5 py-3 text-right text-[13px] text-chalk">{money(stat?.total ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
