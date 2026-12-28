import { alignToSalaryPeriod, type SalaryPeriodKind } from "@features/settlements/application";
import type {
  AssignmentPayRhythm,
  AssignmentTimelineSegment,
  BatchAssignmentConflict,
  TemplateDeactivationImpact,
} from "../../domain/entities";
import { COMPENSATION_ERROR_CODES } from "../../domain/enums";
import { shiftTariffDay } from "./tariffDates";

/**
 * «Cambiar de tarifa» (TEC-A F2 · D4/D5): cada operador conserva su «Desde»
 * sugerido (inicio de periodo sin pagar). Como el lote del API lleva una sola
 * fecha, se arma un lote por fecha.
 */

export interface TariffChangeGroup {
  readonly effectiveFrom: string;
  readonly employeeIds: readonly string[];
}

export type TariffFromChoice = "suggested" | "next" | "current" | "other";
export type MidPeriodChoice = "next" | "period_start";

export interface TariffPeriodBounds {
  readonly start: string;
  readonly end: string;
}

/** Hay tramo previo en el preview (`closed` / `unchanged`) = historial tarifario. */
export function hasPriorTariffSegment(
  timeline: readonly { change: string }[] | null | undefined,
): boolean {
  return (timeline ?? []).some((s) => s.change === "closed" || s.change === "unchanged");
}

type TimelineSegment = Pick<AssignmentTimelineSegment, "change" | "effectiveFrom" | "effectiveTo">;

/**
 * Tramo vigente hoy en la sonda (el lote simulado empieza hoy). El timeline trae todo el
 * historial del más antiguo al más nuevo: no basta con tomar el primero. El que se cierra
 * llega ya con fin = ayer, así que se reconoce por `closed`, no por su fecha de fin.
 */
export function currentTariffSegment<T extends TimelineSegment>(
  timeline: readonly T[] | null | undefined,
  today: string,
): T | null {
  const started = (timeline ?? []).filter((s) => s.change !== "new" && s.effectiveFrom <= today);
  return (
    started.find((s) => s.change === "closed") ??
    started.find((s) => s.effectiveTo === null || s.effectiveTo >= today) ??
    null
  );
}

/**
 * Tramo vigente cuando el API omite al operador (`timeline` vacío): días ya pagados o una
 * asignación que empieza hoy. Un cambio programado también choca, pero aún no es su tarifa.
 */
export function currentTariffFromConflict(
  conflict: BatchAssignmentConflict | null | undefined,
  today: string,
): Pick<
  AssignmentTimelineSegment,
  "templateId" | "templateName" | "templateVersion" | "effectiveFrom"
> | null {
  if (
    !conflict?.existingTemplateId ||
    !conflict.existingTemplateName ||
    conflict.existingTemplateVersion == null ||
    !conflict.existingEffectiveFrom
  ) {
    return null;
  }
  if (conflict.existingEffectiveFrom > today) return null;
  if (conflict.existingEffectiveTo && conflict.existingEffectiveTo < today) return null;
  return {
    templateId: conflict.existingTemplateId,
    templateName: conflict.existingTemplateName,
    templateVersion: conflict.existingTemplateVersion,
    effectiveFrom: conflict.existingEffectiveFrom,
  };
}

/**
 * Choque con una tarifa que empieza el mismo día o después de la fecha elegida (ST-3, ST-21):
 * `scheduled` si aún no empieza (se puede reemplazar) o `in_use` si ya empezó (hoy cuenta).
 * Sin su fecha no se puede saber: se trata como en uso, que nunca cancela nada.
 */
export function laterTariffConflictKind(
  conflict:
    | (Pick<BatchAssignmentConflict, "reason" | "existingEffectiveFrom"> & { code?: string })
    | null
    | undefined,
  today: string,
): "scheduled" | "in_use" | null {
  // Se pidió reemplazarla y el API dice que ya empezó o ya se usó: manda `code` sin `reason`.
  if (
    conflict &&
    !conflict.reason &&
    (conflict.code === COMPENSATION_ERROR_CODES.ASSIGNMENT_NOT_SCHEDULED ||
      conflict.code === COMPENSATION_ERROR_CODES.ASSIGNMENT_IN_USE)
  ) {
    return "in_use";
  }
  if (conflict?.reason !== "previous_starts_on_or_after") return null;
  return conflict.existingEffectiveFrom && conflict.existingEffectiveFrom > today
    ? "scheduled"
    : "in_use";
}

