/**
 * Anticipo que se descuenta en la corrida (QA-16 / QA-12). Una sola decisión por
 * operador: de ella salen el grupo, los montos visibles y lo que se envía.
 */

import type { DriverAdvance } from "./entities";
import type { PayRunLine, PayRunOperator, PayRunWritePayload } from "./payRun";

const DEDUCTIBLE_ADVANCE_STATUSES = new Set([
  "disbursed",
  "partially_applied",
]);

export type PayRunAdvancesSource =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly advances: readonly DriverAdvance[] };

export interface PayRunAdvanceDeduction {
  /** `exceeds`: el descuento supera el pago destino; no se envía hasta repartir. */
  readonly kind: "fits" | "exceeds";
  readonly advance: DriverAdvance;
  readonly target: { readonly periodStart: string; readonly periodEnd: string };
  /** Neto del pago destino antes del anticipo. */
  readonly capacity: number;
  readonly amount: number;
  readonly freeBalance: number;
  /** El monto es el tope por corte, no el saldo. */
  readonly cappedByPlan: boolean;
  readonly leavesZero: boolean;
  /** Otros anticipos libres que no se descuentan en este corte. */
  readonly others: { readonly count: number; readonly total: number };
}

export type PayRunAdvanceDecision =
  | {
      readonly kind: "none";
      readonly reason: "no_advance" | "no_tariff" | "target_exists" | "no_capacity";
    }
  | { readonly kind: "loading" }
  | { readonly kind: "unavailable" }
  | PayRunAdvanceDeduction;

export function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function freeBalanceOf(advance: DriverAdvance): number {
  return roundCents(
    Math.max(0, advance.availableBalance ?? advance.balanceRemaining),
  );
}

/**
 * Un anticipo admite una sola liquidación que lo reserve: con reserva viva el
 * API no deja descontarlo en otra, aunque le quede saldo disponible (QA-10).
 */
function isFree(advance: DriverAdvance): boolean {
  return (
    DEDUCTIBLE_ADVANCE_STATUSES.has(advance.status) &&
    (advance.reservedAmount ?? 0) <= 0 &&
    freeBalanceOf(advance) > 0
  );
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Mayor saldo; en empate, el entregado primero (sin fecha, al final). */
function compareAdvances(a: DriverAdvance, b: DriverAdvance): number {
  return (
    freeBalanceOf(b) - freeBalanceOf(a) ||
    Number(!a.disbursedAt) - Number(!b.disbursedAt) ||
    compareText(a.disbursedAt ?? "", b.disbursedAt ?? "") ||
    compareText(a.createdAt, b.createdAt) ||
    compareText(a.id, b.id)
  );
}

export function hasLineWarning(
  operator: PayRunOperator,
  code: PayRunLine["warnings"][number]["code"],
): boolean {
  return operator.lines.some(
    (line) =>
      line.primaryReason === code ||
      line.warnings.some((warning) => warning.code === code),
  );
}

/**
 * D11: pago donde el API descuenta (`pickMostRecentPayableLine`): el más reciente no
 * excluido. Cuentan los bloqueados y los que ya tienen folio.
 */
export function pickAdvanceTargetLine(
  lines: readonly PayRunLine[],
): PayRunLine | null {
  return lines.reduce<PayRunLine | null>((latest, line) => {
    if (line.effect === "excluded") return latest;
    if (!latest) return line;
    const order =
      compareText(line.periodEnd, latest.periodEnd) ||
      compareText(line.periodStart, latest.periodStart);
    return order > 0 ? line : latest;
  }, null);
}

/** C5/D11: un anticipo por operador, el libre con mayor saldo. Nunca reparte entre varios. */
export function decidePayRunAdvance(
  operator: PayRunOperator,
  source: PayRunAdvancesSource,
): PayRunAdvanceDecision {
  if (hasLineWarning(operator, "no_payable_template")) {
    return { kind: "none", reason: "no_tariff" };
  }
  const target = pickAdvanceTargetLine(operator.lines);
  if (!target) return { kind: "none", reason: "no_advance" };

  const capacity = roundCents(target.estimatedNet ?? 0);
  const hasOpenAdvance = hasLineWarning(operator, "open_advance");
  if (target.settlementId !== null) {
    return { kind: "none", reason: hasOpenAdvance ? "target_exists" : "no_advance" };
  }
  if (capacity <= 0) {
    return { kind: "none", reason: hasOpenAdvance ? "no_capacity" : "no_advance" };
  }
  // La suma del API solo dice si hace falta un anticipo; nunca es el monto.
  if (operator.suggestedAdvanceDeduction <= 0) {
    return { kind: "none", reason: "no_advance" };
  }

  if (source.status === "loading") return { kind: "loading" };
  if (source.status === "error") return { kind: "unavailable" };

  const [advance, ...others] = source.advances
    .filter((row) => row.employeeId === operator.employeeId && isFree(row))
    .sort(compareAdvances);
  if (!advance) return { kind: "unavailable" };

  const freeBalance = freeBalanceOf(advance);
  const cap = roundCents(advance.periodDeductionCap ?? 0);
  const cappedByPlan = cap > 0 && cap < freeBalance;
  const amount = cappedByPlan ? cap : freeBalance;

  return {
    kind: amount > capacity ? "exceeds" : "fits",
    advance,
    target: { periodStart: target.periodStart, periodEnd: target.periodEnd },
    capacity,
    amount,
    freeBalance,
    cappedByPlan,
    leavesZero: amount === capacity,
    others: {
      count: others.length,
      total: roundCents(others.reduce((sum, row) => sum + freeBalanceOf(row), 0)),
    },
  };
}

/** Lo que se envía sale de la misma decisión que se muestra. */
export function payRunAdvancesToApply(
  ready: readonly { readonly employeeId: string; readonly advance: PayRunAdvanceDecision }[],
): NonNullable<PayRunWritePayload["advancesToApply"]> {
  return ready.flatMap(({ employeeId, advance }) =>
    advance.kind === "fits"
      ? [{ employeeId, advanceId: advance.advance.id, amountToDeduct: advance.amount }]
      : [],
  );
}
