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
import { StockAdjust } from "./stock-adjust";
import { ProductEditor } from "./product-editor";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return null;
  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();

  const { products, stock, warehouses, movements } = await collections();
  const product = await products.findOne({ _id: new ObjectId(id), companyId: actor.companyId });
  if (!product) notFound();

  const [stockRows, warehouseRows, history, categoryRows] = await Promise.all([
    stock.find({ companyId: actor.companyId, productId: product._id }).toArray(),
    warehouses.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray(),
    movements.find({ companyId: actor.companyId, productId: product._id }).sort({ createdAt: -1 }).limit(30).toArray(),
    products.distinct("category", { companyId: actor.companyId }),
  ]);
  const categories = (categoryRows as string[]).sort();
  const byId = new Map(warehouseRows.map((row) => [row._id.toHexString(), row]));

  return (
    <div className="animate-fade-up">
      <Link href="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to inventory
      </Link>

      <PageHeader
        eyebrow={product.sku}
        title={product.name}
        description={`${product.category} · sells at ${money(product.unitPrice)} · reorder at ${product.reorderLevel}`}
        action={product.archived ? <Badge tone="dim">Archived</Badge> : null}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Stock by warehouse" hint="Available is free to promise. Reserved is already committed." />
          <div className="divide-y divide-line-soft">
            {stockRows.map((row) => {
              const warehouse = byId.get(row.warehouseId.toHexString());
              const low = row.available <= product.reorderLevel;
              return (
                <div key={row.warehouseId.toHexString()} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div>
                    <p className="text-sm text-chalk">{warehouse?.name ?? "Unknown"}</p>
                    <p className="text-[11px] text-dim">{warehouse?.code}</p>
                  </div>
                  <div className="flex items-center gap-6 text-sm">
                    <span className="text-dim">
                      Available <span className={low ? "ml-1 text-amber" : "ml-1 text-chalk"}>{row.available}</span>
                    </span>
                    <span className="text-dim">
                      Reserved <span className="ml-1 text-chalk">{row.reserved}</span>
                    </span>
                    {low ? <Badge tone="amber">Reorder</Badge> : <Badge tone="mint">Healthy</Badge>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t border-line-soft">
            <StockAdjust
              productId={product._id.toHexString()}
              canAdjust={can(actor.role, "stock.adjust")}
              warehouses={warehouseRows.map((row) => ({
                warehouseId: row._id.toHexString(),
                warehouseName: row.name,
                warehouseCode: row.code,
              }))}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Why the number changed" />
          <ul className="max-h-[520px] divide-y divide-line-soft overflow-y-auto">
            {history.map((row) => (
              <li key={row._id?.toHexString()} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] capitalize text-chalk">{row.type}</span>
                  <span className={row.availableDelta !== 0 ? (row.availableDelta > 0 ? "text-[13px] text-mint" : "text-[13px] text-rose") : "text-[13px] text-dim"}>
                    {row.availableDelta !== 0
                      ? `${row.availableDelta > 0 ? "+" : ""}${row.availableDelta}`
                      : `${row.reservedDelta} reserved`}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-dim">
                  {row.reason} · {row.actorName}
                </p>
                <p className="text-[11px] text-dim">
                  {row.warehouseCode} · {dateTime(row.createdAt)}
                  {row.orderNumber ? ` · ${row.orderNumber}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {can(actor.role, "products.manage") ? (
        <div className="mt-4">
          <ProductEditor
            product={{
              id: product._id.toHexString(),
              name: product.name,
              sku: product.sku,
              category: product.category,
              unitPrice: product.unitPrice,
              reorderLevel: product.reorderLevel,
              archived: Boolean(product.archived),
            }}
            categories={categories}
          />
        </div>
      ) : null}
    </div>
  );
}