/** Primer inicio de periodo posterior a la tarifa en uso y no anterior al mínimo sin pagar. */
export function nextStartAfterTariff(
  inUseFrom: string,
  payRhythm: AssignmentPayRhythm | SalaryPeriodKind | null | undefined,
  minEffectiveFrom: string | null | undefined,
): string | null {
  const next = nextPeriodStartAfter(inUseFrom, payRhythm);
  if (!next || !minEffectiveFrom || next >= minEffectiveFrom) return next;
  const period = periodContainingDate(minEffectiveFrom, payRhythm);
  if (!period) return null;
  return period.start === minEffectiveFrom ? minEffectiveFrom : shiftTariffDay(period.end, 1);
}

/** Primera fecha que sirve para todos: el mínimo más tardío. */
export function latestMinEffectiveFrom(
  minEffectiveFrom: ReadonlyMap<string, string | null>,
): string | null {
  let latest: string | null = null;
  for (const date of minEffectiveFrom.values()) {
    if (date && (latest === null || date > latest)) latest = date;
  }
  return latest;
}

/** Última tarifa que terminó antes de hoy (Reasignar: «tuvo … hasta …»). */
export function lastEndedTariffSegment<T extends TimelineSegment>(
  timeline: readonly T[] | null | undefined,
  today: string,
): T | null {
  return (timeline ?? []).reduce<T | null>((latest, s) => {
    if (s.change !== "unchanged" || s.effectiveTo === null || s.effectiveTo >= today) return latest;
    return latest?.effectiveTo && latest.effectiveTo >= s.effectiveTo ? latest : s;
  }, null);
}

/**
 * PrimeraTarifa solo sin historial en timeline.
 * `mode=assign` / `no_template` no bastan si el preview cierra o deja un tramo previo.
 */
export function isFirstTariffAssignment(opts: {
  timeline: readonly { change: string }[] | null | undefined;
  modeAssign: boolean;
  firstUnpaidTripDay?: string | null;
}): boolean {
  if (hasPriorTariffSegment(opts.timeline)) return false;
  return opts.modeAssign || Boolean(opts.firstUnpaidTripDay);
}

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

/** Periodo del ritmo que contiene `date` (mismo criterio que el API). */
export function periodContainingDate(
  date: string,
  payRhythm: AssignmentPayRhythm | SalaryPeriodKind | null | undefined,
): TariffPeriodBounds | null {
  if (!payRhythm) return null;
  const period = alignToSalaryPeriod(payRhythm, date);
  return { start: period.periodStart, end: period.periodEnd };
}

/** Primer día del periodo siguiente al que contiene `date`. */
export function nextPeriodStartAfter(
  date: string,
  payRhythm: AssignmentPayRhythm | SalaryPeriodKind | null | undefined,
): string | null {
  const period = periodContainingDate(date, payRhythm);
  return period ? shiftTariffDay(period.end, 1) : null;
}

/** Fecha dentro del periodo y distinta de su inicio (aviso D4, solo UX). */
export function isMidPeriod(
  date: string,
  currentPeriod: TariffPeriodBounds | null | undefined,
): boolean {
  if (!currentPeriod?.start || !currentPeriod.end) return false;
  return date > currentPeriod.start && date <= currentPeriod.end;
}

/**
 * Mitad de periodo para una fecha arbitraria: usa el periodo que la contiene
 * (no solo el periodo del «sugerido» / probe con hoy).
 */
export function midPeriodForDate(
  date: string | null | undefined,
  payRhythm: AssignmentPayRhythm | SalaryPeriodKind | null | undefined,
  fallbackPeriod?: TariffPeriodBounds | null,
): { mid: boolean; period: TariffPeriodBounds | null; nextStart: string | null } {
  if (!date) return { mid: false, period: fallbackPeriod ?? null, nextStart: null };
  const period = periodContainingDate(date, payRhythm) ?? fallbackPeriod ?? null;
  const nextStart = period ? shiftTariffDay(period.end, 1) : null;
  return { mid: isMidPeriod(date, period), period, nextStart };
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
  currentPeriod: TariffPeriodBounds | null;
  /** Inicio del periodo de ritmo que contiene hoy (chip «periodo actual» en PrimeraTarifa). */
  todayPeriodStart?: string | null;
}): string | null {
  if (opts.choice === "suggested") return null;
  if (opts.choice === "next") return opts.nextPeriodStart;
  if (opts.choice === "current") return opts.todayPeriodStart ?? null;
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
