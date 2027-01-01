import Link from "next/link";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { ArrowLeft, Check } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { can, capabilitiesFor } from "@/lib/permissions";
import { money, dateTime } from "@/lib/format";
import { ORDER_FLOW } from "@/lib/types";
import { Card, CardHeader, Badge } from "@/components/ui/primitives";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { OrderActions } from "./order-actions";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return null;
  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();

  const { orders } = await collections();
  const order = await orders.findOne({ _id: new ObjectId(id), companyId: actor.companyId });
  if (!order) notFound();

  const currentStep = ORDER_FLOW.indexOf(order.status);

  return (
    <div className="animate-fade-up">
      <Link href="/orders" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
      </Link>

      <PageHeader
        eyebrow={order.orderNumber}
        title={order.customerName}
        description={`${order.items.length} lines · ${order.items.reduce((sum, item) => sum + item.quantity, 0)} units · placed ${dateTime(order.createdAt)} by ${order.createdByName}`}
        action={
          <div className="flex items-center gap-2">
            {order.status === "draft" && can(actor.role, "orders.create") ? (
              <Link
                href={`/orders/${order._id.toHexString()}/edit`}
                className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm text-mist transition-colors hover:bg-panel-2 hover:text-chalk"
              >
                Edit draft
              </Link>
            ) : null}
            <OrderActions
              orderId={order._id.toHexString()}
              status={order.status}
              capabilities={capabilitiesFor(actor.role)}
            />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Order lines" hint="Prices are locked when the order is created" action={<span className="text-sm text-chalk">{money(order.total)}</span>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-[11px] uppercase tracking-wide text-dim">
                  <th className="px-5 py-2 font-medium">Product</th>
                  <th className="px-5 py-2 font-medium">Warehouse</th>
                  <th className="px-5 py-2 text-right font-medium">Qty</th>
                  <th className="px-5 py-2 text-right font-medium">Rate</th>
                  <th className="px-5 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.productId.toHexString()} className="border-b border-line-soft/60 last:border-0">
                    <td className="px-5 py-3">
                      <Link href={`/inventory/${item.productId.toHexString()}`} className="text-[13px] text-chalk hover:text-amber">
                        {item.name}
                      </Link>
                      <span className="block font-mono text-[11px] text-dim">{item.sku}</span>
                    </td>
                    <td className="px-5 py-3 text-[13px] text-mist">{item.warehouseCode}</td>
                    <td className="px-5 py-3 text-right text-[13px] text-chalk">{item.quantity}</td>
                    <td className="px-5 py-3 text-right text-[13px] text-mist">{money(item.unitPrice)}</td>
                    <td className="px-5 py-3 text-right text-[13px] text-chalk">{money(item.quantity * item.unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {order.notes ? <p className="border-t border-line-soft px-5 py-3 text-xs text-mist">{order.notes}</p> : null}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Status" />
            <div className="px-5 py-4">
              <div className="mb-4 flex items-center gap-2">
                <StatusBadge status={order.status} />
                {order.status === "rejected" || order.status === "cancelled" ? (
                  <span className="text-[11px] text-dim">this order left the flow</span>
                ) : null}
              </div>
              <ol className="space-y-3">
                {ORDER_FLOW.map((step, index) => {
                  const done = currentStep >= index && currentStep !== -1;
                  const entry = order.timeline.find((item) => item.status === step);
                  return (
                    <li key={step} className="flex gap-3">
                      <span
                        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                          done ? "border-mint/50 bg-mint-soft text-mint" : "border-line text-dim"
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" /> : <span className="text-[9px]">{index + 1}</span>}
                      </span>
                      <div>
                        <p className={done ? "text-[13px] capitalize text-chalk" : "text-[13px] capitalize text-dim"}>{step}</p>
                        {entry ? (
                          <p className="text-[11px] text-dim">
                            {dateTime(entry.at)} · {entry.byName}
                            {entry.note ? ` · ${entry.note}` : ""}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <ul className="divide-y divide-line-soft">
              {order.timeline
                .slice()
                .reverse()
                .map((entry, index) => (
                  <li key={index} className="flex items-start justify-between gap-3 px-5 py-2.5">
                    <div>
                      <p className="text-[13px] capitalize text-chalk">{entry.status}</p>
                      <p className="text-[11px] text-dim">
                        {entry.byName}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-[11px] text-dim">{dateTime(entry.at)}</span>
                  </li>
                ))}
            </ul>
          </Card>

          <Card className="p-4">
            <p className="text-[11px] uppercase tracking-wide text-dim">Stock effect</p>
            <ul className="mt-2 space-y-1 text-xs text-mist">
              <li className="flex justify-between"><span>Approved</span><Badge tone="sky">reserves</Badge></li>
              <li className="flex justify-between"><span>Dispatched</span><Badge tone="mint">deducts</Badge></li>
              <li className="flex justify-between"><span>Cancelled</span><Badge tone="amber">releases</Badge></li>
              <li className="flex justify-between"><span>Rejected</span><Badge tone="dim">no change</Badge></li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
