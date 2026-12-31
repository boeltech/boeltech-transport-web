import { toMexicoDayKey } from "@shared/utils/dateUtils";

/** Monitoreo muestra la hora del Centro, sin importar la zona de la computadora. */
export const CENTRAL_TIME_ZONE = "America/Mexico_City";

const CLOCK = new Intl.DateTimeFormat("es-MX", {
  timeZone: CENTRAL_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const SHORT_DATE = new Intl.DateTimeFormat("es-MX", {
  timeZone: CENTRAL_TIME_ZONE,
  day: "numeric",
  month: "short",
});

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** «18:05», sin fecha. */
export function formatClock(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? CLOCK.format(date) : "—";
}

/** «10 ene». */
export function formatShortDate(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? SHORT_DATE.format(date) : "—";
}

/** «10 ene, 18:05». */
export function formatShortDateTime(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? `${SHORT_DATE.format(date)}, ${CLOCK.format(date)}` : "—";
}

/** Mismo día del Centro. */
export function isSameDay(
  iso: string | null | undefined,
  nowMs: number,
): boolean {
  const date = parse(iso);
  return (
    date != null &&
    toMexicoDayKey(date.toISOString()) ===
      toMexicoDayKey(new Date(nowMs).toISOString())
  );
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
