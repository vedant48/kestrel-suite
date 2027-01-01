import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "./product-form";

export const dynamic = "force-dynamic";

/** A starting point for the category field; anything already in the catalogue is offered too. */
const SUGGESTED_CATEGORIES = ["Beverages", "Snacks", "Staples", "Personal care", "Home care", "Packaging"];

export default async function NewProductPage() {
  const actor = await currentActor();
  if (!actor) return null;
  if (!can(actor.role, "products.manage")) redirect("/inventory");

  const { warehouses, products } = await collections();
  const [warehouseRows, usedCategories] = await Promise.all([
    warehouses.find({ companyId: actor.companyId }).sort({ code: 1 }).toArray(),
    products.distinct("category", { companyId: actor.companyId }),
  ]);

  const categories = Array.from(new Set([...SUGGESTED_CATEGORIES, ...(usedCategories as string[])])).sort();

  return (
    <div className="animate-fade-up">
      <Link href="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to inventory
      </Link>

      <PageHeader eyebrow="Kestrel Stock" title="New product" />

      <ProductForm
        categories={categories}
        warehouses={warehouseRows.map((row) => ({
          warehouseId: row._id.toHexString(),
          name: row.name,
          code: row.code,
        }))}
      />
    </div>
  );
}
