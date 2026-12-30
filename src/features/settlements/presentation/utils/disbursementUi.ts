import {
  isOwnRecord,
  resolveSelfActionUi,
  type SelfApprovalCapability,
  type SelfApprovalPolicy,
} from "@features/approvals/domain";
import type { DisbursementBlock } from "../../domain/disbursement";
import type { DriverAdvance, DriverSettlement } from "../../domain/entities";
import { disbursementReasonText, type DisbursementSubject } from "../copy/disbursementCopy";
import { isSettlementAwaitingDisbursement, isSettlementMaker } from "./settlementCta";

/** Qué se ofrece para registrar un pago o la entrega de un anticipo. */
export type DisbursementUi =
  /** No espera pago o la persona no registra: no se ofrece nada. */
  | { kind: "none" }
  | { kind: "register"; selfConfirm: boolean }
  /** Lo registra otra persona: etiqueta «Participaste». */
  | { kind: "participated"; reason: string }
  /** Botón apagado con el motivo a la vista. */
  | { kind: "blocked"; reason: string };

function resolveDisbursementUi(input: {
  subject: DisbursementSubject;
  awaiting: boolean;
  canExecute: boolean;
  /** `null` o ausente (API anterior, bandeja o respuesta de una acción): capacidad general. */
  disbursement: DisbursementBlock | null | undefined;
  isOwn: boolean;
  policy: Pick<SelfApprovalCapability, "allowed"> | undefined;
}): DisbursementUi {
  const { subject, disbursement } = input;
  if (!input.awaiting || !input.canExecute) return { kind: "none" };

  if (disbursement) {
    if (disbursement.canAct) return { kind: "register", selfConfirm: disbursement.selfAction };
    if (disbursement.reason === "missing_permission") return { kind: "none" };
    return {
      kind: disbursement.reason === "other_can_register" ? "participated" : "blocked",
      reason: disbursementReasonText(disbursement.reason, subject),
    };
  }

  const selfUi = resolveSelfActionUi({ isOwn: input.isOwn, policy: input.policy });
  if (selfUi === "blocked_own") {
    return { kind: "participated", reason: disbursementReasonText("other_can_register", subject) };
  }
  return { kind: "register", selfConfirm: selfUi === "self_confirm" };
}

export function resolveSettlementDisbursementUi(input: {
  settlement: Parameters<typeof isSettlementAwaitingDisbursement>[0] &
    Pick<DriverSettlement, "createdBy" | "submittedBy" | "disbursement">;
  userId: string | null | undefined;
  policy: SelfApprovalPolicy | null | undefined;
  canExecute: boolean;
}): DisbursementUi {
  const { settlement } = input;
  return resolveDisbursementUi({
    subject: "settlement",
    awaiting: isSettlementAwaitingDisbursement(settlement),
    canExecute: input.canExecute,
    disbursement: settlement.disbursement,
    isOwn: isSettlementMaker(settlement, input.userId),
    policy: input.policy?.settlementDisburse,
  });
}

export function resolveAdvanceDisbursementUi(input: {
  advance: Pick<DriverAdvance, "status" | "createdBy" | "submittedBy" | "disbursement">;
  userId: string | null | undefined;
  policy: SelfApprovalPolicy | null | undefined;
  canExecute: boolean;
}): DisbursementUi {
  const { advance } = input;
  return resolveDisbursementUi({
    subject: "advance",
    awaiting: advance.status === "pending_disbursement",
    canExecute: input.canExecute,
    disbursement: advance.disbursement,
    isOwn: isOwnRecord(input.userId, [advance.createdBy, advance.submittedBy]),
    policy: input.policy?.advanceDisburse,
  });
}

/**
 * Pagos de un lote ya filtrado que quedarán «Autorregistrado». Sin el bloque del API,
 * los propios que pasaron el filtro son justo los que piden confirmación.
 */
export function countSelfRegistered(
  settlements: readonly Pick<DriverSettlement, "createdBy" | "submittedBy" | "disbursement">[],
  userId: string | null | undefined,
): number {
  return settlements.filter((settlement) =>
    settlement.disbursement
      ? settlement.disbursement.selfAction
      : isSettlementMaker(settlement, userId),
  ).length;
}
