"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input, Label } from "@/components/ui/primitives";

export function CustomerEditor({
  customer,
}: {
  customer: { id: string; name: string; city: string; contactPhone: string; contactEmail: string };
}) {
  const router = useRouter();
  const [name, setName] = useState(customer.name);
  const [city, setCity] = useState(customer.city);
  const [phone, setPhone] = useState(customer.contactPhone);
  const [email, setEmail] = useState(customer.contactEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
          contactPhone: phone.trim(),
          contactEmail: email.trim(),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save the customer.");
      setNotice(body.message ?? "Saved.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${customer.name}?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/customers/${customer.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not delete the customer.");
      router.push("/customers");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Edit customer" />
      <div className="space-y-3 px-5 py-4">
        <div>
          <Label htmlFor="customer-name">Name</Label>
          <Input id="customer-name" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="customer-city">City</Label>
          <Input id="customer-city" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Optional" />
        </div>
        <div>
          <Label htmlFor="customer-phone">Phone</Label>
          <Input id="customer-phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Optional" />
        </div>
        <div>
          <Label htmlFor="customer-email">Email</Label>
          <Input
            id="customer-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Optional"
          />
        </div>
      </div>
      <div className="space-y-2 border-t border-line-soft px-5 py-3">
        {error ? <p className="text-xs text-rose">{error}</p> : null}
        {notice ? <p className="text-xs text-mint">{notice}</p> : null}
        <div className="flex gap-2">
          <Button variant="danger" size="sm" onClick={remove} disabled={busy}>
            Delete
          </Button>
          <Button variant="primary" size="sm" onClick={save} disabled={busy} className="flex-1">
            {busy ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
