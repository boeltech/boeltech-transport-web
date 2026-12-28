/** QA-43 · Reglas de «Pago fuera de ciclo» cuando el sueldo del periodo ya se pagó fuera. */

import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import type { PeriodicBlockPreview, SettlementPreview } from "../../domain/entities";
import type {
  ExternalPeriodPaymentInput,
  PeriodBlockConcept,
  PeriodBlockConceptAmount,
} from "../../domain/externalPayments";
import {
  applyTemplateDeductionsByPriority,
  computeSettlementTotals,
  roundCents,
  sumManualItems,
  type ManualSettlementItem,
} from "../../domain/settlementTotals";

export type SalaryAnswer = "include" | "trip_only";

/** Con un API anterior el campo se ignora y se pagaría el sueldo: no se ofrece. */
export function supportsTripOnly(block: PeriodicBlockPreview | undefined): boolean {
  return block?.canPayTripOnly !== undefined && block.concepts !== undefined;
}

/** Conceptos con dinero del periodo; los de $0 no crean partida ni se preguntan. */
export function payableConcepts(
  block: PeriodicBlockPreview | undefined,
): readonly PeriodBlockConceptAmount[] {
  return (block?.concepts ?? []).filter((row) => row.amount !== 0);
}

export function shouldAskSalary(block: PeriodicBlockPreview | undefined): boolean {
  return (
    supportsTripOnly(block) && block?.status === "included" && payableConcepts(block).length > 0
  );
}

/**
 * `null` = no quedó nada marcado como pagado fuera. Un concepto en $0 va con lo pagado:
 * dejarlo fuera dejaría el periodo a medias sin nada por pagar.
 */
export function toExternalPeriodPayment(
  concepts: readonly PeriodBlockConceptAmount[],
  uncovered: ReadonlySet<PeriodBlockConcept>,
): ExternalPeriodPaymentInput | null {
  const isPending = (row: PeriodBlockConceptAmount) =>
    row.amount !== 0 && uncovered.has(row.concept);
  if (concepts.every((row) => row.amount === 0 || isPending(row))) return null;
  const covers = concepts.filter((row) => !isPending(row)).map((row) => row.concept);
  return covers.length === concepts.length ? { scope: "full" } : { scope: "partial", covers };
}

/** La vista previa recibida excluye justo lo que se marcó: sin esto no se guarda ni se envía. */
export function previewConfirmsPayment(
  preview: SettlementPreview | undefined,
  payment: ExternalPeriodPaymentInput,
): boolean {
  const block = preview?.periodicBlock;
  if (block?.status !== "excluded_external" || !block.concepts) return false;
  return payableConcepts(block).every(
    (row) =>
      row.included === (payment.scope === "partial" && !payment.covers.includes(row.concept)),
  );
}

/** Lo pagado fuera que no suma en este pago. */
export function conceptsPaidOutside(
  block: PeriodicBlockPreview | undefined,
): readonly PeriodBlockConceptAmount[] {
  if (block?.status !== "excluded_external") return [];
  const covers = block.externalDeclaration?.covers;
  return payableConcepts(block).filter(
    (row) => !row.included && (!covers || covers.includes(row.concept)),
  );
}

/** Neto de la vista previa completa sin los conceptos pagados fuera; misma aritmética que el API. */
export function estimateNet(
  preview: SettlementPreview,
  paidOutside: ReadonlySet<PeriodBlockConcept>,
  inputs: {
    readonly manualItems: readonly ManualSettlementItem[];
    readonly advancesDeducted: number;
    readonly confirmedReimbursements: number;
  },
): number {
  const { summary } = preview;
  const earned =
    summary.totalCommissions +
    (paidOutside.has("base_salary") ? 0 : summary.totalBaseSalary) +
    (paidOutside.has("fixed_allowances") ? 0 : (summary.totalFixedAllowances ?? 0));
  const templateDeductions = paidOutside.has("template_deductions")
    ? 0
    : preview.deductions?.length
      ? applyTemplateDeductionsByPriority(
          earned + sumManualItems(inputs.manualItems).additions,
          preview.deductions,
        ).reduce((sum, line) => sum + line.appliedAmount, 0)
      : (summary.totalDeductions ?? 0);
  return computeSettlementTotals(
    {
      calculatedGross: roundCents(
        earned + summary.totalReimbursements + inputs.confirmedReimbursements,
      ),
      templateDeductions: roundCents(templateDeductions),
      advancesDeducted: inputs.advancesDeducted,
    },
    inputs.manualItems,
  ).netAmount;
}

/** Rechazos del alta que cambian lo que se puede elegir: se muestra el motivo y se recalcula. */
const EXTERNAL_PAYMENT_CREATE_ERRORS = new Set([
  "EXTERNAL_PAYMENT_NOT_ALLOWED",
  "PERIODIC_BLOCK_ALREADY_IN_SETTLEMENT",
  "PERIOD_BEFORE_HIRE",
  "PERIOD_PARTIAL_EXTERNAL",
  "PERIODIC_BLOCK_NOT_APPLICABLE",
  "TRIP_ONLY_REQUIRES_TRIPS",
  "TRIP_PAID_EXTERNALLY",
]);

export function externalPaymentCreateError(error: unknown): string | null {
  return isApiError(error) && error.code && EXTERNAL_PAYMENT_CREATE_ERRORS.has(error.code)
    ? getErrorMessage(error)
    : null;
}
