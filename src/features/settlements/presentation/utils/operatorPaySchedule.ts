import type { PayRunDetail, PayRunLine, PayRunOperator } from "../../domain/payRun";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatPayDay } from "./payRunFormat";

/** Próximo pago y desde cuándo se le debe a cada operador (addendum ADR-0085 F8, D15). */
export interface OperatorPaySchedule {
  /** Día en que se le paga; `null` si ninguna corrida lo hace. */
  readonly nextPay: string | null;
  /** Sin `nextPay`: está en una corrida, pero no se le puede pagar. */
  readonly withoutPay: boolean;
  /** Primer día de un periodo ya vencido sin pagar; `null` = al día. */
  readonly owedSince: string | null;
}

/**
 * Junta las corridas abiertas (una por ritmo) en un mapa por operador. Si un operador
 * aparece en dos ritmos, gana el día de pago más cercano y el adeudo más viejo.
 * El día lo decide el API; solo si no lo manda se deduce de las líneas.
 */
export function buildOperatorPaySchedule(
  runs: readonly PayRunDetail[],
): Map<string, OperatorPaySchedule> {
  const map = new Map<string, OperatorPaySchedule>();
  for (const run of runs) {
    for (const group of ["attention", "ready", "excluded"] as const) {
      for (const operator of run.groups[group]) {
        const owed = operator.lines
          .filter((line) => line.isArrears)
          .map((line) => line.periodStart)
          .sort()[0] ?? null;
        const { date, withoutPay } = nextPayIn(run, operator, group === "excluded");
        const prev = map.get(operator.employeeId);
        const nextPay = earliest(prev?.nextPay ?? null, date);
        map.set(operator.employeeId, {
          nextPay,
          withoutPay: nextPay === null && (withoutPay || prev?.withoutPay === true),
          owedSince: earliest(prev?.owedSince ?? null, owed),
        });
      }
    }
  }
  return map;
}

export interface OperatorNextPayLabel {
  readonly text: string;
  readonly muted: boolean;
}

/** Texto de «Próximo pago»: el mismo en Operadores, su ficha y la ficha de la tarifa. */
export function formatOperatorNextPay(
  entry: OperatorPaySchedule | undefined,
): OperatorNextPayLabel {
  if (entry?.nextPay) return { text: formatPayDay(entry.nextPay), muted: false };
  return {
    text: entry?.withoutPay ? "—" : settlementsCopy.operatorsList.notInPayRun,
    muted: true,
  };
}

function nextPayIn(
  run: PayRunDetail,
  operator: PayRunOperator,
  excluded: boolean,
): { date: string | null; withoutPay: boolean } {
  if (operator.nextPayDate !== undefined) {
    return { date: operator.nextPayDate, withoutPay: operator.nextPayDate === null };
  }
  const outcome = excluded ? "out" : resolveRunOutcome(operator);
  return { date: outcome === "pays" ? run.payDate : null, withoutPay: outcome === "blocked" };
}

/**
 * API anterior. Se decide por línea, no por la insignia: quien hoy no tiene tarifa puede tener
 * un periodo pagable. Todas excluidas por otro motivo = nada se le va a pagar.
 */
function resolveRunOutcome(operator: PayRunOperator): "pays" | "blocked" | "out" {
  const { lines } = operator;
  if (lines.length === 0 || lines.some(isPayableLine)) return "pays";
  return lines.some(lacksPayableTemplate) ? "blocked" : "out";
}

function isPayableLine(line: PayRunLine): boolean {
  return Boolean(line.settlementId || line.settlementNumber) || line.effect !== "excluded";
}

function lacksPayableTemplate(line: PayRunLine): boolean {
  return (
    line.primaryReason === "no_payable_template" ||
    line.warnings.some((warning) => warning.code === "no_payable_template")
  );
}

function earliest(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}
