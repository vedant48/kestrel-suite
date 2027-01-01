"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input, Label, Select } from "@/components/ui/primitives";
import { ProductCombobox } from "@/components/product-combobox";
import { money } from "@/lib/format";

interface ProductOption {
  _id: string;
  name: string;
  sku: string;
  unitPrice: number;
  warehouses: { warehouseId: string; code: string; available: number }[];
}

interface Line {
  key: number;
  productId: string;
  warehouseId: string;
  quantity: number;
}

export function OrderForm({
  customers,
  products,
  orderId,
  initial,
}: {
  customers: { _id: string; name: string; city?: string }[];
  products: ProductOption[];
  /** Set when an existing draft is being edited rather than a new order created. */
  orderId?: string;
  initial?: {
    customerId: string;
    notes: string;
    lines: { productId: string; warehouseId: string; quantity: number }[];
  };
}) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState(initial?.customerId ?? customers[0]?._id ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [lines, setLines] = useState<Line[]>(
    initial?.lines.length
      ? initial.lines.map((line, index) => ({ key: index + 1, ...line }))
      : [{ key: 1, productId: "", warehouseId: "", quantity: 1 }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(products.map((product) => [product._id, product])), [products]);

  const total = lines.reduce((sum, line) => {
    const product = byId.get(line.productId);
    return sum + (product ? product.unitPrice * line.quantity : 0);
  }, 0);

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  async function save(status: "draft" | "submitted") {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        customerId,
        status,
        notes: notes || undefined,
        items: lines
          .filter((line) => line.productId && line.warehouseId && line.quantity > 0)
          .map((line) => ({
            productId: line.productId,
            warehouseId: line.warehouseId,
            quantity: Number(line.quantity),
          })),
      };
      if (!payload.items.length) throw new Error("Add at least one product line.");

      const response = await fetch(orderId ? `/api/orders/${orderId}` : "/api/orders", {
        method: orderId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? (orderId ? "Could not save the order." : "Could not create the order."));
      }
      router.push(`/orders/${body.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Lines" />
        <div className="space-y-3 px-5 py-4">
          {lines.map((line) => {
            const product = byId.get(line.productId);
            const warehouse = product?.warehouses.find((row) => row.warehouseId === line.warehouseId);
            return (
              <div key={line.key} className="grid gap-2 sm:grid-cols-[1fr_140px_100px_40px]">
                <ProductCombobox
                  products={products}
                  value={line.productId}
                  onChange={(productId) => {
                    const next = byId.get(productId);
                    updateLine(line.key, {
                      productId,
                      warehouseId: next?.warehouses[0]?.warehouseId ?? "",
                    });
                  }}
                />
                <Select
                  value={line.warehouseId}
                  onChange={(event) => updateLine(line.key, { warehouseId: event.target.value })}
                  disabled={!product}
                >
                  <option value="">Warehouse</option>
                  {product?.warehouses.map((row) => (
                    <option key={row.warehouseId} value={row.warehouseId}>
                      {row.code} ({row.available})
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(event) => updateLine(line.key, { quantity: Number(event.target.value) })}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLines((current) => current.filter((row) => row.key !== line.key))}
                  disabled={lines.length === 1}
                  aria-label="Remove line"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                {warehouse && line.quantity > warehouse.available ? (
                  <p className="text-[11px] text-amber sm:col-span-4">
                    Only {warehouse.available} free in {warehouse.code}. You can still submit; approval will check again.
                  </p>
                ) : null}
              </div>
            );
          })}

          <Button
            variant="subtle"
            size="sm"
            onClick={() =>
              setLines((current) => [
                ...current,
                { key: Math.max(...current.map((line) => line.key)) + 1, productId: "", warehouseId: "", quantity: 1 },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add line
          </Button>
        </div>
      </Card>

      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader title="Customer" />
          <div className="space-y-3 px-5 py-4">
            <div>
              <Label htmlFor="customer">Retail store</Label>
              <Select id="customer" className="w-full" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                {customers.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.city ? `${customer.name} - ${customer.city}` : customer.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="notes">Note for the warehouse</Label>
              <Input id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-dim">Order value</span>
            <span className="text-lg font-semibold">{money(total)}</span>
          </div>
          {error ? <p className="mt-2 text-xs text-rose">{error}</p> : null}
          <div className="mt-4 space-y-2">
            <Button variant="primary" className="w-full" onClick={() => save("submitted")} disabled={busy}>
              {busy ? "Saving..." : orderId ? "Save and submit for approval" : "Submit for approval"}
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => save("draft")} disabled={busy}>
              {orderId ? "Save as draft" : "Save as draft"}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
