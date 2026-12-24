import { describe, expect, it } from "vitest";
import type { DriverSettlement } from "../../domain/entities";
import { groupSettlementsByOperator } from "./groupSettlementsByOperator";

function makeSettlement(
  overrides: Partial<DriverSettlement> &
    Pick<DriverSettlement, "id" | "employeeId" | "employeeFullName" | "netAmount">,
): DriverSettlement {
  return {
    tenantId: "t1",
    settlementNumber: `PAG-${overrides.id}`,
    settlementKind: "regular",
    agreementSnapshot: {} as DriverSettlement["agreementSnapshot"],
    periodStart: "2026-11-02",
    periodEnd: "2026-11-08",
    status: "approved",
    totalTripsCommission: 0,
    totalBaseSalary: 0,
    totalReimbursableExpenses: 0,
    totalBonuses: 0,
    totalAdvancesDeducted: 0,
    totalOtherDeductions: 0,
    grossAmount: overrides.netAmount,
    currency: "MXN",
    disbursedAt: null,
    disbursedBy: null,
    disbursementMethod: null,
    disbursementReference: null,
    approvedAt: "2026-11-09T10:00:00.000Z",
    approvedBy: "user-approver",
    approvedByName: "Mario",
    rejectionReason: null,
    notes: null,
    createdAt: "2026-11-08T00:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
    createdBy: "user-maker",
    createdByName: "Rosa",
    submittedBy: "user-maker",
    submittedByName: "Rosa",
    approvalRevision: "rev-1",
    ...overrides,
  };
}

describe("groupSettlementsByOperator", () => {
  it("agrupa multi-semana en un solo operador con ids y suma", () => {
    const a = makeSettlement({
      id: "s1",
      employeeId: "e1",
      employeeFullName: "Ana",
      netAmount: 1000,
    });
    const b = makeSettlement({
      id: "s2",
      employeeId: "e1",
      employeeFullName: "Ana",
      netAmount: 2500.55,
      periodStart: "2026-11-09",
      periodEnd: "2026-11-15",
    });
    const c = makeSettlement({
      id: "s3",
      employeeId: "e2",
      employeeFullName: "Luis",
      netAmount: 800,
    });

    expect(groupSettlementsByOperator([a, b, c])).toEqual([
      {
        employeeId: "e1",
        employeeFullName: "Ana",
        settlementIds: ["s1", "s2"],
        settlements: [
          {
            id: "s1",
            settlementNumber: "PAG-s1",
            settlementKind: "regular",
            periodStart: "2026-11-02",
            periodEnd: "2026-11-08",
          },
          {
            id: "s2",
            settlementNumber: "PAG-s2",
            settlementKind: "regular",
            periodStart: "2026-11-09",
            periodEnd: "2026-11-15",
          },
        ],
        total: 3500.55,
      },
      {
        employeeId: "e2",
        employeeFullName: "Luis",
        settlementIds: ["s3"],
        settlements: [
          {
            id: "s3",
            settlementNumber: "PAG-s3",
            settlementKind: "regular",
            periodStart: "2026-11-02",
            periodEnd: "2026-11-08",
          },
        ],
        total: 800,
      },
    ]);
  });
});
