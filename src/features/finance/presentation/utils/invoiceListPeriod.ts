/**
 * R3/R7 — rangos de emisión para Facturas (mes / portal 6·12·todo).
 */

export type PortalPeriodId = "6m" | "12m" | "all";

export type StaffMonthFilterId = "current" | "all" | string;

/** `YYYY-MM-DD` en calendario local. */
export function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** Meses recientes inclusivos (`count` atrás desde `fromKey`), más reciente primero. */
export function recentMonthKeys(
  countBack: number,
  fromKey = currentMonthKey(),
): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(fromKey);
  if (!match) return [fromKey];
  let year = Number(match[1]);
  let monthIndex = Number(match[2]) - 1;
  const keys: string[] = [];
  for (let i = 0; i <= countBack; i += 1) {
    keys.push(`${year}-${String(monthIndex + 1).padStart(2, "0")}`);
    monthIndex -= 1;
    if (monthIndex < 0) {
      monthIndex = 11;
      year -= 1;
    }
  }
  return keys;
}

export function monthBounds(yyyyMm: string): {
  dateFrom: string;
  dateTo: string;
} | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) return null;
  const from = new Date(year, monthIndex, 1);
  const to = new Date(year, monthIndex + 1, 0);
  return { dateFrom: toYmd(from), dateTo: toYmd(to) };
}

export function monthsAgoBounds(
  months: number,
  now = new Date(),
): { dateFrom: string; dateTo: string } {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(to);
  from.setMonth(from.getMonth() - months);
  return { dateFrom: toYmd(from), dateTo: toYmd(to) };
}

export function resolvePortalPeriodBounds(
  period: PortalPeriodId,
  now = new Date(),
): { dateFrom?: string; dateTo?: string } {
  if (period === "all") return {};
  if (period === "12m") return monthsAgoBounds(12, now);
  return monthsAgoBounds(6, now);
}

export function resolveStaffMonthBounds(
  month: StaffMonthFilterId,
  now = new Date(),
): { dateFrom?: string; dateTo?: string } {
  if (month === "all") return {};
  const key = month === "current" ? currentMonthKey(now) : month;
  return monthBounds(key) ?? {};
}

/** Etiqueta corta «nov 2026» para chips / select. */
export function formatMonthLabel(yyyyMm: string, locale = "es-MX"): string {
  const bounds = monthBounds(yyyyMm);
  if (!bounds) return yyyyMm;
  const date = new Date(`${bounds.dateFrom}T12:00:00`);
  return date.toLocaleDateString(locale, { month: "short", year: "numeric" });
}

/**
 * W23 — mes largo para el pie de la lista («noviembre»); con año solo si no es
 * el año en curso («noviembre 2025»).
 */
export function formatMonthLongLabel(
  yyyyMm: string,
  now = new Date(),
  locale = "es-MX",
): string {
  const bounds = monthBounds(yyyyMm);
  if (!bounds) return yyyyMm;
  const date = new Date(`${bounds.dateFrom}T12:00:00`);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(
    locale,
    sameYear ? { month: "long" } : { month: "long", year: "numeric" },
  );
}
