import type {
  AgreementCommissionType,
  SettlementPreview,
  TripRouteType,
} from "@features/settlements";
import type { SettlementPeriodOverlapStatus } from "@features/settlements/domain/entities";
import type {
  AssignmentBlockingSettlementStatus,
  BatchAssignmentConflictReason,
  CompensationTemplateEventAction,
  CompensationTemplateInactiveReason,
  CompensationTemplateLockedReason,
  CompensationTemplateStatus,
  CorridorRefType,
  FixedAllowancePeriod,
  FixedAllowanceType,
  TemplateDeductionType,
  TemplatePaymentPeriod,
} from "./enums";
import type { MidTripPayoutPolicy } from "@features/settlements/domain/enums";

export interface CompensationTemplateRule {
  id?: string;
  routeType: TripRouteType;
  commissionType: AgreementCommissionType;
  rateValue: number;
  minimumGuaranteedAmount: number;
  notes?: string | null;
  sortOrder?: number;
}

export interface TemplateFixedAllowance {
  id?: string;
  allowanceType: FixedAllowanceType;
  label: string;
  amount: number;
  period: FixedAllowancePeriod;
  isMandatory: boolean;
}

export interface TemplateDeduction {
  id?: string;
  deductionType: TemplateDeductionType;
  label: string;
  amount: number;
  period: FixedAllowancePeriod;
  isMandatory: boolean;
}

