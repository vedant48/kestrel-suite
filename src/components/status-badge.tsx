import { Badge, type Tone } from "@/components/ui/primitives";
import type { OrderStatus } from "@/lib/types";

const toneByStatus: Record<OrderStatus, Tone> = {
  draft: "dim",
  submitted: "amber",
  approved: "sky",
  rejected: "rose",
  packed: "sky",
  dispatched: "mint",
  delivered: "mint",
  cancelled: "rose",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={toneByStatus[status]}>{status}</Badge>;
}
