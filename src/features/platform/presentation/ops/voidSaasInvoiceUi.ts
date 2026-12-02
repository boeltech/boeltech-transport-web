import type { SaasCfdiStatusView } from "@shared/saas-cfdi";
import {
  isVoidSaasInvoiceErrorReason,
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

export function voidNeedsReplacement(
  hasStampedIngreso: boolean,
  voidReasonCode: string | null | undefined,
): boolean {
  return (
    hasStampedIngreso &&
    !!voidReasonCode &&
    isVoidSaasInvoiceErrorReason(voidReasonCode)
  );
}

export function voidChangeBullets(input: {
  hasStampedIngreso: boolean;
  voidReasonCode: string | null | undefined;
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
  if (
    input.voidReasonCode &&
    isVoidSaasInvoiceErrorReason(input.voidReasonCode)
  ) {
    bullets.push(input.copy.cancelSubstitute);
  } else if (input.voidReasonCode === "service_not_provided") {
    bullets.push(input.copy.cancelNoOp);
  } else {
    bullets.push(input.copy.cancelSubstitute);
  }
  return bullets;
}

export function voidSatHint(input: {
  hasStampedIngreso: boolean;
  voidReasonCode: string | null | undefined;
  satHint01: string;
  satHint03: string;
}): string | null {
  if (!input.hasStampedIngreso || !input.voidReasonCode) return null;
  if (input.voidReasonCode === "service_not_provided") return input.satHint03;
  if (isVoidSaasInvoiceErrorReason(input.voidReasonCode)) return input.satHint01;
  return null;
}

export function buildVoidSaasInvoicePayload(
  values: Pick<VoidSaasInvoiceFormData, "voidReasonCode" | "voidReason" | "replacementItems">,
  opts: { hasStampedIngreso: boolean },
): VoidPlatformSaasInvoicePayload {
  const stampedNeedsReplacement = voidNeedsReplacement(
    opts.hasStampedIngreso,
    values.voidReasonCode,
  );
  const item = values.replacementItems?.[0];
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