export interface RouteCorridorTariff {
  id: string;
  name: string;
  originRefType: CorridorRefType;
  originRefValue: string;
  destinationRefType: CorridorRefType;
  destinationRefValue: string;
  fixedAmount: number;
  notes?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Pares ciudad origen→destino frecuentes en viajes del tenant (sugerencia de alta). */
export interface FrequentCityPair {
  originCity: string;
  destinationCity: string;
  originState: string | null;
  destinationState: string | null;
  tripCount: number;
  lastUsedAt: string;
}

export interface CompensationTemplate {
  id: string;
  name: string;
  description?: string | null;
  /** Derivado de status === "active" (compat listados legacy). */
  isActive: boolean;
  status: CompensationTemplateStatus;
  version: number;
  familyId: string;
  supersedesTemplateId?: string | null;
  /** true si ya hay liquidaciones que referencian esta versión. */
  lockedForEdit: boolean;
  /** `undefined` = la API aún no envía el campo; `null` = sin motivo. */
  lockedReason?: CompensationTemplateLockedReason | null;
  /** `undefined` = la API aún no envía el campo; `null` = inactiva sin motivo registrado. */
  inactiveReason?: CompensationTemplateInactiveReason | null;
  supersededByTemplateId?: string | null;
  inactivatedAt?: string | null;
  midTripPayoutPolicy?: MidTripPayoutPolicy;
  /**
   * Ritmo de pago de la tarifa (Q2). Ausente = API aún no envía el campo.
   * Default UX al crear: weekly.
   */
  paymentPeriod?: TemplatePaymentPeriod;
  /**
   * Preset «Solo sueldo»: sin reglas/corredores; activable cuando la API lo soporte.
   * Ausente = API aún no envía el campo (tratar como false).
   */
  salaryOnly?: boolean;
  rules: CompensationTemplateRule[];
  fixedAllowances: TemplateFixedAllowance[];
  deductions: TemplateDeduction[];
  corridorIds: string[];
  corridors: RouteCorridorTariff[];
  /** Asignaciones vigentes hoy (isActive + ventana de fechas). */
  activeAssignmentsCount: number;
  /** Activas que empiezan después de hoy (CDMX). `undefined` = la API aún no envía el campo. */
  scheduledAssignmentsCount?: number;
  /** Pagos que usaron esta versión (addendum ADR-0085 F5). `undefined` = la API aún no lo envía. */
  settlementsCount?: number;
  /** Todas las asignaciones, vigentes o no (F5). */
  assignmentsCount?: number;
  /** Se puede borrar: la misma regla del DELETE (F5, PRD D13). `undefined` = sin dato. */
  deletable?: boolean;
  deleteBlockedReason?: TemplateDeleteBlockedReason | null;
  /** Solo en el listado agrupado por familia (`groupBy: "family"`). */
  family?: CompensationTemplateFamilySummary;
  createdAt?: string;
  updatedAt?: string;
}

/** Por qué no se puede borrar una tarifa (F5). */
export type TemplateDeleteBlockedReason = "used_in_settlements" | "has_assignments";

/** Asignación que se queda sin tarifa al desactivar (F5, PRD D14). */
export interface TemplateDeactivationImpactAssignment {
  assignmentId: string;
  employeeId: string;
  employeeFullName: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface TemplateDeactivationImpact {
  templateId: string;
  on: string;
  /** En uso en `on`. */
  active: TemplateDeactivationImpactAssignment[];
  /** Activas que empiezan después de `on`. */
  scheduled: TemplateDeactivationImpactAssignment[];
}

export interface CompensationTemplateVersionRef {
  id: string;
  version: number;
}

/** Resumen de la familia completa, sin los filtros del listado. */
export interface CompensationTemplateFamilySummary {
  versionsCount: number;
  activeVersion: CompensationTemplateVersionRef | null;
  /** Borrador de mayor versión de la familia, sin contar la fila. */
  draftVersion: CompensationTemplateVersionRef | null;
  /** En uso hoy (CDMX) en las otras versiones reemplazadas de la familia. */
  supersededActiveAssignmentsCount: number;
  /** Programadas (empiezan después de hoy) en las otras versiones reemplazadas. */
  supersededScheduledAssignmentsCount: number;
}

export interface CompensationTemplateListQuery {
  search?: string;
  status?: CompensationTemplateStatus;
  /** Compat sin agrupar: active → status=active. No se envía con `status` ni con `groupBy`. */
  isActive?: boolean;
  /** Implica `status=inactive`; `manual` incluye las desactivadas sin motivo. */
  inactiveReason?: CompensationTemplateInactiveReason;
  /**
   * Filtro de lista (TEC-B F5 · Tar-Lista · TB5-P2-1):
   * - `current` = En uso (active o inactive+superseded **con** asignación vigente o programada)
   * - `without_operators` = Sin operadores (`status=active` sin vigente ni programada; no cruza drafts)
   */
  scope?: "current" | "without_operators";
  /** Una fila por familia; la paginación cuenta familias. */
  groupBy?: "family";
  page?: number;
  pageSize?: number;
}

export interface CompensationTemplateEvent {
  id: string;
  templateId: string;
  familyId: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorFirstName?: string | null;
  actorLastName?: string | null;
  action: CompensationTemplateEventAction;
  payload: Record<string, unknown>;
  createdAt: string;
}

/** Próximo cambio programado en asignación de ficha (TEC-B F5; shape alineado a C4). */
export interface AssignmentNextChange {
  readonly assignmentId: string;
  readonly templateName: string;
  readonly templateVersion: number;
  readonly effectiveFrom: string;
}

export interface TemplateAssignment {
  id: string;
  employeeId: string;
  employeeFullName?: string | null;
  templateId: string;
  templateName?: string | null;
  /** Aditivo F3-P2-3: versión de la tarifa en la asignación (`template_version`). */
  templateVersion?: number | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
  /** UUID de auditoría (`users.id`); no usar en copy Operate. */
  assignedBy?: string | null;
  /** Display name del asignador (`assigned_by_name`); preferir en UI. */
  assignedByName?: string | null;
  reason?: string | null;
  /**
   * Formó parte de alguna liquidación (cualquier estado): no se puede eliminar.
   * `undefined` = la API aún no envía el campo.
   */
  isUsedInSettlement?: boolean;
  /**
   * CA-U4: `COUNT(*)` de pagos con este `source_template_assignment_id`.
   * Invariante API: `> 0` ⇔ `isUsedInSettlement`.
   */
  settlementsCount?: number;
  /**
   * TEC-B F5 · columna «Próximo cambio» en ficha.
   * `null` = sin cambio programado; `undefined` = API aún no envía el campo.
   */
  nextChange?: AssignmentNextChange | null;
  /**
   * TEC-B F5 · columna «Próximo pago» (`YYYY-MM-DD`).
   * `null` = asignación no vigente hoy o sin día; `undefined` = API aún no envía el campo.
   */
  nextPayDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Fila liviana de un pago que usa una asignación (CA-U4 · GET …/settlements). */
export interface AssignmentSettlementUsage {
  id: string;
  settlementNumber: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  settlementKind: string;
  netAmount: number;
  currency: string;
  disbursedAt: string | null;
  createdAt?: string;
}

/** Liquidación viva que congela días de una asignación (api#62). */
export interface AssignmentBlockingSettlement {
  settlementId: string;
  settlementNumber: string;
  status: AssignmentBlockingSettlementStatus;
  periodStart: string;
  periodEnd: string;
}

/** `details` del 409 `ASSIGNMENT_PERIOD_SETTLED` en alta, cierre, baja o eliminación. */
export interface AssignmentPeriodSettledError {
  message: string;
  existingAssignmentId: string | null;
  blockingSettlements: AssignmentBlockingSettlement[];
  blockingSettlementsTotal: number;
  minEffectiveTo: string | null;
  suggestedEffectiveFrom: string | null;
}

/** Prestación o deducción fija desalineada vs `salary_type` (api#60). */
export interface PeriodMismatchItem {
  kind: "fixed_allowance" | "deduction";
  id: string;
  label: string;
  period: FixedAllowancePeriod;
}

/**
 * Operador omitido por el lote o por su vista previa. Campos opcionales: la API
 * anterior a api#63 solo envía `employeeId`, `code` y a veces `message`.
 */
export interface BatchAssignmentConflict {
  employeeId: string;
  code: string;
  message?: string;
  /** Ausente en un 409 no previsto o con la API anterior. */
  reason?: BatchAssignmentConflictReason;
  employeeFullName?: string | null;
  existingAssignmentId?: string | null;
  existingTemplateId?: string | null;
  existingTemplateName?: string | null;
  existingTemplateVersion?: number | null;
  existingEffectiveFrom?: string | null;
  existingEffectiveTo?: string | null;
  /** Solo `overlap_close_disabled`: fecha en que se cerraría con la casilla marcada. */
  closePreviousOn?: string | null;
  suggestedEffectiveFrom?: string | null;
  blockingSettlements?: AssignmentBlockingSettlement[];
  blockingSettlementsTotal?: number;
  minEffectiveTo?: string | null;
  /** Solo `period_mismatch` (api#60): ritmo del operador. */
  employeeSalaryType?: FixedAllowancePeriod | null;
  /** Solo `period_mismatch` (api#60): prestaciones/deducciones ofensoras. */
  mismatches?: PeriodMismatchItem[];
}

export interface BatchAssignmentResult {
  createdCount: number;
  skippedCount: number;
  conflicts: BatchAssignmentConflict[];
  created: TemplateAssignment[];
}

/** Asignación que el lote cerraría el día anterior al nuevo «Vigente desde». */
export interface BatchAssignmentPlannedClosure {
  employeeId: string;
  employeeFullName: string | null;
  assignmentId: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  effectiveFrom: string;
  /** Fin antes del cierre; `null` = abierta. */
  effectiveTo: string | null;
  closeTo: string;
}

/** Tramo de tarifa como queda con el lote (addendum ADR-0085 · F5, PRD D12). */
export interface AssignmentTimelineSegment {
  assignmentId: string | null;
  templateId: string;
  templateName: string;
  templateVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  change: "new" | "closed" | "unchanged";
}

/** Ritmo civil resuelto en preview C1 (`salary_type` o `per_trip_pay_run`). */
export type AssignmentPayRhythm = "weekly" | "biweekly" | "monthly";

/** Cambio programado informado por preview C1 (sin saltar la fecha sugerida). */
export interface ScheduledAssignmentPreview {
  assignmentId: string;
  templateName: string;
  templateVersion: number;
  effectiveFrom: string;
}

export interface BatchAssignmentPreviewEmployee {
  employeeId: string;
  employeeFullName: string | null;
  outcome: "create" | "skip";
  /**
   * TEC-A C1 (D4/D5): inicio del periodo de `base`, sin saltar programados.
   * `null` si el API aún no lo manda.
   */
  suggestedEffectiveFrom: string | null;
  /** Primer día sin pagar; si nunca cobró, alta (A1). `null` si API anterior. */
  minEffectiveFrom: string | null;
  payRhythm: AssignmentPayRhythm | null;
  currentPeriod: { start: string; end: string } | null;
  nextPeriodStart: string | null;
  firstUnpaidTripDay: string | null;
  /**
   * ST-20 · último día cubierto por un pago creado, aunque falte registrarlo; `null` = no
   * tiene pagos; `undefined` = API anterior, no se sabe.
   */
  lastSettledDay?: string | null;
  scheduled: ScheduledAssignmentPreview | null;
  /** Vacío si el operador se omite. */
  timeline: AssignmentTimelineSegment[];
}

/** Vista previa del lote (orientativa: el resultado del lote manda). */
export interface BatchAssignmentPreview {
  wouldCreateCount: number;
  wouldSkipCount: number;
  /** En el orden enviado, sin duplicados. */
  employees: BatchAssignmentPreviewEmployee[];
  conflicts: BatchAssignmentConflict[];
  /** Solo de operadores que se asignarían. */
  closures: BatchAssignmentPlannedClosure[];
}

export interface CreateCompensationTemplatePayload {
  name: string;
  description?: string | null;
  /** Ignorado por API (siempre nace draft). Conservado por compat de callers. */
  isActive?: boolean;
  midTripPayoutPolicy?: MidTripPayoutPolicy;
  /** Q2 · ritmo a nivel tarifa. */
  paymentPeriod?: TemplatePaymentPeriod;
  /** T10 · preset Solo sueldo. */
  salaryOnly?: boolean;
  rules?: CompensationTemplateRule[];
  fixedAllowances?: TemplateFixedAllowance[];
  deductions?: TemplateDeduction[];
  corridorIds?: string[];
}

export interface ActivateCompensationTemplatePayload {
  deactivateSiblings?: boolean;
}

/** TEC-B C6 · body de `POST /templates/:id/preview`. */
export interface TemplateVersionPreviewPayload {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
}

/**
 * TEC-B C6 · vista previa borrador vs tarifa en uso.
 * `current` puede ser `null` (R2-8) si el operador no tiene tarifa en el periodo.
 */
export interface TemplateVersionPreview {
  current: SettlementPreview | null;
  candidate: SettlementPreview;
  /** ST-11 · pago que ya cubre ese periodo; `undefined` = API anterior. */
  periodPayment?: TemplatePreviewPeriodPayment | null;
}

export interface TemplatePreviewPeriodPayment {
  settlementId: string;
  settlementNumber: string;
  status: SettlementPeriodOverlapStatus;
  periodStart: string;
  periodEnd: string;
}

/** TEC-B C7 · resultado de crear/reutilizar borrador. */
export type CreateTemplateVersionResult = CompensationTemplate & {
  reusedDraft: boolean;
};

export interface ReplaceTemplateConfigurationPayload {
  rules: CompensationTemplateRule[];
  fixedAllowances: TemplateFixedAllowance[];
  deductions: TemplateDeduction[];
  corridorIds: string[];
}

export interface UpdateCompensationTemplatePayload {
  name?: string;
  description?: string | null;
  isActive?: boolean;
  midTripPayoutPolicy?: MidTripPayoutPolicy;
  paymentPeriod?: TemplatePaymentPeriod;
  salaryOnly?: boolean;
  rules?: CompensationTemplateRule[];
  fixedAllowances?: TemplateFixedAllowance[];
  /** Si se omite, el API preserva las deducciones existentes. */
  deductions?: TemplateDeduction[];
  corridorIds?: string[];
}

export interface CreateCorridorTariffPayload {
  name: string;
  originRefType: CorridorRefType;
  originRefValue: string;
  destinationRefType: CorridorRefType;
  destinationRefValue: string;
  fixedAmount: number;
  notes?: string | null;
  isActive?: boolean;
}

export interface BatchTemplateAssignmentPayload {
  templateId: string;
  employeeIds: string[];
  effectiveFrom: string;
  effectiveTo?: string | null;
  closePreviousAssignment?: boolean;
  /** Programadas que se quitan al crear la nueva; por operador, todo o nada (ST-6). */
  replaceScheduledIds?: string[];
  reason?: string | null;
}

export interface FixedAllowanceOverride {
  id: string;
  employeeId: string;
  allowanceId: string;
  periodStart: string;
  periodEnd: string;
  isSuspended: boolean;
  createdBy?: string | null;
  createdAt?: string;
}

export interface UpsertFixedAllowanceOverridePayload {
  employeeId: string;
  allowanceId: string;
  periodStart: string;
  periodEnd: string;
  isSuspended: boolean;
}

export interface UpdateTemplateAssignmentPayload {
  isActive?: boolean;
  effectiveTo?: string | null;
}
