import type { SaasCfdiArAddon, SaasCfdiVoidBlock } from "@shared/saas-cfdi";
import type { PlatformArCollection } from "../../domain/collections";
import type { PlatformSaasInvoiceStatusType } from "../../domain/entities";
import { isStampedIngresoView } from "./voidSaasInvoiceUi";

/**
 * Qué se puede hacer con un cobro, para el detalle y las filas de Cobranza.
 * Solo decide qué se ofrece; el API vuelve a validar cada acción.
 */
export type ChargeActionId =
  | "issue"
  | "register_payment"
  | "charge_card"
  | "correct_amount"
  | "change_due_date"
  | "correct_data"
  | "void"
  | "view_replacement"
  | "reissue";

export type ChargeActionBlock =
  | SaasCfdiVoidBlock
  | "card_confirming"
  | "card_paused"
  | "no_account"
  | "account_unknown";

export interface ChargeAction {
  id: ChargeActionId;
  /** Con motivo, la acción se muestra deshabilitada. */
  blockedBy: ChargeActionBlock | null;
}

export interface ChargeActionsInput {
  status: PlatformSaasInvoiceStatusType;
  /** Solo owner; support no recibe acciones. */
  canMutate: boolean;
  /** `cfdi.void_block`. `undefined` = no se sabe: se ofrece y decide el API. */
  voidBlock?: SaasCfdiVoidBlock | null;
  /** Con factura timbrada, corregir los datos la sustituye; sin ella, abre la ficha fiscal. */
  hasStampedInvoice?: boolean;
  /** `false` = el cliente no tiene cuenta: no hay dónde registrar el pago ni ficha fiscal. */
  hasAccount?: boolean;
  /** Falló la consulta del cliente: no se sabe si tiene cuenta. */
  accountUnknown?: boolean;
  cardConfirming?: boolean;
  canChargeCard?: boolean;
  /** En pausa por un depósito rechazado: se ofrece, desactivada. */
  cardPaused?: boolean;
  hasReplacement?: boolean;
  /** `undefined` = no se sabe: no se ofrece volver a emitir. */
  periodHasOtherActive?: boolean;
  /** El cobro tuvo factura timbrada. Solo `false` ofrece volver a emitir. */
  periodWasInvoiced?: boolean;
}

/** Impiden corregir, pero no anular. */
const BLOCKS_ONLY_CORRECTION: readonly SaasCfdiVoidBlock[] = [
  "cancelling",
  "substitute_original_cancelled",
];

export function chargeActions(input: ChargeActionsInput): ChargeAction[] {
  if (!input.canMutate) return [];
  const offer = (id: ChargeActionId, blockedBy: ChargeActionBlock | null = null): ChargeAction => ({
    id,
    blockedBy,
  });

  switch (input.status) {
    case "draft":
      return [offer("issue"), offer("void")];
    case "open": {
      const block = input.voidBlock ?? null;
      const correctionBlock = block ?? (input.cardConfirming ? "card_confirming" : null);
      const accountBlock = input.accountUnknown
        ? "account_unknown"
        : input.hasAccount === false
          ? "no_account"
          : null;
      return [
        offer("register_payment", accountBlock),
        ...(input.canChargeCard ? [offer("charge_card", input.cardPaused ? "card_paused" : null)] : []),
        offer("correct_amount", correctionBlock),
        offer("change_due_date"),
        offer("correct_data", input.hasStampedInvoice ? correctionBlock : accountBlock),
        offer("void", block && !BLOCKS_ONLY_CORRECTION.includes(block) ? block : null),
      ];
    }
    case "void":
      if (input.hasReplacement) return [offer("view_replacement")];
      return input.periodHasOtherActive === false && input.periodWasInvoiced === false
        ? [offer("reissue")]
        : [];
    default:
      return [];
  }
}

export function findChargeAction(
  actions: readonly ChargeAction[],
  id: ChargeActionId,
): ChargeAction | null {
  return actions.find((a) => a.id === id) ?? null;
}

/** La factura del cobro ya tiene folio fiscal, aunque su cancelación siga pendiente. */
export function hasStampedInvoice(cfdi: SaasCfdiArAddon | null | undefined): boolean {
  return Boolean(cfdi && (cfdi.uuid || isStampedIngresoView(cfdi.statusView)));
}

/** El riel o el último intento no permiten cobrar otra vez a la tarjeta guardada. */
export function hidesCardCharge(
  collection: Pick<PlatformArCollection, "state" | "cardRailEnabled"> | undefined,
): boolean {
  const state = collection?.state;
  return (
    state === "authentication" ||
    state === "confirming" ||
    state === "new_card" ||
    collection?.cardRailEnabled === false
  );
}

/** Otro cobro del mes sin anular; `undefined` mientras no se conoce la lista del cliente. */
export function otherActiveOfPeriod<T extends { periodKey: string; status: string }>(
  invoices: readonly T[] | undefined,
  periodKey: string,
): T | null | undefined {
  return invoices && (invoices.find((i) => i.periodKey === periodKey && i.status !== "void") ?? null);
}

/** Todas las facturas del cobro están canceladas; `false` si no tiene o aún no se conocen. */
export function onlyCancelledInvoices(
  documents: ReadonlyArray<{ kind: string; status: string }> | undefined,
): boolean {
  const invoices = documents?.filter((d) => d.kind === "I") ?? [];
  return invoices.length > 0 && invoices.every((d) => d.status === "cancelled");
}

/** Alguna factura del cobro se timbró, en cualquier estado; `undefined` si no se conocen. */
export function wasInvoiced(
  documents: ReadonlyArray<{ kind: string; uuid: string | null }> | undefined,
): boolean | undefined {
  return documents?.some((d) => d.kind === "I" && Boolean(d.uuid));
}
