"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { OrderStatus } from "@/lib/types";
import type { Capability } from "@/lib/permissions";

const nextActions: Record<OrderStatus, { action: string; label: string; capability: Capability; variant: "primary" | "secondary" | "danger" }[]> = {
  draft: [{ action: "submit", label: "Submit for approval", capability: "orders.submit", variant: "primary" }],
  submitted: [
    { action: "approve", label: "Approve and reserve", capability: "orders.approve", variant: "primary" },
    { action: "reject", label: "Reject", capability: "orders.reject", variant: "danger" },
  ],
  approved: [
    { action: "pack", label: "Mark packed", capability: "orders.pack", variant: "primary" },
    { action: "cancel", label: "Cancel order", capability: "orders.cancel", variant: "danger" },
  ],
  packed: [
    { action: "dispatch", label: "Dispatch", capability: "orders.dispatch", variant: "primary" },
    { action: "cancel", label: "Cancel order", capability: "orders.cancel", variant: "danger" },
  ],
  dispatched: [{ action: "deliver", label: "Mark delivered", capability: "orders.deliver", variant: "primary" }],
  delivered: [],
  rejected: [],
  cancelled: [],
};

export function OrderActions({
  orderId,
  status,
  capabilities,
}: {
  orderId: string;
  status: OrderStatus;
  capabilities: Capability[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const available = nextActions[status].filter((item) => capabilities.includes(item.capability));
  const hidden = nextActions[status].filter((item) => !capabilities.includes(item.capability));

  async function run(action: string) {
    setBusy(action);
    setMessage(null);
    try {
      const response = await fetch(`/api/orders/${orderId}/${action}`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not update the order.");
      setMessage({ tone: "ok", text: payload.message });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  if (!available.length && !hidden.length && !message) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {available.map((item) => (
        <Button
          key={item.action}
          variant={item.variant}
          size="sm"
          disabled={busy !== null}
          onClick={() => run(item.action)}
        >
          {busy === item.action ? "Working..." : item.label}
        </Button>
      ))}
      {/*
        Actions this role cannot take are shown as disabled buttons, not as a
        sentence: a greyed-out button says "this exists and is not yours", while
        a line of text reads like the feature is missing.
      */}
      {hidden.map((item) => (
        <Button
          key={item.action}
          variant={item.variant}
          size="sm"
          disabled
          title={`Your role cannot do this. ${item.label} needs a different role.`}
        >
          {item.label}
        </Button>
      ))}
      {message ? (
        <span className={message.tone === "ok" ? "text-xs text-mint" : "text-xs text-rose"}>{message.text}</span>
      ) : null}
    </div>
  );
}
