"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { money, dateTime } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

interface Row {
  _id: string;
  orderNumber: string;
  customerName: string;
  status: OrderStatus;
  total: number;
  items: number;
  units: number;
  createdAt: Date;
}

export function OrdersTable({ rows }: { rows: Row[] }) {
  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      {
        accessorKey: "orderNumber",
        header: "Order",
        cell: ({ row }) => (
          <Link href={`/orders/${row.original._id}`} className="font-mono text-[12px] text-chalk hover:text-amber">
            {row.original.orderNumber}
          </Link>
        ),
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => <span className="text-[13px] text-mist">{row.original.customerName}</span>,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "items",
        header: "Lines",
        cell: ({ row }) => <span className="text-[13px] text-dim">{row.original.items}</span>,
      },
      {
        accessorKey: "units",
        header: "Units",
        cell: ({ row }) => <span className="text-[13px] text-dim">{row.original.units}</span>,
      },
      {
        accessorKey: "total",
        header: "Value",
        cell: ({ row }) => <span className="text-[13px] text-chalk">{money(row.original.total)}</span>,
      },
      {
        accessorKey: "createdAt",
        header: "Placed",
        cell: ({ row }) => <span className="text-[12px] text-dim">{dateTime(row.original.createdAt)}</span>,
      },
    ],
    [],
  );

  return <DataTable columns={columns} data={rows} emptyTitle="No orders here" emptyHint="Change the filter or create a new order." />;
}
