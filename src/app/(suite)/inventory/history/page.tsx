import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { listMovements, pageParams } from "@/lib/server/queries";
import { dateTime } from "@/lib/format";
import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { PageHeader } from "@/components/page-header";
import type { Tone } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

/** One badge colour per kind of movement, so a page of history reads at a glance. */
const TONES: Record<string, Tone> = {
  inbound: "mint",
  reserve: "amber",
  release: "sky",
  dispatch: "rose",
  adjustment: "dim",
};

function Delta({ value, suffix }: { value: number; suffix?: string }) {
  if (value === 0) return <span className="text-[13px] text-dim">–</span>;
  return (
    <span className={value > 0 ? "text-[13px] text-mint" : "text-[13px] text-rose"}>
      {value > 0 ? "+" : ""}
      {value}
      {suffix ? <span className="ml-1 text-[11px] text-dim">{suffix}</span> : null}
    </span>
  );
}

export default async function StockHistoryPage({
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
  const { page, pageSize, skip } = pageParams(query, 25);
  const result = await listMovements(actor.companyId, { page, pageSize, skip });

  const buildPage = (target: number) => {
    const next = new URLSearchParams(query.toString());
    next.set("page", String(target));
    return `/inventory/history?${next.toString()}`;
  };

  return (
    <div className="animate-fade-up">
      <Link href="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to inventory
      </Link>

      <PageHeader eyebrow="Kestrel Stock" title="Stock history" />

      <Card className="overflow-hidden">
        {result.rows.length === 0 ? (
          <EmptyState title="No stock movements yet" hint="Approving or adjusting an order will show up here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left">
                  {["Product", "Warehouse", "Type", "Available", "Reserved", "Why", "Who", "When"].map((label) => (
                    <th
                      key={label}
                      className="px-3 py-2 text-[10px] font-medium uppercase tracking-[0.12em] text-dim"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row._id?.toHexString()} className="border-b border-line-soft/60 last:border-0 hover:bg-panel-2/40">
                    <td className="px-3 py-2.5">
                      <Link href={`/inventory/${row.productId.toHexString()}`} className="text-[13px] text-chalk hover:text-amber">
                        {row.productName}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] text-mist">{row.warehouseCode}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={TONES[row.type] ?? "neutral"}>{row.type}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <Delta value={row.availableDelta} />
                    </td>
                    <td className="px-3 py-2.5">
                      <Delta value={row.reservedDelta} />
                    </td>
                    <td className="max-w-[260px] px-3 py-2.5 text-[13px] text-mist">
                      {row.orderId && row.orderNumber ? (
                        <Link href={`/orders/${row.orderId.toHexString()}`} className="hover:text-amber">
                          {row.reason}
                        </Link>
                      ) : (
                        <span className="block truncate">{row.reason}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[13px] text-dim">{row.actorName}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-dim">{dateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-line-soft px-4 py-3 text-xs text-dim">
          <span>
            {result.total} movements · page {result.page} of {result.pageCount}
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
