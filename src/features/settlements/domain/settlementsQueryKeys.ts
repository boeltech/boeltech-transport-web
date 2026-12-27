/**
 * Query keys de liquidaciones — contrato de invalidación (approvals fan-out + trips).
 * Params tipados de forma estructural para no acoplar domain → infrastructure/presentation.
 */
export const settlementsQueryKeys = {
  all: ["settlements"] as const,

  // Agreements
  agreements: () => [...settlementsQueryKeys.all, "agreements"] as const,
  agreementsList: (employeeId?: string) =>
    [...settlementsQueryKeys.agreements(), { employeeId }] as const,

  // Advances
  advances: () => [...settlementsQueryKeys.all, "advances"] as const,
  advancesList: (params: unknown) =>
    [...settlementsQueryKeys.advances(), params] as const,
  advanceDetail: (id: string) =>
    [...settlementsQueryKeys.advances(), "detail", id] as const,

  // Settlements
  settlements: () => [...settlementsQueryKeys.all, "settlements"] as const,
  settlementsList: (params: unknown) =>
    [...settlementsQueryKeys.settlements(), params] as const,
  settlementDetail: (id: string) =>
    [...settlementsQueryKeys.settlements(), "detail", id] as const,

  // Ajustar un pago ya hecho
  adjustmentContext: (settlementId: string) =>
    [...settlementsQueryKeys.all, "adjustment-context", settlementId] as const,
  adjustmentPreview: (settlementId: string, params: unknown) =>
    [...settlementsQueryKeys.all, "adjustment-preview", settlementId, params] as const,

  // Preview
  preview: (params: unknown) =>
    [...settlementsQueryKeys.all, "preview", params] as const,
  reimbursementPreview: (employeeId: string) =>
    [...settlementsQueryKeys.all, "preview", "reimbursement_only", employeeId] as const,

  workbench: () => [...settlementsQueryKeys.all, "workbench"] as const,
  workbenchList: (params: unknown) =>
    [...settlementsQueryKeys.workbench(), params] as const,

  navBadges: () => [...settlementsQueryKeys.all, "nav-badges"] as const,

  settings: () => [...settlementsQueryKeys.all, "settings"] as const,

  // Operators readiness (F3)
  operators: () => [...settlementsQueryKeys.all, "operators"] as const,
  operatorsList: (params: unknown) =>
    [...settlementsQueryKeys.operators(), params] as const,

  // QA-43 · Pagado fuera de Tlamx
  externalTrips: (params: unknown) =>
    [...settlementsQueryKeys.all, "external-trips", params] as const,
  externalTripCandidates: (employeeId: string) =>
    [...settlementsQueryKeys.all, "external-trip-candidates", employeeId] as const,

  // Corrida del día de pago (addendum ADR-0085 · F6)
  payRuns: () => [...settlementsQueryKeys.all, "pay-runs"] as const,
  payRun: (salaryPeriod: string, payDate?: string) =>
    [...settlementsQueryKeys.payRuns(), salaryPeriod, payDate ?? "current"] as const,
  /** Fuera de `payRuns()`: recalcular un operador no es recargar el corte. */
  payRunPreviews: () => [...settlementsQueryKeys.all, "pay-run-preview"] as const,
  payRunPreview: (params: unknown) =>
    [...settlementsQueryKeys.payRunPreviews(), params] as const,
};
