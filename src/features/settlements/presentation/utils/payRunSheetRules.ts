/** Reglas puras de los Sheets de la corrida (F7): «Registrar pago» y «Configurar días de pago». */

/** Fecha real del pago a instante ISO: hoy = ahora; otro día = mediodía en México. */
export function disbursedAtFor(paidOn: string, today: string, now: Date = new Date()): string {
  return paidOn === today ? now.toISOString() : `${paidOn}T12:00:00-06:00`;
}

export const OFFSET_PERIOD_END = "period_end";
export const OFFSET_CUSTOM = "custom";

export interface OffsetDraft {
  readonly mode: typeof OFFSET_PERIOD_END | typeof OFFSET_CUSTOM;
  readonly days: string;
}

export function offsetDraft(value: number | null): OffsetDraft {
  return value === null ? { mode: OFFSET_PERIOD_END, days: "" } : { mode: OFFSET_CUSTOM, days: String(value) };
}

/** `null` = último día del periodo; número entre 0 y `max`; `undefined` = inválido. */
export function parseOffset(draft: OffsetDraft, max: number): number | null | undefined {
  if (draft.mode === OFFSET_PERIOD_END) return null;
  if (!/^\d+$/.test(draft.days.trim())) return undefined;
  const n = Number(draft.days.trim());
  return n >= 0 && n <= max ? n : undefined;
}
