import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { OrderFailure } from "./orders";
import { StockFailure } from "./stock";
import { Unauthorized } from "./auth-error";

/**
 * One place that turns our own errors into HTTP responses, so every route
 * answers a failure in the same shape: { error, code, detail }.
 */
export function fail(error: unknown) {
  if (error instanceof ZodError) {
    const first = error.issues[0];
    return NextResponse.json(
      {
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "That input is not valid.",
        code: "invalid_input",
      },
      { status: 400 },
    );
  }
  if (error instanceof Unauthorized) {
    return NextResponse.json({ error: error.message, code: "unauthorized" }, { status: 401 });
  }
  if (error instanceof OrderFailure) {
    const status =
      error.code === "forbidden"
        ? 403
        : error.code === "not_found"
          ? 404
          : error.code === "invalid_input"
            ? 400
            : 409;
    return NextResponse.json({ error: error.message, code: error.code, detail: error.detail }, { status });
  }
  if (error instanceof StockFailure) {
    return NextResponse.json(
      { error: error.message, code: error.code, detail: error.detail },
      { status: 409 },
    );
  }
  console.error("Unhandled route error", error);
  return NextResponse.json({ error: "Something went wrong on our side." }, { status: 500 });
}
