import type { DriverSettlement } from "../../domain/entities";
import { roundCents } from "../../domain/settlementTotals";

/** Los sumandos del pago. `other` es lo que el bruto trae además: ajustes, bonos y otros. */
export function settlementFormulaAmounts(settlement: DriverSettlement) {
  const items = settlement.items ?? [];
  const trips = roundCents(
    items
      .filter((item) => item.itemType === "trip_commission")
      .reduce((sum, item) => sum + item.amount, 0) || settlement.totalTripsCommission,
  );
  const fixed = roundCents(
    items
      .filter(
        (item) => !item.isDeduction && item.calculationDetails?.source === "fixed_allowance",
      )
      .reduce((sum, item) => sum + item.amount, 0),
  );
  const salaryAndFixed = roundCents(settlement.totalBaseSalary + fixed);
  const reimbursements = roundCents(settlement.totalReimbursableExpenses);
  return {
    trips,
    fixed,
    salaryAndFixed,
    reimbursements,
    deductions: roundCents(settlement.totalAdvancesDeducted + settlement.totalOtherDeductions),
    other: roundCents(settlement.grossAmount - trips - salaryAndFixed - reimbursements),
  };
}
