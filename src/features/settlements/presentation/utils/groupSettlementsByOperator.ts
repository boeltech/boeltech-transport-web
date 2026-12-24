import type { DriverSettlement } from "../../domain/entities";
import { roundCents } from "../../domain/settlementTotals";

export interface SettlementOperatorGroupItem {
  readonly id: string;
  readonly settlementNumber: string;
  readonly settlementKind: DriverSettlement["settlementKind"];
  readonly periodStart: string;
  readonly periodEnd: string;
}

export interface SettlementOperatorGroup {
  readonly employeeId: string;
  readonly employeeFullName: string;
  readonly settlementIds: readonly string[];
  readonly settlements: readonly SettlementOperatorGroupItem[];
  readonly total: number;
}

/**
 * Un operador con varias liquidaciones (multi-semana) se registra una vez:
 * suma neto y junta ids/folios para el mismo bloque de método.
 */
export function groupSettlementsByOperator(
  settlements: readonly DriverSettlement[],
): SettlementOperatorGroup[] {
  const byEmployee = new Map<string, SettlementOperatorGroup>();
  for (const settlement of settlements) {
    const item: SettlementOperatorGroupItem = {
      id: settlement.id,
      settlementNumber: settlement.settlementNumber,
      settlementKind: settlement.settlementKind,
      periodStart: settlement.periodStart,
      periodEnd: settlement.periodEnd,
    };
    const existing = byEmployee.get(settlement.employeeId);
    if (existing) {
      byEmployee.set(settlement.employeeId, {
        employeeId: existing.employeeId,
        employeeFullName: existing.employeeFullName,
        settlementIds: [...existing.settlementIds, settlement.id],
        settlements: [...existing.settlements, item],
        total: roundCents(existing.total + settlement.netAmount),
      });
      continue;
    }
    byEmployee.set(settlement.employeeId, {
      employeeId: settlement.employeeId,
      employeeFullName: settlement.employeeFullName,
      settlementIds: [settlement.id],
      settlements: [item],
      total: settlement.netAmount,
    });
  }
  return [...byEmployee.values()];
}
