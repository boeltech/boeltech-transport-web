/**
 * Formatea próximo corte civil (YYYY-MM-DD) a etiqueta patio (p. ej. «jue 19 nov»).
 * Duplicado deliberado de finance/formatNextCutLabel para no cruzar presentation↔presentation.
 */
const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;
const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export function formatClientNextCutLabel(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null;
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d, 18, 0, 0));
  if (Number.isNaN(dt.getTime())) return null;
  const weekday = WEEKDAYS[dt.getUTCDay()] ?? "";
  const month = MONTHS[m - 1] ?? "";
  return `${weekday} ${d} ${month}`;
}
