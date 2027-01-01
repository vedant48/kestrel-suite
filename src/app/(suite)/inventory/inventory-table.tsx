"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/primitives";
import { money } from "@/lib/format";
import type { ProductRow } from "@/lib/server/queries";

export function InventoryTable({ rows }: { rows: ProductRow[] }) {
  const columns = useMemo<ColumnDef<ProductRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Product",
        cell: ({ row }) => (
          <Link href={`/inventory/${row.original._id}`} className="block">
            <span className="flex items-center gap-1.5 text-[13px] text-chalk hover:text-amber">
              {row.original.name}
              {row.original.archived ? <Badge tone="dim">Archived</Badge> : null}
            </span>
            <span className="block font-mono text-[11px] text-dim">{row.original.sku}</span>
          </Link>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => <span className="text-[13px] text-mist">{row.original.category}</span>,
      },
      {
        accessorKey: "unitPrice",
        header: "Price",
        cell: ({ row }) => <span className="text-[13px] text-mist">{money(row.original.unitPrice)}</span>,
      },
      {
        accessorKey: "available",
        header: "Available",
        cell: ({ row }) => {
          const low = row.original.available <= row.original.reorderLevel;
          return (
            <span className={low ? "text-[13px] text-amber" : "text-[13px] text-chalk"}>
              {row.original.available}
              {low ? <span className="ml-1.5 text-[10px] uppercase">low</span> : null}
            </span>
          );
        },
      },
      {
        accessorKey: "reserved",
        header: "Reserved",
        cell: ({ row }) => <span className="text-[13px] text-mist">{row.original.reserved}</span>,
      },
      {
        id: "warehouses",
        header: "Warehouses",
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.warehouses.map((warehouse) => (
              <Badge key={warehouse.warehouseId} tone="dim">
                {warehouse.code} {warehouse.available}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "reorderLevel",
        header: "Reorder at",
        cell: ({ row }) => <span className="text-[13px] text-dim">{row.original.reorderLevel}</span>,
      },
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      emptyTitle="No products match that search"
      emptyHint="Try a different name, SKU or category."
    />
  );
}
