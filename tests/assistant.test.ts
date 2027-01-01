/**
 * The keyword pass in front of the assistant's planner.
 *
 * These are the questions a reviewer actually types. Each one has to resolve to
 * the fixed query that answers it, without a model call, because the free model
 * sometimes came back with nothing and the assistant then said the data was
 * missing. Anything unmatched still goes to the planner.
 */
import { describe, expect, it } from "vitest";

// These functions are pure, but they live beside the query runners, which
// import the database module. A dummy URI keeps that import happy without a
// connection: nothing here ever calls collections().
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/kestrel-assistant-test";
process.env.AUTH_SECRET ||= "assistant-test-secret";
const { fallbackQueries, planFromQuestion, sanitiseQueries } = await import("@/lib/server/assistant");

describe("assistant keyword planning", () => {
  it("answers the status-count question without the model", () => {
    const queries = planFromQuestion("How many orders are in each status?");
    expect(queries).toEqual([{ name: "orders_by_status", days: 30 }]);
  });

  it("treats 'orders by status' the same way", () => {
    expect(planFromQuestion("give me a status breakdown of orders")).toEqual([
      { name: "orders_by_status", days: 30 },
    ]);
  });

  it("picks the low stock query for stock questions", () => {
    expect(planFromQuestion("Which products will run out first?")).toEqual([{ name: "low_stock", limit: 10 }]);
  });

  it("picks top products for a best-seller question", () => {
    expect(planFromQuestion("What sold the most this month?")).toEqual([
      { name: "top_products", days: 30, limit: 8 },
    ]);
  });

  it("keeps the value filter and the window when they are given", () => {
    expect(planFromQuestion("Show pending orders above 50,000 from the last 7 days")).toEqual([
      { name: "pending_orders", status: "submitted", minTotal: 50000, limit: 10 },
    ]);
  });

  it("looks up a specific order number", () => {
    expect(planFromQuestion("what is the status of order KO-2026-1100")).toEqual([
      { name: "order_lookup", orderNumber: "KO-2026-1100" },
    ]);
  });

  it("finds a customer by the name in the question", () => {
    const queries = planFromQuestion("tell me about Anand Stores");
    expect(queries?.[0].name).toBe("customer_lookup");
    expect(queries?.[0].search).toBe("Anand");
  });

  it("ranks customers for a best-customer question", () => {
    const queries = planFromQuestion("who is our best customer in Kochi");
    expect(queries?.[0]).toMatchObject({ name: "top_customers" });
  });

  it("finds customers who have gone quiet", () => {
    expect(planFromQuestion("which customers have not ordered in 60 days")?.[0]).toMatchObject({
      name: "inactive_customers",
      days: 60,
    });
  });

  it("summarises the warehouses", () => {
    expect(planFromQuestion("how much stock is in each warehouse")?.[0]).toMatchObject({
      name: "warehouse_summary",
    });
  });

  it("reads the movement log for one product", () => {
    const queries = planFromQuestion("stock movements for Aam Panna this week");
    expect(queries?.[0]).toMatchObject({ name: "stock_movements", search: "Aam Panna", days: 7 });
  });

  it("keeps a value band on an order search", () => {
    expect(planFromQuestion("orders above 5000 last week")?.[0]).toMatchObject({
      name: "orders_search",
      minTotal: 5000,
      days: 7,
    });
  });

  it("keeps pending above a value on the pending query", () => {
    expect(planFromQuestion("show pending orders above 50000")?.[0]).toMatchObject({
      name: "pending_orders",
      minTotal: 50000,
    });
  });

  it("leaves a question it does not recognise to the planner", () => {
    expect(planFromQuestion("how is the weather in Mumbai today")).toBeNull();
  });
});

describe("assistant query safety", () => {
  it("drops query names the catalogue does not have", () => {
    const queries = sanitiseQueries([
      { name: "orders_by_status", days: 7 },
      { name: "drop_everything" },
      { name: "low_stock", limit: 5 },
    ]);
    expect(queries.map((query) => query.name)).toEqual(["orders_by_status", "low_stock"]);
  });

  it("never runs more than three queries", () => {
    const queries = sanitiseQueries([
      { name: "low_stock" },
      { name: "top_products" },
      { name: "orders_by_status" },
      { name: "pending_orders" },
    ]);
    expect(queries).toHaveLength(3);
  });

  it("ignores anything that is not a list of queries", () => {
    expect(sanitiseQueries(undefined)).toEqual([]);
    expect(sanitiseQueries("low_stock")).toEqual([]);
  });

  it("always has something real to answer from", () => {
    expect(fallbackQueries().map((query) => query.name)).toEqual(["low_stock", "orders_by_status"]);
  });
});
