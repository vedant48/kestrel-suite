import Link from "next/link";
import { Plus } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { listOrders, pageParams } from "@/lib/server/queries";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/primitives";
import { OrdersTable } from "./orders-table";
import { StatusTabs } from "./status-tabs";

export const dynamic = "force-dynamic";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await currentActor();
  if (!actor) return null;
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  const { page, pageSize, skip } = pageParams(query, 20);

  const result = await listOrders(actor.companyId, {
    status: query.get("status") ?? undefined,
    search: query.get("search") ?? undefined,
    page,
    pageSize,
    skip,
  });

  const buildPage = (target: number) => {
    const next = new URLSearchParams(query.toString());
    next.set("page", String(target));
    return `/orders?${next.toString()}`;
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Kestrel Orders"
        title="Orders"
        description="Draft, submitted, approved, packed, dispatched, delivered. Approving reserves stock, dispatching deducts it, and every step is on the order's timeline."
        action={
          can(actor.role, "orders.create") ? (
            <Link
              href="/orders/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-medium text-[#171006] hover:bg-[#f6c463]"
            >
              <Plus className="h-4 w-4" /> New order
            </Link>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <StatusTabs />
        <OrdersTable rows={result.rows} />
        <div className="flex items-center justify-between border-t border-line-soft px-4 py-3 text-xs text-dim">
          <span>
            {result.total} orders · page {result.page} of {result.pageCount}
          </span>
          <div className="flex gap-2">
            <Link
              href={buildPage(Math.max(1, result.page - 1))}
              className={`rounded-lg border border-line px-3 py-1.5 ${result.page === 1 ? "pointer-events-none opacity-40" : "hover:bg-panel-2"}`}
            >
              Previous
            </Link>
            <Link
              href={buildPage(Math.min(result.pageCount, result.page + 1))}
              className={`rounded-lg border border-line px-3 py-1.5 ${result.page >= result.pageCount ? "pointer-events-none opacity-40" : "hover:bg-panel-2"}`}
            >
              Next
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
