/**
 * Atrasos uno por uno: sumar, restar o sacar una semana del corte. Los ajustes viven en
 * la página y viajan con el envío; sus importes salen siempre de la vista previa del API.
 */

import type { PayRunDetail, PayRunGroup, PayRunLine, PayRunOperator } from "./payRun";

export interface PayRunCustomItem {
  /** Suma → `bonus`; resta → `adjustment` con `isDeduction`. */
  readonly itemType: "bonus" | "adjustment";
  readonly description: string;
  readonly amount: number;
  readonly isDeduction?: boolean;
}

export interface PayRunLineAdjustment {
  readonly employeeId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  /** Sacada del corte; excluye a `customItems`. */
  readonly exclude?: boolean;
  /** 1 a 20. */
  readonly customItems?: readonly PayRunCustomItem[];
}

export const PAY_RUN_CUSTOM_ITEMS_MAX = 20;

/** Ajustes por operador; sin entrada = tal como lo calculó Tlamx. */
export type PayRunAdjustments = ReadonlyMap<string, readonly PayRunLineAdjustment[]>;

/** Resultado de la vista previa de un operador. */
export interface PayRunOperatorPreview {
  readonly status: "loading" | "ready" | "error";
  readonly operator?: PayRunOperator;
}

/** Lo que la página muestra de los ajustes de un operador. */
export interface PayRunOperatorAdjustment {
  /** `removed`: se sacaron todas sus semanas y no entra al corte. */
  readonly status: "loading" | "ready" | "error" | "removed";
  readonly lines: readonly PayRunLineAdjustment[];
  /** Semanas sacadas, como estaban en el corte. */
  readonly removedLines: readonly PayRunLine[];
}

type LinePeriod = Pick<PayRunLine, "periodStart" | "periodEnd">;

export function isSamePeriod(a: LinePeriod, b: LinePeriod): boolean {
  return a.periodStart === b.periodStart && a.periodEnd === b.periodEnd;
}

export function payRunLineKey(employeeId: string, line: LinePeriod): string {
  return `${employeeId}|${line.periodStart}|${line.periodEnd}`;
}

/** Sin folio y con algo que pagar: un pago ya creado no se toca desde el corte. */
export function isAdjustableLine(line: PayRunLine): boolean {
  return line.settlementId === null && line.effect !== "excluded";
}

type AdjustableOperator = PayRunOperator & { readonly adjustment?: PayRunOperatorAdjustment };

/** Las semanas del operador en orden, también las que se sacaron del corte. */
export function operatorWeeks(operator: AdjustableOperator): readonly PayRunLine[] {
  const removed = operator.adjustment?.removedLines ?? [];
  if (removed.length === 0) return operator.lines;
  return [...operator.lines, ...removed].sort((a, b) =>
    a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0,
  );
}

/** Trae atrasos por crear, o ya se le ajustó algo: «Ajustar» aplica a todas sus semanas. */
export function canAdjustOperator(operator: AdjustableOperator): boolean {
  return (
    operator.adjustment !== undefined ||
    operator.lines.some((line) => line.isArrears && isAdjustableLine(line))
  );
}

export function adjustmentOfLine(
  operator: AdjustableOperator,
  line: LinePeriod,
): PayRunLineAdjustment | null {
  return operator.adjustment?.lines.find((item) => isSamePeriod(item, line)) ?? null;
}

function operatorsOf(run: PayRunDetail): PayRunOperator[] {
  return [...run.groups.attention, ...run.groups.ready, ...run.groups.excluded];
}

/** Cambia el ajuste de una semana; `null` la deja como la calculó Tlamx. */
export function withLineAdjustment(
  lines: readonly PayRunLineAdjustment[],
  period: LinePeriod,
  next: PayRunLineAdjustment | null,
): PayRunLineAdjustment[] {
  return [...lines.filter((line) => !isSamePeriod(line, period)), ...(next ? [next] : [])].sort(
    (a, b) => (a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0),
  );
}

export function setLineAdjustment(
  adjustments: PayRunAdjustments,
  employeeId: string,
  period: LinePeriod,
  next: PayRunLineAdjustment | null,
): PayRunAdjustments {
  const lines = withLineAdjustment(adjustments.get(employeeId) ?? [], period, next);
  const result = new Map(adjustments);
  if (lines.length > 0) result.set(employeeId, lines);
  else result.delete(employeeId);
  return result;
}

/** Quita los ajustes que no cumplen; la misma referencia si no cambió nada. */
export function filterAdjustments(
  adjustments: PayRunAdjustments,
  keep: (line: PayRunLineAdjustment) => boolean,
): PayRunAdjustments {
  let changed = false;
  const result = new Map<string, readonly PayRunLineAdjustment[]>();
  for (const [employeeId, lines] of adjustments) {
    const kept = lines.filter(keep);
    if (kept.length !== lines.length) changed = true;
    if (kept.length > 0) result.set(employeeId, kept.length === lines.length ? lines : kept);
  }
  return changed ? result : adjustments;
}

