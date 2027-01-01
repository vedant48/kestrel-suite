import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { ArrowLeft } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "../../new/order-form";

export const dynamic = "force-dynamic";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return null;
  if (!can(actor.role, "orders.create")) redirect("/orders");

  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();

  const { orders, customers, products, stock, warehouses } = await collections();
  const order = await orders.findOne({ _id: new ObjectId(id), companyId: actor.companyId });
  if (!order) notFound();
  if (order.status !== "draft") redirect(`/orders/${id}`);

  const [customerRows, productRows, stockRows, warehouseRows] = await Promise.all([
    customers.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray(),
    products.find({ companyId: actor.companyId, archived: { $ne: true } }).sort({ name: 1 }).toArray(),
    stock.find({ companyId: actor.companyId }).toArray(),
    warehouses.find({ companyId: actor.companyId }).toArray(),
  ]);

  const codeById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row.code]));
  const stockByProduct = new Map<string, { warehouseId: string; code: string; available: number }[]>();
  for (const row of stockRows) {
    const key = row.productId.toHexString();
    const list = stockByProduct.get(key) ?? [];
    list.push({
      warehouseId: row.warehouseId.toHexString(),
      code: codeById.get(row.warehouseId.toHexString()) ?? "",
      available: row.available,
    });
    stockByProduct.set(key, list);
  }

  return (
    <div className="animate-fade-up">
      <Link
        href={`/orders/${id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to the order
      </Link>

      <PageHeader eyebrow={order.orderNumber} title="Edit draft" />

      <OrderForm
        orderId={id}
        initial={{
          customerId: order.customerId.toHexString(),
          notes: order.notes ?? "",
          lines: order.items.map((item) => ({
            productId: item.productId.toHexString(),
            warehouseId: item.warehouseId.toHexString(),
            quantity: item.quantity,
          })),
        }}
        customers={customerRows.map((row) => ({ _id: row._id.toHexString(), name: row.name, city: row.city }))}
        products={productRows.map((row) => ({
          _id: row._id.toHexString(),
          name: row.name,
          sku: row.sku,
          unitPrice: row.unitPrice,
          warehouses: (stockByProduct.get(row._id.toHexString()) ?? []).sort((a, b) => a.code.localeCompare(b.code)),
        }))}
      />
    </div>
  );
}
