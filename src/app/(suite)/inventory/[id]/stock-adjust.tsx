"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/primitives";

export function StockAdjust({
  productId,
  warehouses,
  canAdjust,
}: {
  productId: string;
  warehouses: { warehouseId: string; warehouseName: string; warehouseCode: string }[];
  canAdjust: boolean;
}) {
  const router = useRouter();
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.warehouseId ?? "");
  const [quantity, setQuantity] = useState("50");
  const [reason, setReason] = useState("Stock received from supplier");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  if (!canAdjust) {
    return <p className="px-5 py-4 text-xs text-dim">Your role can view stock but not change it.</p>;
  }

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, warehouseId, delta: Number(quantity), reason }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not change stock.");
      setMessage({ tone: "ok", text: `Now ${payload.available} available, ${payload.reserved} reserved.` });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 px-5 py-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="warehouse">Warehouse</Label>
          <Select id="warehouse" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} className="w-full">
            {warehouses.map((warehouse) => (
              <option key={warehouse.warehouseId} value={warehouse.warehouseId}>
                {warehouse.warehouseName} ({warehouse.warehouseCode})
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="quantity">Units (negative to remove)</Label>
          <Input id="quantity" type="number" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="reason">Reason</Label>
          <Input id="reason" value={reason} onChange={(event) => setReason(event.target.value)} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="primary" size="sm" onClick={submit} disabled={busy || !warehouseId}>
          {busy ? "Saving..." : "Record movement"}
        </Button>
        {message ? (
          <span className={message.tone === "ok" ? "text-xs text-mint" : "text-xs text-rose"}>{message.text}</span>
        ) : null}
      </div>
    </div>
  );
}
