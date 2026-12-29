import { redirect } from "next/navigation";
import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "./order-form";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const actor = await currentActor();
  if (!actor) return null;
  if (!can(actor.role, "orders.create")) redirect("/orders");

  const { customers, products, stock, warehouses } = await collections();
  const [customerRows, productRows, stockRows, warehouseRows] = await Promise.all([
    customers.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray(),
    products.find({ companyId: actor.companyId }).sort({ name: 1 }).toArray(),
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
      <PageHeader
        eyebrow="Kestrel Orders"
        title="New order"
        description="Prices come from the catalogue right now and stay on the order. Stock is only reserved when an admin approves it."
      />
      <OrderForm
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
