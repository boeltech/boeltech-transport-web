/**
 * F7 R5/R6 — filtrado local de lote antes de abrir Sheet / llamar API.
 * Los omitidos no bloquean el resto; se muestran con motivo.
 */

import {
  resolveApprovalActionUi,
  type ApprovalActionUi,
  type SelfApprovalPolicy,
} from "@features/approvals/domain";
import {
  approvalActionStateLabel,
  approvalWaitingReason,
} from "@features/approvals/presentation";
import type { DriverSettlement } from "../../domain/entities";
import type { SettlementBatchLocalOmit } from "../../domain/settlementBatch";
import { resolveSettlementDisbursementUi } from "./disbursementUi";
import { isSettlementMaker } from "./settlementCta";

export type SettlementBatchActionKind = "approve" | "reject" | "disburse";

export interface SettlementBatchPartition {
  readonly eligible: readonly DriverSettlement[];
  readonly omitted: readonly SettlementBatchLocalOmit[];
}

type OmitReason = Pick<SettlementBatchLocalOmit, "reasonCode" | "reason">;

const NOT_IN_APPROVAL: OmitReason = {
  reasonCode: "wrong_status",
  reason: "Este pago no está en autorización",
};

const NOT_READY_TO_REGISTER: OmitReason = {
  reasonCode: "wrong_status",
  reason: "Este pago aún no está listo para registrar",
};

const MISSING_REVISION: OmitReason = {
  reasonCode: "concurrency",
  reason: "Falta la revisión de autorización; recarga el listado",
};

interface BatchContext {
  userId: string | null | undefined;
  selfApprovalPolicy: SelfApprovalPolicy | null | undefined;
  canUpdate: boolean;
  canExecute: boolean;
}

/** El motivo cierra una lista separada por «;»: va sin punto final. */
function withoutFinalPeriod(text: string): string {
  return text.replace(/\.$/, "");
}

function decisionOmit(actionUi: ApprovalActionUi): OmitReason | null {
  switch (actionUi.kind) {
    case "act":
      return null;
    case "own_blocked":
      return {
        reasonCode: "self_actor",
        reason: "Participaste en este pago: lo autoriza o rechaza otra persona",
      };
    case "already_signed":
    case "waiting":
    case "no_active_eligible": {
      const reason = approvalWaitingReason(actionUi) ?? approvalActionStateLabel(actionUi);
      return reason
        ? { reasonCode: "not_eligible", reason: withoutFinalPeriod(reason) }
        : NOT_IN_APPROVAL;
    }
    default:
      return NOT_IN_APPROVAL;
  }
}

function omitReasonFor(
  settlement: DriverSettlement,
  kind: SettlementBatchActionKind,
  ctx: BatchContext,
): OmitReason | null {
  if (kind !== "disburse") {
    const isPending = settlement.status === "pending_approval";
    if (!ctx.canUpdate || !isPending) return NOT_IN_APPROVAL;
    return decisionOmit(
      resolveApprovalActionUi(settlement.approval, {
        isOwn: isSettlementMaker(settlement, ctx.userId),
        selfPolicy: ctx.selfApprovalPolicy?.settlementApprove,
        canDecide: ctx.canUpdate,
        isPending,
        userId: ctx.userId,
      }),
    );
  }

  const ui = resolveSettlementDisbursementUi({
    settlement,
    userId: ctx.userId,
    policy: ctx.selfApprovalPolicy,
    canExecute: ctx.canExecute,
  });
  switch (ui.kind) {
    case "none":
      return NOT_READY_TO_REGISTER;
    case "participated":
      return { reasonCode: "self_actor", reason: withoutFinalPeriod(ui.reason) };
    case "blocked":
      return { reasonCode: "not_eligible", reason: withoutFinalPeriod(ui.reason) };
    case "register":
      return settlement.approvalRevision ? null : MISSING_REVISION;
  }
}

/**
 * Parte la selección en elegibles vs omitidos (R6), con la misma regla por pago que el
 * detalle:
 * - self_actor: participó y lo hace otra persona
 * - not_eligible: la regla u otro motivo no lo deja decidir o registrar
 * - wrong_status: el estado o el permiso no admiten la acción
 * - concurrency (disburse): sin `approvalRevision` no se puede registrar
 */
export function partitionSettlementsForBatch(
  input: BatchContext & {
    settlements: readonly DriverSettlement[];
    kind: SettlementBatchActionKind;
  },
): SettlementBatchPartition {
  const eligible: DriverSettlement[] = [];
  const omitted: SettlementBatchLocalOmit[] = [];

  for (const settlement of input.settlements) {
    const omit = omitReasonFor(settlement, input.kind, input);
    if (!omit) {
      eligible.push(settlement);
      continue;
    }
    omitted.push({
      settlementId: settlement.id,
      settlementNumber: settlement.settlementNumber,
      employeeFullName: settlement.employeeFullName,
      ...omit,
    });
  }

  return { eligible, omitted };
}

/** Agrupa motivos de omitidos para toast/banner («n pagos salen del lote: …»). */
export function summarizeBatchOmits(
  omitted: readonly SettlementBatchLocalOmit[],
): string {
  if (omitted.length === 0) return "";
  const byReason = new Map<string, number>();
  for (const row of omitted) {
    byReason.set(row.reason, (byReason.get(row.reason) ?? 0) + 1);
  }
  const parts = [...byReason.entries()].map(([reason, count]) =>
    count === 1 ? reason : `${reason} (${count})`,
  );
  return parts.join("; ");
}

/**
 * SPEI vs efectivo para el Sheet (solo boolean hasClabe — nunca CLABE).
 * Si el mapa no conoce al empleado, asume SPEI (el API sigue siendo SoT).
 */
export function partitionSettlementsByClabe(
  settlements: readonly DriverSettlement[],
  hasClabeByEmployeeId: ReadonlyMap<string, boolean>,
): {
  spei: readonly DriverSettlement[];
  cash: readonly DriverSettlement[];
} {
  const spei: DriverSettlement[] = [];
  const cash: DriverSettlement[] = [];
  for (const s of settlements) {
    const hasClabe = hasClabeByEmployeeId.get(s.employeeId);
    if (hasClabe === false) cash.push(s);
    else spei.push(s);
  }
  return { spei, cash };
}

export function sumNetAmount(settlements: readonly DriverSettlement[]): number {
  return settlements.reduce((sum, s) => sum + s.netAmount, 0);
}
