import {
  PERIOD_BLOCK_CONCEPTS,
  type ExternalPeriodDeclarationRef,
  type ExternalPeriodPaymentInput,
  type ExternalTripCandidate,
  type ExternalTripPayment,
  type PeriodBlockConcept,
  type PeriodBlockConceptAmount,
  type VoidedPeriodDeclaration,
} from "../domain/externalPayments";

export interface ApiExternalPeriodDeclarationRaw {
  id: string | null;
  period_start: string;
  period_end: string;
  created_at?: string | null;
  created_by_name?: string | null;
  reason?: string | null;
  /** Ausente = la declaración cubre todo el bloque. */
  covers?: PeriodBlockConcept[];
}

export interface ApiPeriodBlockConceptRaw {
  concept: PeriodBlockConcept;
  amount: number;
  full_amount?: number;
  included: boolean;
}

interface ApiExternalTripExpensesRaw {
  pending_expenses_amount?: number;
  in_payment_expenses_amount?: number;
}

export interface ApiExternalTripCandidateRaw extends ApiExternalTripExpensesRaw {
  trip_id: string;
  trip_code: string;
  departure_day: string;
  origin_city: string | null;
  destination_city: string | null;
  estimated_pay?: number | null;
}

export interface ApiExternalTripPaymentRaw extends ApiExternalTripExpensesRaw {
  id: string;
  trip_id: string;
  trip_code: string;
  employee_id: string;
  employee_full_name: string;
  employment_type?: string | null;
  origin_city?: string | null;
  destination_city?: string | null;
  departure_day?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  paid_on: string;
  reason: string;
  externally_paid_expenses_amount?: number;
  created_at: string;
  created_by_name: string | null;
}

export interface ApiVoidedPeriodDeclarationRaw {
  id: string;
  needs_off_cycle_payment?: boolean;
}

export function mapExternalPeriodDeclaration(
  raw: ApiExternalPeriodDeclarationRaw | null | undefined,
): ExternalPeriodDeclarationRef | null {
  if (!raw) return null;
  return {
    id: raw.id,
    periodStart: raw.period_start,
    periodEnd: raw.period_end,
    createdAt: raw.created_at ?? null,
    createdByName: raw.created_by_name ?? null,
    reason: raw.reason ?? null,
    covers: raw.covers ?? PERIOD_BLOCK_CONCEPTS,
  };
}

export function mapPeriodBlockConcepts(
  raw: ApiPeriodBlockConceptRaw[],
): PeriodBlockConceptAmount[] {
  return raw.map((row) => ({
    concept: row.concept,
    amount: Number(row.amount),
    ...(row.full_amount !== undefined ? { fullAmount: Number(row.full_amount) } : {}),
    included: row.included,
  }));
}

function mapExpenses(raw: ApiExternalTripExpensesRaw) {
  return {
    pendingExpensesAmount: Number(raw.pending_expenses_amount ?? 0),
    inPaymentExpensesAmount: Number(raw.in_payment_expenses_amount ?? 0),
  };
}

export function mapExternalTripCandidate(
  raw: ApiExternalTripCandidateRaw,
): ExternalTripCandidate {
  return {
    tripId: raw.trip_id,
    tripCode: raw.trip_code,
    departureDay: raw.departure_day,
    originCity: raw.origin_city,
    destinationCity: raw.destination_city,
    estimatedPay: raw.estimated_pay == null ? null : Number(raw.estimated_pay),
    ...mapExpenses(raw),
  };
}

export function mapExternalTripPayment(raw: ApiExternalTripPaymentRaw): ExternalTripPayment {
  return {
    id: raw.id,
    tripId: raw.trip_id,
    tripCode: raw.trip_code,
    employeeId: raw.employee_id,
    employeeFullName: raw.employee_full_name,
    isContractor: raw.employment_type === "contractor",
    originCity: raw.origin_city ?? null,
    destinationCity: raw.destination_city ?? null,
    departureDay: raw.departure_day ?? null,
    periodStart: raw.period_start ?? null,
    periodEnd: raw.period_end ?? null,
    paidOn: raw.paid_on,
    reason: raw.reason,
    externallyPaidExpensesAmount: Number(raw.externally_paid_expenses_amount ?? 0),
    createdAt: raw.created_at,
    createdByName: raw.created_by_name,
    ...mapExpenses(raw),
  };
}

export function mapVoidedPeriodDeclaration(
  raw: ApiVoidedPeriodDeclarationRaw,
): VoidedPeriodDeclaration {
  return { id: raw.id, needsOffCyclePayment: raw.needs_off_cycle_payment === true };
}

export function toExternalPeriodPaymentQuery(
  input: ExternalPeriodPaymentInput,
): Record<string, string> {
  return {
    external_period_payment: input.scope,
    ...(input.scope === "partial"
      ? { external_period_covers: input.covers.join(",") }
      : {}),
  };
}
