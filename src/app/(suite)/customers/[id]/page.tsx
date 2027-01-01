import Link from "next/link";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { ArrowLeft } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { money, dateTime } from "@/lib/format";
import { Card, CardHeader, Badge } from "@/components/ui/primitives";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { CustomerEditor } from "./customer-editor";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return null;

  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();

  const { customers, orders } = await collections();
  const customer = await customers.findOne({ _id: new ObjectId(id), companyId: actor.companyId });
  if (!customer) notFound();

  const orderRows = await orders
    .find({ companyId: actor.companyId, customerId: customer._id })
    .sort({ createdAt: -1 })
    .limit(12)
    .toArray();
  const billed = orderRows.filter((row) => !["draft", "rejected", "cancelled"].includes(row.status));
  const value = billed.reduce((sum, row) => sum + row.total, 0);

  return (
    <div className="animate-fade-up">
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to customers
      </Link>

      <PageHeader
        eyebrow={customer.code}
        title={customer.name}
        description={[customer.city, customer.contactPhone, customer.contactEmail].filter(Boolean).join(" · ") || undefined}
        action={<Badge tone="dim">{orderRows.length} orders</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Orders" hint="Newest first" action={<span className="text-sm text-chalk">{money(value)}</span>} />
          {orderRows.length === 0 ? (
            <p className="px-5 py-6 text-[13px] text-dim">No orders yet.</p>
          ) : (
            <div className="divide-y divide-line-soft">
              {orderRows.map((row) => (
                <Link
                  key={row._id.toHexString()}
                  href={`/orders/${row._id.toHexString()}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-panel-2/40"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] text-chalk">{row.orderNumber}</p>
                    <p className="text-[11px] text-dim">{dateTime(row.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={row.status} />
                    <span className="text-[13px] text-mist">{money(row.total)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          {can(actor.role, "customers.manage") ? (
            <CustomerEditor
              customer={{
                id: customer._id.toHexString(),
                name: customer.name,
                city: customer.city ?? "",
                contactPhone: customer.contactPhone ?? "",
                contactEmail: customer.contactEmail ?? "",
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
