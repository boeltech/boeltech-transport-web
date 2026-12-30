import { todayMexicoCity } from "./registerPaymentForm";

/** Mismo límite que el API (`SAAS_DUE_DATE_MAX_DAYS`). */
export const DUE_DATE_MAX_DAYS = 90;
export const DUE_DATE_REASON_MIN = 10;
export const DUE_DATE_REASON_MAX = 500;

const DAY_MS = 86_400_000;
const dayTime = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Días civiles de `from` a `to` (`YYYY-MM-DD`). */
export const daysBetween = (from: string, to: string) =>
  Math.round((dayTime(to) - dayTime(from)) / DAY_MS);

export function dueDateRange(now?: Date): { min: string; max: string } {
  const min = todayMexicoCity(now);
  return {
    min,
    max: new Date(dayTime(min) + DUE_DATE_MAX_DAYS * DAY_MS).toISOString().slice(0, 10),
  };
}

export function dueDateErrors(
  input: { date: string; reason: string; current: string | null },
  range: { min: string; max: string },
): { date?: string; reason?: string } {
  const errors: { date?: string; reason?: string } = {};
  if (!input.date) errors.date = "Elige la nueva fecha.";
  else if (input.date < range.min || input.date > range.max) {
    errors.date = `Elige una fecha entre hoy y ${DUE_DATE_MAX_DAYS} días a partir de hoy.`;
  } else if (input.date === input.current) errors.date = "El cobro ya vence ese día.";
  const length = input.reason.trim().length;
  if (length < DUE_DATE_REASON_MIN || length > DUE_DATE_REASON_MAX) {
    errors.reason = `Escribe el motivo, de ${DUE_DATE_REASON_MIN} a ${DUE_DATE_REASON_MAX} caracteres.`;
  }
  return errors;
}
