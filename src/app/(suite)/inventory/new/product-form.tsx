"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input, Label } from "@/components/ui/primitives";

interface WarehouseOption {
  warehouseId: string;
  name: string;
  code: string;
}

export function ProductForm({
  categories,
  warehouses,
}: {
  categories: string[];
  warehouses: WarehouseOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [reorderLevel, setReorderLevel] = useState("0");
  const [opening, setOpening] = useState<Record<string, string>>(
    Object.fromEntries(warehouses.map((warehouse) => [warehouse.warehouseId, "0"])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim(),
          category: category.trim(),
          unitPrice: Number(unitPrice),
          reorderLevel: Number(reorderLevel || 0),
          openingStock: warehouses.map((warehouse) => ({
            warehouseId: warehouse.warehouseId,
            quantity: Number(opening[warehouse.warehouseId] || 0),
          })),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create the product.");
      router.push(`/inventory/${body.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Product" />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Cold Brew Concentrate 1 kg" />
          </div>
          <div>
            <Label htmlFor="sku">SKU</Label>
            <Input id="sku" value={sku} onChange={(event) => setSku(event.target.value)} placeholder="AD-BEV-008" />
          </div>
          <div>
            <Label htmlFor="category">Category</Label>
            <Input
              id="category"
              list="category-options"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Pick one or type a new one"
              autoComplete="off"
            />
            <datalist id="category-options">
              {categories.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor="price">Price</Label>
            <Input
              id="price"
              type="number"
              min={0}
              step="0.01"
              value={unitPrice}
              onChange={(event) => setUnitPrice(event.target.value)}
              placeholder="0.00"
            />
          </div>
          <div>
            <Label htmlFor="reorder">Reorder at</Label>
            <Input
              id="reorder"
              type="number"
              min={0}
              value={reorderLevel}
              onChange={(event) => setReorderLevel(event.target.value)}
            />
          </div>
        </div>
      </Card>

      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader title="Opening stock" />
          <div className="space-y-3 px-5 py-4">
            {warehouses.map((warehouse) => (
              <div key={warehouse.warehouseId} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-chalk">{warehouse.name}</p>
                  <p className="font-mono text-[11px] text-dim">{warehouse.code}</p>
                </div>
                <Input
                  type="number"
                  min={0}
                  aria-label={`Opening stock at ${warehouse.code}`}
                  className="w-24 text-right"
                  value={opening[warehouse.warehouseId] ?? "0"}
                  onChange={(event) =>
                    setOpening((current) => ({ ...current, [warehouse.warehouseId]: event.target.value }))
                  }
                />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          {error ? <p className="mb-3 text-xs text-rose">{error}</p> : null}
          <Button variant="primary" className="w-full" onClick={save} disabled={busy}>
            {busy ? "Creating..." : "Create product"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
