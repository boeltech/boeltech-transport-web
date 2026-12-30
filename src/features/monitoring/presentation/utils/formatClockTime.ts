const CLOCK = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const SHORT_DATE = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
});

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** «10 ene, 18:05». */
export function formatShortDateTime(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? `${SHORT_DATE.format(date)}, ${CLOCK.format(date)}` : "—";
}

export function isSameDay(
  iso: string | null | undefined,
  nowMs: number,
): boolean {
  return parse(iso)?.toDateString() === new Date(nowMs).toDateString();
}

/** «13:38»; agrega la fecha si no es del mismo día, para no leer ayer como hoy. */
export function formatClockTime(
  iso: string | null | undefined,
  nowMs: number,
): string {
  const date = parse(iso);
  if (!date) return "—";
  return isSameDay(iso, nowMs)
    ? CLOCK.format(date)
    : formatShortDateTime(iso);
}
