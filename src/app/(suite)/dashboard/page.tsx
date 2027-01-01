import Link from "next/link";
import { ArrowUpRight, Boxes, ClipboardList, PackageSearch, TriangleAlert } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { getDashboard } from "@/lib/server/queries";
import { money, dateTime } from "@/lib/format";
import { Card, CardHeader, Badge } from "@/components/ui/primitives";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const actor = await currentActor();
  if (!actor) return null;
  const data = await getDashboard(actor.companyId);

  const stats = [
    { label: "Order value, 30 days", value: money(data.orderValue30d), hint: `${data.orders30d} orders`, icon: ClipboardList },
    { label: "Waiting for approval", value: String(data.pendingOrders), hint: money(data.pendingValue), icon: PackageSearch },
    { label: "Approved, to pack", value: String(data.awaitingPack), hint: "reserved stock held", icon: Boxes },
    { label: "Below reorder level", value: String(data.lowStockCount), hint: `across ${data.totalProducts} products`, icon: TriangleAlert },
  ];

  const maxStatus = Math.max(1, ...data.statusBreakdown.map((row) => row.count));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={actor.name ? `Signed in as ${actor.name}` : undefined}
        title="Today at a glance"
        description="Live numbers for your company only. Every figure below is read from the same stock and order documents the apps write."
        action={
          <Link
            href="/orders/new"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-amber px-3.5 text-[13px] font-medium text-[#171006] hover:bg-[#f6c463]"
          >
            New order <ArrowUpRight className="h-4 w-4" />
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.14em] text-dim">{stat.label}</p>
              <stat.icon className="h-3.5 w-3.5 text-dim" strokeWidth={1.6} />
            </div>
            <p className="mt-2.5 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular text-chalk">{stat.value}</p>
            <p className="mt-1.5 text-[11px] text-dim">{stat.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent orders" hint="Newest first" action={<Link href="/orders" className="text-xs text-amber">View all</Link>} />
          <ul className="divide-y divide-line-soft">
            {data.recentOrders.map((order) => (
              <li key={String(order._id)}>
                <Link
                  href={`/orders/${String(order._id)}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-panel-2/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-chalk">{order.customerName}</p>
                    <p className="text-[11px] text-dim">
                      {order.orderNumber} · {dateTime(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-mist">{money(order.total)}</span>
                    <StatusBadge status={order.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Orders by status" hint="All time" />
          <ul className="space-y-2.5 px-5 py-4">
            {data.statusBreakdown
              .slice()
              .sort((a, b) => b.count - a.count)
              .map((row) => (
                <li key={row.status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="capitalize text-mist">{row.status}</span>
                    <span className="text-dim">{row.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                    <div className="h-full rounded-full bg-amber/70" style={{ width: `${(row.count / maxStatus) * 100}%` }} />
                  </div>
                </li>
              ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Running low" hint="At or below reorder level" action={<Link href="/inventory" className="text-xs text-amber">Open</Link>} />
          <ul className="divide-y divide-line-soft">
            {data.lowStock.map((row) => (
              <li key={`${String(row.productId)}-${row.warehouse}`} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-chalk">{row.name}</p>
                  <p className="text-[11px] text-dim">
                    {row.sku} · {row.warehouse}
                  </p>
                </div>
                <Badge tone={row.available === 0 ? "rose" : "amber"}>
                  {row.available} / {row.reorderLevel}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Top products" hint="Units shipped in 30 days" />
          <ul className="divide-y divide-line-soft">
            {data.topProducts.map((row) => (
              <li key={String(row.productId)} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-chalk">{row.name}</p>
                  <p className="text-[11px] text-dim">{row.sku}</p>
                </div>
                <span className="text-sm text-mist">{row.units}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Stock movement" hint="Latest activity" action={<Link href="/inventory/history" className="text-xs text-amber">History</Link>} />
          <ul className="divide-y divide-line-soft">
            {data.recentMovements.map((row, index) => (
              <li key={index} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-chalk">{row.productName}</p>
                  <p className="text-[11px] capitalize text-dim">
                    {row.type} · {row.warehouseCode}
                  </p>
                </div>
                {/*
                  A reserve or a dispatch never touches available stock: it only
                  moves units in or out of reserved. Showing "+0" there looked
                  like a bug, so show whichever number actually moved.
                */}
                {row.availableDelta !== 0 ? (
                  <span className={row.availableDelta > 0 ? "text-sm text-mint" : "text-sm text-rose"}>
                    {row.availableDelta > 0 ? "+" : ""}
                    {row.availableDelta}
                  </span>
                ) : (
                  <span className="text-sm text-rose">
                    {row.reservedDelta} reserved
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
