export const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function money(value: number) {
  return inr.format(value);
}

/**
 * Timestamps are always shown in India time.
 *
 * Without an explicit timeZone the formatter uses whatever zone the code runs
 * in: the Vercel server runs in UTC and the browser runs in IST, so the same
 * order printed two different times in two places. Worse, a client component
 * that formats a date during the server render and again in the browser gets
 * two different strings, which is what React reports as a hydration mismatch.
 * Pinning the zone fixes both.
 */
const IST = { timeZone: "Asia/Kolkata" } as const;

export function dateTime(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("en-IN", {
    ...IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString("en-IN", { ...IST, day: "2-digit", month: "short" });
}
