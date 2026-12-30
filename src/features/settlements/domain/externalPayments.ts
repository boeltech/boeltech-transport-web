/** QA-43 · Lo que la empresa ya pagó fuera de Tlamx: sueldo de un periodo y viajes completos. */

export const PERIOD_BLOCK_CONCEPTS = [
  "base_salary",
  "fixed_allowances",
  "template_deductions",
] as const;
export type PeriodBlockConcept = (typeof PERIOD_BLOCK_CONCEPTS)[number];

/** Monto del periodo antes de excluir (deducciones en negativo); ya proporcional al ingreso. */
export interface PeriodBlockConceptAmount {
  readonly concept: PeriodBlockConcept;
  readonly amount: number;
  /** ST-1 · importe del periodo completo; ausente en un API anterior. */
  readonly fullAmount?: number;
  readonly included: boolean;
}

export type ExternalPeriodPaymentInput =
  | { readonly scope: "full" }
  | { readonly scope: "partial"; readonly covers: PeriodBlockConcept[] };

export interface ExternalPeriodDeclarationRef {
  /** `null` en una vista previa: aún no se guarda. */
  readonly id: string | null;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly createdAt: string | null;
  readonly createdByName: string | null;
  readonly reason: string | null;
  readonly covers: readonly PeriodBlockConcept[];
}

export interface VoidedPeriodDeclaration {
  readonly id: string;
  /** El corte no agregará el sueldo: hay que pagarlo fuera de ciclo. */
  readonly needsOffCyclePayment: boolean;
}

export interface ExternalTripExpenses {
  readonly pendingExpensesAmount: number;
  /** Ya están en un pago de Tlamx. */
  readonly inPaymentExpensesAmount: number;
}

export interface ExternalTripCandidate extends ExternalTripExpenses {
  readonly tripId: string;
  readonly tripCode: string;
  readonly departureDay: string;
  readonly originCity: string | null;
  readonly destinationCity: string | null;
  /** `null` si no se puede calcular (p. ej. sin tarifa). */
  readonly estimatedPay: number | null;
}

export interface ExternalTripPayment extends ExternalTripExpenses {
  readonly id: string;
  readonly tripId: string;
  readonly tripCode: string;
  readonly employeeId: string;
  readonly employeeFullName: string;
  readonly isContractor: boolean;
  readonly originCity: string | null;
  readonly destinationCity: string | null;
  readonly departureDay: string | null;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly paidOn: string;
  readonly reason: string;
  readonly externallyPaidExpensesAmount: number;
  readonly createdAt: string;
  readonly createdByName: string | null;
}

export interface MarkTripsPaidOutsideInput {
  readonly employeeId: string;
  readonly tripIds: readonly string[];
  readonly paidOn: string;
  readonly reason: string;
  readonly expensesPaidExternally: boolean;
  /** Gastos que vio quien marca; el API no marca si ya cambiaron. */
  readonly expectedExpensesAmount?: number;
}

/** Tope del API por marca. */
export const MARK_TRIPS_MAX = 50;
