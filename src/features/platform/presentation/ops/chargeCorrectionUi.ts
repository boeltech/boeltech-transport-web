import type { useToast } from "@shared/hooks";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { isSaasInvoiceVoidedError } from "../../application/saasInvoiceVoidedError";
import type {
  PlatformSaasInvoiceDetail,
  PlatformSaasInvoiceLink,
  PlatformVoidedSaasInvoice,
} from "../../domain/entities";
import { platformCopy } from "../copy/platformCopy";
import { formatCollectionsCents } from "./opsCollectionsCopy";

export interface CorrectionSheetProps {
  invoice: PlatformSaasInvoiceDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountLabel?: string | null;
  /** Abre el cobro corregido. */
  onOpenReplacement: (invoiceId: string) => void;
  /** Abre la factura cuya cancelación quedó pendiente. */
  onOpenInvoice: () => void;
  /** Abre la factura del cobro corregido. */
  onOpenReplacementInvoice: (charge: PlatformSaasInvoiceLink) => void;
}

type Toast = ReturnType<typeof useToast>["toast"];

/** La factura del cobro corregido no se timbró; `null` = aviso normal. */
function unstampedNotice(
  result: PlatformVoidedSaasInvoice["correctionResult"],
): { title: string; description: string } | null {
  const copy = platformCopy.ar.void;
  switch (result?.status) {
    case "held_original_cancelled":
      return copy.correctedHeld;
    case "waiting_sat":
      return {
        title: copy.correctedWaitingSat.title,
        description: copy.correctedWaitingSat.description(result.originalCheckMinutes),
      };
    case "waiting_original_cancellation":
      return copy.correctedWaitingCancellation;
    default:
      return null;
  }
}

export function toastCorrected(
  toast: Toast,
  voided: PlatformVoidedSaasInvoice,
  {
    onOpenReplacement,
    onOpenReplacementInvoice,
  }: Pick<CorrectionSheetProps, "onOpenReplacement" | "onOpenReplacementInvoice">,
) {
  const next = voided.replacedBy;
  const result = voided.correctionResult;
  const notice = unstampedNotice(result);
  if (result && notice) {
    toast({
      ...notice,
      variant: "warning",
      duration: 12_000,
      ...(result.status === "held_original_cancelled"
        ? {
            action: {
              label: platformCopy.ar.void.openInvoice,
              onClick: () =>
                onOpenReplacementInvoice({
                  id: result.replacementInvoiceId,
                  folio: next?.folio ?? null,
                }),
            },
          }
        : {}),
    });
    return;
  }
  toast({
    title: "Cobro corregido",
    description: next?.folio
      ? `Este quedó Anulado y lo sustituye ${next.folio}.`
      : "Este quedó Anulado y lo sustituye uno nuevo.",
    variant: "success",
    ...(next
      ? { action: { label: "Ver el corregido", onClick: () => onOpenReplacement(next.id) } }
      : {}),
  });
}

/**
 * Error al corregir. `null` = el cobro sí se anuló y solo falta la cancelación ante el SAT:
 * ya se avisó y la hoja se cierra. Si no, el texto que se muestra en la hoja.
 */
export function describeCorrectionError(
  error: unknown,
  toast: Toast,
  onOpenInvoice: () => void,
): { title: string; description: string } | null {
  if (isSaasInvoiceVoidedError(error)) {
    const copy = platformCopy.ar.void;
    toast({
      title: "El cobro se corrigió",
      description: copy.voidedPending,
      variant: "warning",
      duration: 12_000,
      action: { label: copy.openInvoice, onClick: onOpenInvoice },
    });
    return null;
  }
  const notice = describeSendOnceError(error, "No se pudo corregir el cobro");
  if (isApiError(error) && error.code === "SAAS_CFDI_SUBSTITUTE_ORIGINAL_CANCELLED") {
    return { ...notice, description: platformCopy.ar.void.heldSubstitute };
  }
  // El API dice en qué línea está el problema, contando desde 0.
  const line =
    isApiError(error) && error.code === "SAAS_VOID_REPLACEMENT_INVALID"
      ? error.details?.line
      : undefined;
  return typeof line === "number"
    ? { ...notice, description: `Concepto ${line + 1}: ${notice.description}` }
    : notice;
}

/** «Transportes Altiplano · TLXC-2609-0031 · $6,120.00» */
export function chargeSheetSubtitle(
  invoice: PlatformSaasInvoiceDetail,
  accountLabel: string | null | undefined,
): string {
  return [accountLabel, invoice.folio, formatCollectionsCents(invoice.totalCents)]
    .filter(Boolean)
    .join(" · ");
}
