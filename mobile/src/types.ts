/** Shapes returned by the mobile endpoints. Kept flat so a screen never digs through the API. */
export interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  total: number;
  units: number;
  lines: number;
  warehouses: string[];
  createdAt: string;
}

export interface OrderLine {
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  warehouseCode: string;
}

export interface TimelineEntry {
  status: string;
  at: string;
  byName: string;
  note: string | null;
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  total: number;
  notes: string | null;
  createdAt: string;
  items: OrderLine[];
  timeline: TimelineEntry[];
}

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  available: number;
  reserved: number;
  warehouses: { code: string; available: number; reserved: number }[];
}

export interface Session {
  token: string;
  name: string;
  email: string;
}
