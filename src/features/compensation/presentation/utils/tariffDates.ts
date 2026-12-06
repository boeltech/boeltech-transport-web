/** Fechas cortas es-MX para tarifas (`1 dic`, `1 dic 2027`). ISO `YYYY-MM-DD` sin zona. */

const SHORT_MONTH = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function parts(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return { year, month: month - 1, day };
}

/** `1 dic`; con `withYear`, `1 dic 2027`. */
export function formatTariffDay(iso: string, withYear = false): string {
  const p = parts(iso);
  const base = `${p.day} ${SHORT_MONTH[p.month]}`;
  return withYear ? `${base} ${p.year}` : base;
}

/** Días entre dos fechas ISO (b − a). */
export function tariffDayNumber(iso: string): number {
  const p = parts(iso);
  return Date.UTC(p.year, p.month, p.day) / 86_400_000;
}

/** `iso` más `days` días (puede ser negativo). */
export function shiftTariffDay(iso: string, days: number): string {
  const d = new Date((tariffDayNumber(iso) + days) * 86_400_000);
  return d.toISOString().slice(0, 10);
}
