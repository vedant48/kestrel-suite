import { API_BASE } from "./config";
import type { OrderDetail, OrderRow, ProductRow } from "./types";

/** A failed call, carrying the message the server sent so the phone repeats it word for word. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check the connection.", 0);
  }

  const text = await response.text();
  const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!response.ok) {
    throw new ApiError(
      typeof body.error === "string" ? body.error : "Something went wrong.",
      response.status,
      typeof body.code === "string" ? body.code : undefined,
    );
  }
  return body as T;
}

export const api = {
  signIn(email: string, password: string) {
    return request<{ token: string; user: { name: string; email: string; role: string } }>(
      "/api/mobile/auth",
      { method: "POST", body: JSON.stringify({ email, password }) },
    );
  },
  orders(token: string) {
    return request<{ rows: OrderRow[] }>("/api/mobile/orders", { token });
  },
  order(token: string, id: string) {
    return request<{ order: OrderDetail }>(`/api/mobile/orders/${id}`, { token });
  },
  act(token: string, id: string, action: "pack" | "dispatch") {
    return request<{ status: string; changed: boolean; orderNumber: string; message: string }>(
      `/api/mobile/orders/${id}/${action}`,
      { method: "POST", token },
    );
  },
  products(token: string, search: string) {
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return request<{ rows: ProductRow[] }>(`/api/mobile/products${query}`, { token });
  },
};
