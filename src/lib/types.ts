import type { ObjectId } from "mongodb";

export type Role = "admin" | "sales" | "warehouse";

export const ROLES: Role[] = ["admin", "sales", "warehouse"];

export type OrderStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "packed"
  | "dispatched"
  | "delivered"
  | "cancelled";

/** The happy path an order walks through. Rejected and cancelled sit outside it. */
export const ORDER_FLOW: OrderStatus[] = [
  "draft",
  "submitted",
  "approved",
  "packed",
  "dispatched",
  "delivered",
];

export interface Company {
  _id: ObjectId;
  name: string;
  slug: string;
  createdAt: Date;
}

export interface User {
  _id: ObjectId;
  companyId: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export interface Warehouse {
  _id: ObjectId;
  companyId: ObjectId;
  name: string;
  code: string;
  city: string;
}

export interface Product {
  _id: ObjectId;
  companyId: ObjectId;
  sku: string;
  name: string;
  category: string;
  unitPrice: number;
  reorderLevel: number;
  createdAt: Date;
  /**
   * A product with stock history is never deleted: it is archived, so old
   * movements and old orders still point at something real. Archived products
   * drop out of the catalogue and the order form.
   */
  archived?: boolean;
  archivedAt?: Date;
}

export interface StockDoc {
  _id?: ObjectId;
  companyId: ObjectId;
  productId: ObjectId;
  warehouseId: ObjectId;
  available: number;
  reserved: number;
  updatedAt: Date;
}

export type MovementType = "inbound" | "adjustment" | "reserve" | "release" | "dispatch";

export interface StockMovement {
  _id?: ObjectId;
  companyId: ObjectId;
  productId: ObjectId;
  productName: string;
  warehouseId: ObjectId;
  warehouseCode: string;
  type: MovementType;
  availableDelta: number;
  reservedDelta: number;
  availableAfter: number;
  reservedAfter: number;
  reason: string;
  orderId?: ObjectId;
  orderNumber?: string;
  actorId: ObjectId;
  actorName: string;
  createdAt: Date;
}

export interface Customer {
  _id: ObjectId;
  companyId: ObjectId;
  name: string;
  code: string;
  city?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface OrderItem {
  productId: ObjectId;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  warehouseId: ObjectId;
  warehouseCode: string;
}

export interface TimelineEntry {
  status: OrderStatus;
  at: Date;
  by: ObjectId | null;
  byName: string;
  note?: string;
}

export interface Order {
  _id: ObjectId;
  companyId: ObjectId;
  orderNumber: string;
  customerId: ObjectId;
  customerName: string;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  notes?: string;
  createdBy: ObjectId;
  createdByName: string;
  timeline: TimelineEntry[];
  createdAt: Date;
  updatedAt: Date;
}

/** What a signed-in request carries. Built from the session, never from the request body. */
export interface Actor {
  userId: ObjectId;
  name: string;
  email: string;
  companyId: ObjectId;
  role: Role;
}

/** One company's own OpenRouter credentials. The key is stored encrypted only. */
export interface CompanyAiSettings {
  companyId: ObjectId;
  model?: string;
  keyCipher?: string;
  keyLast4?: string;
  keySavedAt?: Date;
  updatedAt: Date;
  updatedBy?: ObjectId;
}

export interface AssistantUsage {
  _id?: ObjectId;
  companyId: ObjectId;
  userId: ObjectId;
  model: string;
  /** Which key paid for the call: the company's own or the app's. */
  keySource: "company" | "app";
  keyLast4?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: "ok" | "error" | "rate_limited";
  errorMessage?: string;
  createdAt: Date;
}
