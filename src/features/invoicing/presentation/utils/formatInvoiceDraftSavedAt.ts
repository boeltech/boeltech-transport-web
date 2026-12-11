/**
 * A1-F2 — «Guardado hoy HH:mm» o «Guardado {día mes año}, HH:mm» (zona CDMX).
 */

const MEXICO_TIMEZONE = "America/Mexico_City";

function mexicoCalendarParts(iso: string): {
  y: number;
  m: number;
  d: number;
  time: string;
} | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MEXICO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const y = Number(get("year"));
  const m = Number(get("month"));
  const d = Number(get("day"));
  const hour = get("hour").padStart(2, "0");
  const minute = get("minute").padStart(2, "0");
  if (!y || !m || !d) return null;
  return { y, m, d, time: `${hour}:${minute}` };
}

function isSameMexicoCalendarDay(a: string, b: Date): boolean {
  const left = mexicoCalendarParts(a);
  const right = mexicoCalendarParts(b.toISOString());
  if (!left || !right) return false;
  return left.y === right.y && left.m === right.m && left.d === right.d;
}

/** Solo la marca temporal (sin «Guardado» ni usuario). */
export function formatInvoiceDraftSavedWhen(
  updatedAt: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!updatedAt?.trim()) return null;
  const parts = mexicoCalendarParts(updatedAt);
  if (!parts) return null;
  if (isSameMexicoCalendarDay(updatedAt, now)) {
    return `hoy ${parts.time}`;
  }
  const dayLabel = new Date(updatedAt).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: MEXICO_TIMEZONE,
  });
  return `${dayLabel} ${parts.time}`;
}

export function formatInvoiceDraftSavedLabel(opts: {
  updatedAt: string | null | undefined;
  userName: string | null | undefined;
  now?: Date;
}): string | null {
  const when = formatInvoiceDraftSavedWhen(opts.updatedAt, opts.now);
  if (!when) return null;
  const name = opts.userName?.trim();
  return name ? `Guardado ${when} · ${name}` : `Guardado ${when}`;
}
