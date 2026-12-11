import type { DriverAdvance } from "./entities";
import type { PayRunOperator, PayRunWritePayload } from "./payRun";

const DEDUCTIBLE_ADVANCE_STATUSES = new Set([
  "disbursed",
  "partially_applied",
]);

export interface PayRunAdvanceSelection {
  readonly employeeId: string;
  readonly advance: DriverAdvance;
  readonly suggestedAmount: number;
  readonly canApply: boolean;
}

function availableBalance(advance: DriverAdvance): number {
  return Math.max(
    0,
    advance.availableBalance ?? advance.balanceRemaining,
  );
}

/**
 * C5/D11: una sola deducción por operador. Elige el anticipo abierto con mayor
 * saldo; nunca reparte silenciosamente entre anticipos.
 */
export function resolvePayRunAdvanceSelections(
  operators: readonly PayRunOperator[],
  advances: readonly DriverAdvance[],
): PayRunAdvanceSelection[] {
  const advancesByEmployee = new Map<string, DriverAdvance[]>();

  for (const advance of advances) {
    if (
      !DEDUCTIBLE_ADVANCE_STATUSES.has(advance.status) ||
      availableBalance(advance) <= 0
    ) {
      continue;
    }
    const current = advancesByEmployee.get(advance.employeeId) ?? [];
    current.push(advance);
    advancesByEmployee.set(advance.employeeId, current);
  }

  return operators.flatMap((operator) => {
    const suggestedAmount =
      Math.round(operator.suggestedAdvanceDeduction * 100) / 100;
    if (suggestedAmount <= 0) return [];

    const largest = (advancesByEmployee.get(operator.employeeId) ?? [])
      .sort((a, b) => availableBalance(b) - availableBalance(a))[0];
    if (!largest) return [];

    return [{
      employeeId: operator.employeeId,
      advance: largest,
      suggestedAmount,
      canApply: suggestedAmount <= availableBalance(largest),
    }];
  });
}

export function payRunAdvancesToApply(
  selections: readonly PayRunAdvanceSelection[],
): NonNullable<PayRunWritePayload["advancesToApply"]> {
  return selections
    .filter((selection) => selection.canApply)
    .map((selection) => ({
      employeeId: selection.employeeId,
      advanceId: selection.advance.id,
      amountToDeduct: selection.suggestedAmount,
    }));
}
