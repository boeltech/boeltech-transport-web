/**
 * Una sola acción sólida por estado y persona (PRD D5, VP-3). El API decide R5 en
 * `actions`; aquí solo se elige qué botón mostrar y se vuelve a validar al escribir.
 * F7 (P1-4 de V4): el paso sale de lo que hay en «Listos», no solo del estado de la
 * corrida, que también cuenta a quienes necesitan atención.
 */

import type { PayRunActions, PayRunState } from "../../domain/payRun";

export type PayRunPrimaryKind = "review_and_pay" | "submit" | "approve" | "register" | "none";

export interface PayRunPrimaryAction {
  readonly kind: PayRunPrimaryKind;
  readonly enabled: boolean;
  /** Motivo humano si está deshabilitada. */
  readonly disabledReason: string | null;
}

/** Conteos de «Listos» por paso (ver `payRunStages`). */
export interface PayRunStageCounts {
  /** Operadores con alguna semana sin pago. */
  readonly toWrite: number;
  /** Pagos en autorización. */
  readonly toApprove: number;
  /** Operadores con pagos autorizados por registrar. */
  readonly toRegister: number;
  /** Pagos ya registrados. */
  readonly paid: number;
}

const REASON_TEXT: Record<string, string> = {
  missing_permission: "Tu rol no tiene permiso para este paso.",
  not_exempt_role: "Tu rol no puede autorizar sus propios pagos.",
  counterpart_available: "Hay otra persona que autoriza: este paso le toca a ella.",
};

export function payRunReasonText(reason: string | null): string | null {
  if (!reason) return null;
  return REASON_TEXT[reason] ?? "No puedes hacer este paso.";
}

export function resolvePayRunPrimaryAction(input: {
  actions: PayRunActions;
  stages: PayRunStageCounts;
}): PayRunPrimaryAction {
  const { actions, stages } = input;

  if (stages.toWrite > 0) {
    if (actions.singleStep.allowed) {
      return { kind: "review_and_pay", enabled: true, disabledReason: null };
    }
    return {
      kind: "submit",
      enabled: actions.submit.allowed,
      disabledReason: actions.submit.allowed ? null : payRunReasonText(actions.submit.reason),
    };
  }
  if (stages.toApprove > 0) {
    return {
      kind: "approve",
      enabled: actions.approve.allowed,
      disabledReason: actions.approve.allowed
        ? null
        : (payRunReasonText(actions.approve.reason) ?? "Esperando autorización."),
    };
  }
  if (stages.toRegister > 0) {
    return {
      kind: "register",
      enabled: actions.disburse.allowed,
      disabledReason: actions.disburse.allowed ? null : payRunReasonText(actions.disburse.reason),
    };
  }
  if (stages.paid > 0) return { kind: "none", enabled: false, disabledReason: null };
  return { kind: "submit", enabled: false, disabledReason: "Sin operadores listos." };
}

export interface PayRunStep {
  readonly label: string;
  readonly active: boolean;
  readonly done: boolean;
}

/** H4: 2 pasos con «Revisar y pagar», 3 cuando hay autorización. */
export function payRunSteps(
  state: PayRunState,
  singleStep: boolean,
  stages?: PayRunStageCounts,
): PayRunStep[] {
  const labels = singleStep
    ? ["Revisar y pagar", "Registrar"]
    : ["Revisar", "Autorizar", "Registrar"];
  const index = (() => {
    if (stages) {
      if (stages.toWrite > 0) return 0;
      if (stages.toApprove > 0) return singleStep ? 0 : 1;
      if (stages.toRegister > 0) return labels.length - 1;
      if (stages.paid > 0) return labels.length;
    }
    if (state === "paid") return labels.length;
    if (state === "to_register") return labels.length - 1;
    if (state === "in_approval") return singleStep ? 0 : 1;
    return 0;
  })();
  return labels.map((label, i) => ({ label, active: i === index, done: i < index }));
}
