import type { Invoice } from "@features/invoicing/domain";

type PendingResendFields = Pick<
  Invoice,
  "satCancellationSatState" | "cancellationResendAllowed"
>;

/** Sin `cancellationResendAllowed` (API previa) la UI no distingue sub-estados SAT. */
export function hasCancellationSatSubState(
  invoice: PendingResendFields,
): boolean {
  return invoice.cancellationResendAllowed !== undefined;
}

/**
 * Reenvío desde `pending_receiver` en la web: solo con rechazo del receptor y
 * la pista del API. «Sin confirmar» nunca se reenvía desde la web aunque el
 * API lo permita (solo vía soporte).
 */
export function canOfferResendFromPending(
  invoice: PendingResendFields,
): boolean {
  return (
    invoice.satCancellationSatState === "rejected" &&
    invoice.cancellationResendAllowed === true
  );
}
