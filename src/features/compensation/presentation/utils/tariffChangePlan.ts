import type { TemplateDeactivationImpact } from "../../domain/entities";

/**
 * «Cambiar de tarifa» (TEC-A F2 · D4/D5): cada operador conserva su «Desde»
 * sugerido (inicio de periodo sin pagar). Como el lote del API lleva una sola
 * fecha, se arma un lote por fecha.
 */

export interface TariffChangeGroup {
  readonly effectiveFrom: string;
  readonly employeeIds: readonly string[];
}

export type TariffFromChoice = "suggested" | "next" | "other";
export type MidPeriodChoice = "next" | "period_start";

/**
 * @param employeeIds operadores en el orden elegido
 * @param suggested «Desde» sugerido por operador (del preview); falta = `fallback`
 * @param override fecha que la persona escribió para todos; `null` = la sugerida de cada uno
 */
export function planTariffChange(
  employeeIds: readonly string[],
  suggested: ReadonlyMap<string, string | null>,
  override: string | null,
  fallback: string,
): TariffChangeGroup[] {
  const byDate = new Map<string, string[]>();
  for (const id of new Set(employeeIds)) {
    const date = override ?? suggested.get(id) ?? fallback;
    const list = byDate.get(date) ?? [];
    list.push(id);
    byDate.set(date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([effectiveFrom, ids]) => ({ effectiveFrom, employeeIds: ids }));
}

/**
 * Una fecha escrita no puede caer antes del mínimo sin pagar (`minEffectiveFrom`).
 * Si el API anterior no manda mínimo, cae al sugerido (comportamiento previo).
 */
export function overrideTooEarly(
  override: string | null,
  minEffectiveFrom: ReadonlyMap<string, string | null>,
): boolean {
  if (!override) return false;
  for (const date of minEffectiveFrom.values()) {
    if (date && override < date) return true;
  }
  return false;
}

/** Fecha dentro del periodo y distinta de su inicio (aviso D4, solo UX). */
export function isMidPeriod(
  date: string,
  currentPeriod: { start: string; end: string } | null | undefined,
): boolean {
  if (!currentPeriod?.start || !currentPeriod.end) return false;
  return date > currentPeriod.start && date <= currentPeriod.end;
}

/**
 * Resuelve la fecha efectiva común (o `null` = cada uno con su sugerida).
 * En mitad de periodo, si aún no hay salida elegida, usa «siguiente» (default del diseño).
 */
export function resolveChosenEffectiveFrom(opts: {
  choice: TariffFromChoice;
  otherDate: string | null;
  midPeriodChoice: MidPeriodChoice | null;
  nextPeriodStart: string | null;
  currentPeriod: { start: string; end: string } | null;
}): string | null {
  if (opts.choice === "suggested") return null;
  if (opts.choice === "next") return opts.nextPeriodStart;
  const date = opts.otherDate;
  if (!date) return null;
  if (!isMidPeriod(date, opts.currentPeriod)) return date;
  const exit = opts.midPeriodChoice ?? "next";
  if (exit === "next") return opts.nextPeriodStart;
  return opts.currentPeriod?.start ?? date;
}

export interface TariffChangeOperatorRef {
  readonly employeeId: string;
  readonly fullName: string | null;
}

/** Operadores que se quedan sin tarifa al desactivar (vigentes y programados), sin repetir. */
export function operatorsLeftWithoutTariff(impact: TemplateDeactivationImpact): TariffChangeOperatorRef[] {
  const seen = new Set<string>();
  const operators: TariffChangeOperatorRef[] = [];
  for (const row of [...impact.active, ...impact.scheduled]) {
    if (seen.has(row.employeeId)) continue;
    seen.add(row.employeeId);
    operators.push({ employeeId: row.employeeId, fullName: row.employeeFullName });
  }
  return operators;
}