/** Solo los que todavía aplican: su semana sigue en el corte y sin folio. */
export function activeAdjustments(
  adjustments: PayRunAdjustments,
  run: PayRunDetail,
): PayRunAdjustments {
  if (adjustments.size === 0) return adjustments;
  const adjustable = new Set(
    operatorsOf(run).flatMap((operator) =>
      operator.lines
        .filter(isAdjustableLine)
        .map((line) => payRunLineKey(operator.employeeId, line)),
    ),
  );
  return filterAdjustments(adjustments, (line) =>
    adjustable.has(payRunLineKey(line.employeeId, line)),
  );
}

function isRemoved(line: PayRunLine, lines: readonly PayRunLineAdjustment[]): boolean {
  return lines.some((adjustment) => adjustment.exclude && isSamePeriod(adjustment, line));
}

/** No le queda ningún pago en el corte: ni por crear ni con folio. */
export function isFullyRemoved(
  operator: PayRunOperator,
  lines: readonly PayRunLineAdjustment[],
): boolean {
  const payable = operator.lines.filter((line) => line.effect !== "excluded");
  return payable.length > 0 && payable.every((line) => isRemoved(line, lines));
}

/** Operadores cuyo importe hay que pedir al API. */
export function adjustmentsToPreview(
  adjustments: PayRunAdjustments,
  run: PayRunDetail,
): Array<{ employeeId: string; lineAdjustments: readonly PayRunLineAdjustment[] }> {
  return operatorsOf(run).flatMap((operator) => {
    const lines = adjustments.get(operator.employeeId);
    return lines && !isFullyRemoved(operator, lines)
      ? [{ employeeId: operator.employeeId, lineAdjustments: lines }]
      : [];
  });
}

/** Vista previa sin las semanas sacadas, aunque el API las devuelva marcadas. */
export function previewWithoutRemoved(
  preview: PayRunOperator,
  lines: readonly PayRunLineAdjustment[],
): PayRunOperator {
  return { ...preview, lines: preview.lines.filter((line) => !isRemoved(line, lines)) };
}

export interface AdjustedPayRun {
  readonly run: PayRunDetail;
  readonly byEmployee: ReadonlyMap<string, PayRunOperatorAdjustment>;
}

/**
 * El corte con los operadores ajustados en lugar de los originales. Sin vista previa no
 * hay importe nuevo: el operador queda marcado y la página no lo envía.
 */
export function applyPayRunAdjustments(
  run: PayRunDetail,
  adjustments: PayRunAdjustments,
  previews: ReadonlyMap<string, PayRunOperatorPreview>,
): AdjustedPayRun {
  const byEmployee = new Map<string, PayRunOperatorAdjustment>();
  if (adjustments.size === 0) return { run, byEmployee };

  const groups: Record<PayRunGroup, PayRunOperator[]> = { attention: [], ready: [], excluded: [] };
  const place = (group: PayRunGroup, operator: PayRunOperator) =>
    groups[group].push({ ...operator, group });

  for (const original of operatorsOf(run)) {
    const lines = adjustments.get(original.employeeId);
    if (!lines) {
      groups[original.group].push(original);
      continue;
    }
    const removedLines = original.lines.filter((line) => isRemoved(line, lines));
    const setStatus = (status: PayRunOperatorAdjustment["status"]) =>
      byEmployee.set(original.employeeId, { status, lines, removedLines });
    const withoutRemoved: PayRunOperator = {
      ...original,
      lines: original.lines.filter((line) => !isRemoved(line, lines)),
    };

    if (isFullyRemoved(original, lines)) {
      setStatus("removed");
      place("excluded", {
        ...withoutRemoved,
        arrearsPeriods: 0,
        estimatedNet: 0,
        suggestedAdvanceDeduction: 0,
        warnings: [],
        primaryReason: null,
      });
      continue;
    }
    const preview = previews.get(original.employeeId);
    if (preview?.status === "error") {
      setStatus("error");
      place("attention", withoutRemoved);
    } else if (preview?.operator) {
      setStatus("ready");
      place(preview.operator.group, previewWithoutRemoved(preview.operator, lines));
    } else {
      setStatus("loading");
      place(original.group, withoutRemoved);
    }
  }
  return { run: { ...run, groups }, byEmployee };
}

/** Lo que se envía: solo de quienes entran al corte. */
export function lineAdjustmentsToSend(
  adjustments: PayRunAdjustments,
  employeeIds: readonly string[],
): PayRunLineAdjustment[] {
  return employeeIds.flatMap((employeeId) => [...(adjustments.get(employeeId) ?? [])]);
}

export interface PayRunAdjustmentCounts {
  readonly adjusted: number;
  readonly removed: number;
}

export function countAdjustments(
  lines: Iterable<PayRunLineAdjustment>,
): PayRunAdjustmentCounts {
  let adjusted = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.exclude) removed += 1;
    else adjusted += 1;
  }
  return { adjusted, removed };
}
