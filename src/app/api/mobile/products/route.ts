import { NextResponse } from "next/server";
import { collections } from "@/lib/server/db";
import { fail } from "@/lib/server/http";
import { requireMobileActor } from "@/lib/server/mobile-auth";

export const dynamic = "force-dynamic";

/** Product lookup for the floor: what is available and what is already reserved, per warehouse. */
export async function GET(request: Request) {
  try {
    const actor = await requireMobileActor(request);
    const search = (new URL(request.url).searchParams.get("search") ?? "").trim().toLowerCase();

    const { stock, products, warehouses } = await collections();
    const [stockRows, productRows, warehouseRows] = await Promise.all([
      stock.find({ companyId: actor.companyId }).toArray(),
      products.find({ companyId: actor.companyId }).toArray(),
      warehouses.find({ companyId: actor.companyId }).toArray(),
    ]);

    const productById = new Map(productRows.map((row) => [row._id.toHexString(), row]));
    const warehouseById = new Map(warehouseRows.map((row) => [row._id.toHexString(), row]));

    const grouped = new Map<
      string,
      {
        id: string;
        sku: string;
        name: string;
        available: number;
        reserved: number;
        warehouses: { code: string; available: number; reserved: number }[];
      }
    >();

    for (const row of stockRows) {
      const productId = row.productId.toHexString();
      const product = productById.get(productId);
      if (!product) continue;
      if (search && !product.name.toLowerCase().includes(search) && !product.sku.toLowerCase().includes(search)) {
        continue;
      }

      const entry = grouped.get(productId) ?? {
        id: productId,
        sku: product.sku,
        name: product.name,
        available: 0,
        reserved: 0,
        warehouses: [],
      };
      entry.available += row.available;
      entry.reserved += row.reserved;
      entry.warehouses.push({
        code: warehouseById.get(row.warehouseId.toHexString())?.code ?? "",
        available: row.available,
        reserved: row.reserved,
      });
      grouped.set(productId, entry);
    }

    const rows = Array.from(grouped.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 60);

    return NextResponse.json({ rows });
  } catch (error) {
    return fail(error);
  }
}
