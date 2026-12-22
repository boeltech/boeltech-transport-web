import type { SaasCfdiStatusView } from "@shared/saas-cfdi";
import {
  voidRequiresReplacement,
  type VoidPlatformSaasInvoicePayload,
  type VoidSaasInvoiceReasonCode,
  type VoidSaasInvoiceReplacementItem,
} from "../../domain/entities";
import type { VoidSaasInvoiceFormData } from "../validation";

/** Vistas FS8 que implican ingreso timbrado (sustitución / cancel SAT). */
export const STAMPED_INGRESO_VIEWS = new Set<SaasCfdiStatusView>([
  "invoiced_cash",
  "invoiced_credit",
  "credit_open",
]);

/** Umbral SAT aceptación cancelación (> $1,000 MXN). */
export const CANCEL_PENDING_THRESHOLD_CENTS = 100_000;

export function isStampedIngresoView(
  statusView: SaasCfdiStatusView | null | undefined,
): boolean {
  return statusView != null && STAMPED_INGRESO_VIEWS.has(statusView);
}

/**
 * Preview display-only del cobro corregido. Misma tasa comercial 16 % que
 * usa Emitir; la fuente de verdad sigue siendo el API. No es regla SAT.
 */
export function previewReplacementTotals(
  quantity: number,
  unitPriceCents: number,
): { subtotalCents: number; taxCents: number; totalCents: number } {
  const qty = Number.isFinite(quantity) ? quantity : 0;
  const unit = Number.isFinite(unitPriceCents) ? unitPriceCents : 0;
  const subtotalCents = Math.round(qty * unit);
  const taxCents = Math.round(subtotalCents * 0.16);
  return {
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
  };
}

/** Tras void no timbrado, reemitir el mismo mes salvo si el motivo no deja saldo. */
export function voidFollowsWithReissue(
  hasStampedIngreso: boolean,
  voidReasonCode: string | null | undefined,
): boolean {
  if (hasStampedIngreso) return false;
  if (
    voidReasonCode === "service_not_provided" ||
    voidReasonCode === "duplicate"
  ) {
    return false;
  }
  return Boolean(voidReasonCode);
}

export function voidReasonCodeLabel(
  code: VoidSaasInvoiceReasonCode,
  hasStampedIngreso: boolean,
  copy: {
    reasonCodes: Record<VoidSaasInvoiceReasonCode, string>;
    reasonSubstituteSuffix: string;
    reasonNoBalanceSuffix: string;
  },
): string {
  const base = copy.reasonCodes[code];
  if (code === "service_not_provided") {
    return `${base}${copy.reasonNoBalanceSuffix}`;
  }
  if (
    hasStampedIngreso &&
    (code === "amount_error" || code === "data_error")
  ) {
    return `${base}${copy.reasonSubstituteSuffix}`;
  }
  return base;
}

export function voidNeedsReplacement(
  hasStampedIngreso: boolean,
  voidReasonCode: string | null | undefined,
  hasReplacementItems = false,
): boolean {
  if (!hasStampedIngreso || !voidReasonCode) return false;
  return voidRequiresReplacement({
    voidReasonCode,
    hasReplacementItems,
  });
}

/**
 * H11: para `other` con I stamped, el operador puede elegir corrección (01)
 * marcando que quiere mandar replacement, o anular sin sustituto (03).
 */
export function voidOtherAllowsOptionalReplacement(
  hasStampedIngreso: boolean,
  voidReasonCode: string | null | undefined,
): boolean {
  return hasStampedIngreso && voidReasonCode === "other";
}

export function voidChangeBullets(input: {
  hasStampedIngreso: boolean;
  voidReasonCode: string | null | undefined;
  /** Si el operador eligió enviar replacement en `other`. */
  wantsReplacement?: boolean;
  copy: {
    voided: string;
    stripeStops: string;
    discardPending: string;
    cancelSubstitute: string;
    cancelNoOp: string;
  };
}): string[] {
  const bullets = [input.copy.voided, input.copy.stripeStops];
  if (!input.hasStampedIngreso) {
    bullets.push(input.copy.discardPending);
    return bullets;
  }
  const needs = voidNeedsReplacement(
    input.hasStampedIngreso,
    input.voidReasonCode,
    Boolean(input.wantsReplacement),
  );
  if (needs) {
    bullets.push(input.copy.cancelSubstitute);
  } else if (
    input.voidReasonCode === "service_not_provided" ||
    input.voidReasonCode === "duplicate" ||
    input.voidReasonCode === "other"
  ) {
    bullets.push(input.copy.cancelNoOp);
  } else {
    bullets.push(input.copy.cancelSubstitute);
  }
  return bullets;
}

export function voidSatHint(input: {
  hasStampedIngreso: boolean;
  voidReasonCode: string | null | undefined;
  wantsReplacement?: boolean;
  satHint01: string;
  satHint03: string;
}): string | null {
  if (!input.hasStampedIngreso || !input.voidReasonCode) return null;
  if (
    voidNeedsReplacement(
      input.hasStampedIngreso,
      input.voidReasonCode,
      Boolean(input.wantsReplacement),
    )
  ) {
    return input.satHint01;
  }
  if (
    input.voidReasonCode === "service_not_provided" ||
    input.voidReasonCode === "duplicate" ||
    input.voidReasonCode === "other"
  ) {
    return input.satHint03;
  }
  return null;
}

export function buildVoidSaasInvoicePayload(
  values: Pick<VoidSaasInvoiceFormData, "voidReasonCode" | "voidReason" | "replacementItems">,
  opts: { hasStampedIngreso: boolean },
): VoidPlatformSaasInvoicePayload {
  const item = values.replacementItems?.[0];
  const hasItem = Boolean(item?.description?.trim());
  const stampedNeedsReplacement = voidNeedsReplacement(
    opts.hasStampedIngreso,
    values.voidReasonCode,
    hasItem,
  );
  const replacementItem: VoidSaasInvoiceReplacementItem | null =
    stampedNeedsReplacement && item?.description?.trim()
      ? {
          kind: item.kind,
          code: item.code ?? null,
          description: item.description.trim(),
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          ...(item.totalCents != null ? { totalCents: item.totalCents } : {}),
        }
      : null;

  return {
    voidReasonCode: values.voidReasonCode as VoidSaasInvoiceReasonCode,
    voidReason: values.voidReason?.trim() || null,
    ...(replacementItem
      ? { replacement: { items: [replacementItem] } }
      : {}),
  };
}
