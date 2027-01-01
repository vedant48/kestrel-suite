"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input, Label } from "@/components/ui/primitives";

export function ProductEditor({
  product,
  categories,
}: {
  product: {
    id: string;
    name: string;
    sku: string;
    category: string;
    unitPrice: number;
    reorderLevel: number;
    archived: boolean;
  };
  categories: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(product.name);
  const [sku, setSku] = useState(product.sku);
  const [category, setCategory] = useState(product.category);
  const [unitPrice, setUnitPrice] = useState(String(product.unitPrice));
  const [reorderLevel, setReorderLevel] = useState(String(product.reorderLevel));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim(),
          category: category.trim(),
          unitPrice: Number(unitPrice),
          reorderLevel: Number(reorderLevel || 0),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save the product.");
      setNotice(body.message ?? "Saved.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/products/${product.id}/restore`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not restore the product.");
      setNotice(body.message);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${product.name}?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/products/${product.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not delete the product.");
      if (body.archived) {
        setNotice(body.message);
        router.refresh();
      } else {
        router.push("/inventory");
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Edit product" />
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="edit-name">Name</Label>
          <Input id="edit-name" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="edit-sku">SKU</Label>
          <Input id="edit-sku" value={sku} onChange={(event) => setSku(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="edit-category">Category</Label>
          <Input
            id="edit-category"
            list="edit-category-options"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            autoComplete="off"
          />
          <datalist id="edit-category-options">
            {categories.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </div>
        <div>
          <Label htmlFor="edit-price">Price</Label>
          <Input
            id="edit-price"
            type="number"
            min={0}
            step="0.01"
            value={unitPrice}
            onChange={(event) => setUnitPrice(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="edit-reorder">Reorder at</Label>
          <Input
            id="edit-reorder"
            type="number"
            min={0}
            value={reorderLevel}
            onChange={(event) => setReorderLevel(event.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-5 py-3">
        <div className="min-w-0 text-xs">
          {error ? <p className="text-rose">{error}</p> : null}
          {notice ? <p className="text-mint">{notice}</p> : null}
        </div>
        <div className="flex gap-2">
          {product.archived ? (
            <Button variant="secondary" size="sm" onClick={restore} disabled={busy}>
              Restore
            </Button>
          ) : null}
          <Button variant="danger" size="sm" onClick={remove} disabled={busy || product.archived}>
            {product.archived ? "Archived" : "Delete"}
          </Button>
          <Button variant="primary" size="sm" onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
