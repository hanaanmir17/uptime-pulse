/**
 * lib/format.ts
 *
 * Deterministic date/time formatting for display. Plain `Date#toLocaleString()`
 * depends on the runtime's default locale and timezone, which can differ
 * between the Node server process and a browser's JS engine - React then
 * flags a hydration mismatch when the same server-rendered text comes out
 * differently on each side. Pinning an explicit locale and timeZone here
 * makes the output identical everywhere, regardless of where it runs.
 *
 * Author: Hanaan Mir
 */

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return DATE_TIME_FORMATTER.format(date);
}

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return DATE_FORMATTER.format(date);
}
