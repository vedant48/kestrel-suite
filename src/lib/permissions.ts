import type { Role } from "./types";

/**
 * Every capability the suite checks. Route handlers call `can()` with the role
 * from the session, so hiding a button in the UI is never the only guard.
 */
export type Capability =
  | "dashboard.view"
  | "products.view"
  | "products.manage"
  | "stock.view"
  | "stock.adjust"
  | "customers.view"
  | "customers.manage"
  | "orders.view"
  | "orders.create"
  | "orders.submit"
  | "orders.approve"
  | "orders.reject"
  | "orders.pack"
  | "orders.dispatch"
  | "orders.deliver"
  | "orders.cancel"
  | "assistant.use"
  | "settings.manage";

const admin: Capability[] = [
  "dashboard.view",
  "products.view",
  "products.manage",
  "stock.view",
  "stock.adjust",
  "customers.view",
  "customers.manage",
  "orders.view",
  "orders.create",
  "orders.submit",
  "orders.approve",
  "orders.reject",
  "orders.pack",
  "orders.dispatch",
  "orders.deliver",
  "orders.cancel",
  "assistant.use",
  "settings.manage",
];

const sales: Capability[] = [
  "dashboard.view",
  "products.view",
  "stock.view",
  "customers.view",
  "orders.view",
  "orders.create",
  "orders.submit",
  "orders.cancel",
  "assistant.use",
];

const warehouse: Capability[] = [
  "dashboard.view",
  "products.view",
  "stock.view",
  "stock.adjust",
  "orders.view",
  "orders.pack",
  "orders.dispatch",
  "orders.deliver",
  "assistant.use",
];

const byRole: Record<Role, Capability[]> = { admin, sales, warehouse };

export function can(role: Role, capability: Capability): boolean {
  return byRole[role].includes(capability);
}

export function capabilitiesFor(role: Role): Capability[] {
  return byRole[role];
}

/** Human label used in the UI and in 403 messages. */
export const roleLabels: Record<Role, string> = {
  admin: "Admin",
  sales: "Sales",
  warehouse: "Warehouse",
};
