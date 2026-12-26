import { describe, expect, it } from "vitest";
import {
  LEGACY_OPERATOR_PAYMENTS_CUTS_NEW_PATH,
  LEGACY_FINANCE_SETTLEMENTS_ADVANCES_PATH,
  LEGACY_FINANCE_SETTLEMENTS_PATH,
  LEGACY_FINANCE_SETTLEMENTS_PENDING_APPROVAL_PATH,
  LEGACY_FINANCE_SETTLEMENTS_REGISTRY_PATH,
  OPERATOR_PAYMENTS_BASE_PATH,
  PAY_RUN_ROUTE_PATTERN,
  SETTLEMENTS_ADVANCES_PATH,
  SETTLEMENTS_CREATE_PATH,
  SETTLEMENTS_LIST_PATH,
  SETTLEMENTS_OPERATORS_PATH,
  resolveLegacySettlementsPath,
  resolveSettlementsListRedirect,
  payRunPath,
  settlementCreatePath,
  settlementDetailPath,
  settlementsAdvancesPath,
  settlementsAgreementsPath,
  settlementsPendingApprovalPath,
  settlementsPendingOperatorPath,
  settlementsRegistryPath,
  settlementsWorkbenchBucketPath,
} from "./settlementsRoutes";
import { COMPENSATION_TEMPLATES_PATH } from "@features/compensation/application";

describe("settlementsRoutes (F2 canónicas)", () => {
  it("expone paths canónicos bajo /finance/operator-payments", () => {
    expect(OPERATOR_PAYMENTS_BASE_PATH).toBe("/finance/operator-payments");
    expect(SETTLEMENTS_LIST_PATH).toBe("/finance/operator-payments");
    expect(SETTLEMENTS_CREATE_PATH).toBe("/finance/operator-payments/new");
    expect(SETTLEMENTS_ADVANCES_PATH).toBe(
      "/finance/operator-payments/advances",
    );
    expect(SETTLEMENTS_OPERATORS_PATH).toBe(
      "/finance/operator-payments/operators",
    );
  });

  it.each([
    "",
    "?periodStart=2026-11-03&periodEnd=2026-11-09&salaryPeriod=weekly",
    "?tab=advances",
  ])("redirige el asistente retirado /cuts/new%s a Pagos sin query", (search) => {
    expect(LEGACY_OPERATOR_PAYMENTS_CUTS_NEW_PATH).toBe(
      "/finance/operator-payments/cuts/new",
    );
    expect(
      resolveLegacySettlementsPath(LEGACY_OPERATOR_PAYMENTS_CUTS_NEW_PATH, search),
    ).toBe("/finance/operator-payments");
  });

  it("arma la ruta de Armar corte por ritmo y día de pago", () => {
    expect(PAY_RUN_ROUTE_PATTERN).toBe(
      "/finance/operator-payments/runs/:salaryPeriod",
    );
    expect(payRunPath("weekly")).toBe(
      "/finance/operator-payments/runs/weekly",
    );
    expect(payRunPath("biweekly", "2026-12-15")).toBe(
      "/finance/operator-payments/runs/biweekly?pay_date=2026-12-15",
    );
  });

  it("arma detail y create con query", () => {
    expect(settlementDetailPath("settlement-123")).toBe(
      "/finance/operator-payments/settlement-123",
    );
    expect(settlementCreatePath()).toBe("/finance/operator-payments/new");
    expect(
      settlementCreatePath({
        employeeId: "emp-1",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
      }),
    ).toBe(
      "/finance/operator-payments/new?employeeId=emp-1&periodStart=2026-08-01&periodEnd=2026-08-15",
    );
  });

  it("apunta acuerdos/tarifas al listado canónico", () => {
    expect(settlementsAgreementsPath()).toBe(COMPENSATION_TEMPLATES_PATH);
    expect(settlementsAgreementsPath({ employeeId: "emp-1" })).toBe(
      `${COMPENSATION_TEMPLATES_PATH}?employeeId=emp-1`,
    );
  });

  it("registry = Pagados (closed) y pending-approval = approval", () => {
    expect(settlementsRegistryPath()).toBe(
      "/finance/operator-payments?bucket=closed",
    );
    expect(settlementsPendingApprovalPath()).toBe(
      "/finance/operator-payments?bucket=approval",
    );
    expect(settlementsWorkbenchBucketPath("payable")).toBe(
      "/finance/operator-payments?bucket=payable",
    );
    expect(settlementsAdvancesPath()).toBe(
      "/finance/operator-payments/advances",
    );
    expect(settlementsAdvancesPath({ stage: "open" })).toBe(
      "/finance/operator-payments/advances?stage=open",
    );
  });

  it("QA-43: «Por armar» de un operador; el contratista lleva su filtro", () => {
    const operator = { employeeFullName: "Raúl Dzib", employmentType: "permanent" };
    expect(settlementsPendingOperatorPath(operator)).toBe(
      "/finance/operator-payments?bucket=pending&search=Ra%C3%BAl+Dzib",
    );
    expect(
      settlementsPendingOperatorPath({ ...operator, employmentType: "contractor" }),
    ).toBe(
      "/finance/operator-payments?bucket=pending&search=Ra%C3%BAl+Dzib&includeContractors=true",
    );
  });

  it("redirige query legacy del listado", () => {
    expect(resolveSettlementsListRedirect("?view=registry")).toBe(
      "/finance/operator-payments?bucket=closed",
    );
    expect(resolveSettlementsListRedirect("?tab=advances")).toBe(
      "/finance/operator-payments/advances",
    );
    expect(resolveSettlementsListRedirect("?tab=agreements")).toBe(
      COMPENSATION_TEMPLATES_PATH,
    );
  });

  it("redirige /finance/settlements/* y /settlements/* sin 404", () => {
    expect(resolveLegacySettlementsPath(LEGACY_FINANCE_SETTLEMENTS_PATH, "")).toBe(
      SETTLEMENTS_LIST_PATH,
    );
    expect(
      resolveLegacySettlementsPath(LEGACY_FINANCE_SETTLEMENTS_ADVANCES_PATH, ""),
    ).toBe(SETTLEMENTS_ADVANCES_PATH);
    expect(
      resolveLegacySettlementsPath(
        LEGACY_FINANCE_SETTLEMENTS_REGISTRY_PATH,
        "",
      ),
    ).toBe("/finance/operator-payments?bucket=closed");
    expect(
      resolveLegacySettlementsPath(
        LEGACY_FINANCE_SETTLEMENTS_PENDING_APPROVAL_PATH,
        "",
      ),
    ).toBe("/finance/operator-payments?bucket=approval");
    expect(
      resolveLegacySettlementsPath("/finance/settlements/new", ""),
    ).toBe(SETTLEMENTS_CREATE_PATH);
    expect(
      resolveLegacySettlementsPath("/finance/settlements/abc", "?foo=1"),
    ).toBe("/finance/operator-payments/abc?foo=1");
    expect(resolveLegacySettlementsPath("/settlements", "")).toBe(
      SETTLEMENTS_LIST_PATH,
    );
    expect(resolveLegacySettlementsPath("/settlements/xyz", "")).toBe(
      "/finance/operator-payments/xyz",
    );
  });
});
