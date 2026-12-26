import { formatPayDay } from "./payRunFormat";

/** `Monterrey – Nuevo Laredo` */
export function formatRoute(origin: string | null, destination: string | null): string {
  return [origin, destination].filter(Boolean).join(" – ") || "—";
}

/** `lun 16 nov 2026` */
export function formatPaidOn(iso: string): string {
  return `${formatPayDay(iso).toLowerCase()} ${iso.slice(0, 4)}`;
}

export const PAID_DATE_FILTERS = ["any", "this_month", "last_month", "last_3_months"] as const;
export type PaidDateFilter = (typeof PAID_DATE_FILTERS)[number];

export function isPaidDateFilter(value: string | undefined): value is PaidDateFilter {
  return PAID_DATE_FILTERS.some((option) => option === value);
}

/** Día `day` del mes a `offset` meses de `today`; día 0 = último del mes anterior. */
function monthDay(today: string, offset: number, day: number): string {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + offset, day)).toISOString().slice(0, 10);
}

/** Meses de calendario; «Últimos 3 meses» incluye el actual. */
export function paidDateRange(
  filter: PaidDateFilter,
  today: string,
): { paidFrom?: string; paidTo?: string } {
  switch (filter) {
    case "any":
      return {};
    case "this_month":
      return { paidFrom: monthDay(today, 0, 1), paidTo: today };
    case "last_month":
      return { paidFrom: monthDay(today, -1, 1), paidTo: monthDay(today, 0, 0) };
    case "last_3_months":
      return { paidFrom: monthDay(today, -2, 1), paidTo: today };
  }
}
