import Link from "next/link";
import { currentActor } from "@/lib/server/session";
import { listProducts, pageParams } from "@/lib/server/queries";
import { collections } from "@/lib/server/db";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/primitives";
import { InventoryFilterBar } from "./filter-bar";
import { InventoryTable } from "./inventory-table";

export const dynamic = "force-dynamic";

export default async function InventoryPage({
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

  const [result, { products }] = await Promise.all([
    listProducts(actor.companyId, {
      search: query.get("search") ?? undefined,
      category: query.get("category") ?? undefined,
      page,
      pageSize,
      skip,
    }),
    collections(),
  ]);
  const categories = await products.distinct("category", { companyId: actor.companyId });

  const buildPage = (target: number) => {
    const next = new URLSearchParams(query.toString());
    next.set("page", String(target));
    return `/inventory?${next.toString()}`;
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Kestrel Stock"
        title="Inventory"
        action={
          <Link
            href="/inventory/history"
            className="rounded-lg border border-line px-3 py-1.5 text-xs text-mist transition-colors hover:bg-panel-2 hover:text-chalk"
          >
            Stock history
          </Link>
        }
      />

      <Card className="overflow-hidden">
        <InventoryFilterBar categories={categories.sort()} />
        <InventoryTable rows={result.rows} />
        <div className="flex items-center justify-between border-t border-line-soft px-4 py-3 text-xs text-dim">
          <span>
            {result.total} products · page {result.page} of {result.pageCount}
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
