import type { PayRunDetail } from "../../domain/payRun";

/** Próximo pago y desde cuándo se le debe a cada operador (addendum ADR-0085 F8, D15). */
export interface OperatorPaySchedule {
  /** Día de pago de la corrida que lo incluye; `null` si queda fuera. */
  readonly nextPay: string | null;
  /** Primer día de un periodo ya vencido sin pagar; `null` = al día. */
  readonly owedSince: string | null;
}

/**
 * Junta las corridas abiertas (una por ritmo) en un mapa por operador. Si un operador
 * aparece en dos ritmos, gana el día de pago más cercano y el adeudo más viejo.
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
        const nextPay = group === "excluded" ? null : run.payDate;
        const prev = map.get(operator.employeeId);
        map.set(operator.employeeId, {
          nextPay: earliest(prev?.nextPay ?? null, nextPay),
          owedSince: earliest(prev?.owedSince ?? null, owed),
        });
      }
    }
  }
  return map;
}

function earliest(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}
