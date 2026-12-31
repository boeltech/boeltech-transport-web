/**
 * Textos de consola para comprobantes por atender (factura, complemento de pago y nota).
 * Un código sin texto propio cae en un mensaje neutro, nunca en Emisor fiscal.
 */
import {
  SAAS_CFDI_COMPLEMENT_RECEIVER_DIFFERS_CODE,
  SAAS_CFDI_PAYMENT_TAX_RATE_CODE,
  isPacFechaOutOfRangeMessage,
  isSaasCfdiCancelReview,
  isSaasCfdiEmitterSetupError,
  saasCfdiInReviewNextStep,
  type SaasCfdiReviewKind,
} from "./saasCfdiInReviewNextStep";
import type { SaasCfdiDocumentKind, SaasCfdiHoldReason } from "./types";

function isPaymentTaxRateRejection(error: SaasCfdiReviewError | null | undefined): boolean {
  return (
    (error?.kind ?? "").trim().toLowerCase() === "validation" &&
    (error?.code ?? "").trim().toLowerCase() === SAAS_CFDI_PAYMENT_TAX_RATE_CODE
  );
}

export function isSaasCfdiComplementReceiverDiffers(
  error: SaasCfdiReviewError | null | undefined,
): boolean {
  return (error?.code ?? "").trim().toLowerCase() === SAAS_CFDI_COMPLEMENT_RECEIVER_DIFFERS_CODE;
}

/** Un renglón por idea: quien lo muestra conserva los saltos de línea. */
const COMPLEMENT_RECEIVER_DIFFERS_TEXT = [
  "Las facturas de este pago son del mismo RFC, con datos fiscales distintos, y ese RFC ya no es el de la cuenta. No registres el pago otra vez.",
  "Si el RFC de la cuenta se cambió por error: corrígelo, revisa sus demás datos y reencola el timbrado.",
  "Si el cliente sí cambió de RFC: no reencoles. Pídele la constancia vigente del RFC de las facturas y avisa al propietario de la consola.",
].join("\n");
const COMPLEMENT_DEADLINE_TEXT = "El complemento vence el día 5 del mes siguiente al pago.";

const DOC: Record<
  SaasCfdiDocumentKind,
  { the: string; ofThe: string; a: string; of: string; stamped: string }
> = {
  I: {
    the: "la factura",
    ofThe: "de la factura",
    a: "Una factura",
    of: "de esta factura",
    stamped: "timbrada",
  },
  P: {
    the: "el complemento de pago",
    ofThe: "del complemento de pago",
    a: "Un complemento de pago",
    of: "de este complemento",
    stamped: "timbrado",
  },
  E: {
    the: "la nota de crédito",
    ofThe: "de la nota de crédito",
    a: "Una nota de crédito",
    of: "de esta nota",
    stamped: "timbrada",
  },
};

export function parseSaasCfdiDocumentKind(kind: string | null | undefined): SaasCfdiDocumentKind {
  return kind === "P" || kind === "E" ? kind : "I";
}

export interface SaasCfdiReviewError {
  kind?: string | null;
  code?: string | null;
  message?: string | null;
}

/** Motivo largo (hoja de la factura). La cancelación tiene su propia hoja. */
export function saasCfdiReviewText(
  documentKind: SaasCfdiDocumentKind,
  error: SaasCfdiReviewError | null | undefined,
  reviewKind?: SaasCfdiReviewKind | null,
  /** Quien ya muestra la fecha límite exacta no repite la regla del plazo. */
  showsDeadline = false,
): string {
  const doc = DOC[documentKind];
  const code = (error?.code ?? "").trim().toUpperCase();
  const step = saasCfdiInReviewNextStep(error?.kind, error?.code, error?.message, reviewKind);
  switch (step) {
    case "retry_cancel":
      return `La cancelación ${doc.ofThe} no se completó. Pide a soporte técnico que lo revise.`;
    case "contact_support":
      return "Falta un dato del cobro que no se corrige desde aquí. Pide a soporte técnico que lo revise.";
    case "fix_receiver_requeue":
      return isSaasCfdiComplementReceiverDiffers(error)
        ? [COMPLEMENT_RECEIVER_DIFFERS_TEXT, ...(showsDeadline ? [] : [COMPLEMENT_DEADLINE_TEXT])].join("\n")
        : "Faltan datos fiscales del cliente.";
    case "fix_receiver_rfc":
      return "Esta factura sustituye a otra emitida con otro RFC y no se timbró. Si el RFC de la cuenta está mal, corrígelo; se timbra sola únicamente si la factura anterior sigue vigente en el SAT. Si el equivocado era el anterior, tu contador cancela la original con motivo 02, espera a que el SAT la muestre cancelada y emite la nueva a mano, con relación 04 a la original. Después, usa «Cerrar sin timbrar», aunque el cobro no esté pagado; no cambies el RFC antes de cerrarla. Si el cliente cambió de RFC, la factura anterior era correcta y sigue vigente en el SAT, vuelve a poner el RFC anterior hasta que se cancele. Mientras tanto, las demás facturas de la cuenta también saldrían con ese RFC.";
    case "held_original_cancelled":
      return "Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro.";
    case "fix_receiver":
      return "El SAT rechazó los datos fiscales del cliente. Corrígelos y después reintenta.";
    case "fix_emitter":
      return "El SAT rechazó los datos del emisor. Corrige Emisor fiscal y después reintenta.";
    case "fix_data":
      return `El PAC rechazó los datos ${doc.of}. Corrige los datos fiscales del cliente o del emisor, según el mensaje, y después reintenta; si se repite, pide a soporte técnico que lo revise.`;
    case "requeue_ops":
      return isSaasCfdiEmitterSetupError(error?.kind, error?.code)
        ? "Faltan datos o el certificado del emisor."
        : `No se pudo timbrar ${doc.the}. Reencola el timbrado; si se repite, pide a soporte técnico que lo revise.`;
    case "retry":
      if (isPaymentTaxRateRejection(error)) {
        return "El SAT rechazó la tasa de IVA de este complemento de pago. Los datos del cliente están bien: pulsa «Reintentar ahora» para generarlo de nuevo. Si se repite, pide a soporte técnico que lo revise.";
      }
      if (code === "CHARGE_RESULT_UNKNOWN") {
        return "Stripe no confirmó a tiempo si cobró la tarjeta. Revisa el cobro en Stripe y después reintenta.";
      }
      if (code === "SAAS_CFDI_STAMP_UNCONFIRMED") {
        return `El PAC no confirmó si ${doc.the} quedó ${doc.stamped}. Reintenta para consultarlo; no se timbra otra vez hasta saberlo.`;
      }
      if (code === "SAAS_CFDI_SIGNED_XML_UNREADABLE") {
        return `No pudimos leer el archivo guardado ${doc.of}. Reintenta en unos minutos.`;
      }
      if (code === "401" || isPacFechaOutOfRangeMessage(error?.message)) {
        return "El PAC rechazó la fecha de emisión. Reintenta para timbrar con la fecha actual; si se repite, pide a soporte técnico que lo revise.";
      }
      return `No se pudo timbrar ${doc.the}. Puedes reintentar; si se repite, pide a soporte técnico que lo revise.`;
    case "none":
      return `No se pudo timbrar ${doc.the}. Pide a soporte técnico que lo revise.`;
  }
}

const HOLD_TEXT: Record<SaasCfdiHoldReason, string> = {
  account_not_enabled:
    "La facturación de esta cuenta no está activada. El comprobante queda en espera y sale solo cuando se active.",
  before_account_start:
    "Este cobro es anterior al inicio de facturación de la cuenta. El comprobante queda en espera y no sale solo.",
};

const HOLD_TEXT_ORIGINAL_CANCELLED: Record<SaasCfdiHoldReason, string> = {
  account_not_enabled: "La facturación de esta cuenta no está activada.",
  before_account_start: "Este cobro es anterior al inicio de facturación de la cuenta.",
};

/** Comprobante retenido (hoja de la factura); `null` si no lo está. */
export function saasCfdiHoldText(
  reason: SaasCfdiHoldReason | null | undefined,
  /** Sustituta con la original cancelada: al activarse no sale sola, se detiene. */
  originalCancelled = false,
): string | null {
  if (!reason) return null;
  return (originalCancelled ? HOLD_TEXT_ORIGINAL_CANCELLED : HOLD_TEXT)[reason];
}

const HOLD_REASON: Record<SaasCfdiHoldReason, string> = {
  account_not_enabled: "la facturación de la cuenta no está activada",
  before_account_start: "el cobro es anterior al inicio de facturación de la cuenta",
};

/** Motivo corto, para una sola línea. */
function reviewReason(error: SaasCfdiReviewError): string {
  const code = (error.code ?? "").trim().toUpperCase();
  switch (saasCfdiInReviewNextStep(error.kind, error.code, error.message)) {
    case "contact_support":
      return "falta un dato del cobro; lo revisa soporte técnico";
    case "fix_receiver_requeue":
      return isSaasCfdiComplementReceiverDiffers(error)
        ? "sus facturas tienen datos fiscales distintos y su RFC ya no es el de la cuenta"
        : "faltan datos fiscales del cliente";
    case "fix_receiver_rfc":
      return "el RFC de la cuenta no es el de la factura que sustituye";
    case "held_original_cancelled":
      return "la factura anterior ya está cancelada en el SAT";
    case "fix_receiver":
      return "el SAT rechazó los datos fiscales del cliente";
    case "fix_emitter":
      return "el SAT rechazó los datos del emisor";
    case "fix_data":
      return "el PAC rechazó los datos";
    case "requeue_ops":
      if (isSaasCfdiEmitterSetupError(error.kind, error.code)) {
        return "faltan datos o el certificado del emisor";
      }
      break;
    case "retry":
      if (isPaymentTaxRateRejection(error)) return "el SAT rechazó la tasa de IVA; basta reintentar";
      if (code === "CHARGE_RESULT_UNKNOWN") return "Stripe no confirmó el cobro";
      if (code === "SAAS_CFDI_STAMP_UNCONFIRMED") return "falta confirmar si se timbró";
      if (code === "SAAS_CFDI_SIGNED_XML_UNREADABLE") return "no se pudo leer su archivo";
      break;
  }
  return "no se pudo timbrar";
}

const CANCEL_REASON: Record<string, string> = {
  CANCEL_REJECTED_BY_RECEIVER: "el cliente no aceptó la cancelación",
  CANCEL_PENDING_TIMEOUT: "el cliente no respondió a la cancelación",
  CANCEL_RETRY_EXHAUSTED: "no se pudo enviar la cancelación",
  CANCEL_NOT_REFLECTED: "el SAT no muestra la solicitud de cancelación",
};

/** Línea de «Hoy» y de la ficha de la cuenta. */
export function saasCfdiAttentionText(input: {
  documentKind?: string | null;
  chargeFolio?: string | null;
  reason:
    | "waiting_receiver"
    | "in_review"
    | "pending"
    | "retrying"
    | "charge_pending"
    | "original_check"
    | "cancel_waiting";
  /** Retenido: manda sobre lo que promete que sale solo, no sobre lo que hay que corregir. */
  holdReason?: SaasCfdiHoldReason | null;
  error?: SaasCfdiReviewError;
}): string {
  const doc = DOC[parseSaasCfdiDocumentKind(input.documentKind)];
  const the = doc.the.charAt(0).toUpperCase() + doc.the.slice(1);
  const head = input.chargeFolio ? `${the} de ${input.chargeFolio}` : doc.a;
  if (input.reason === "waiting_receiver") return `${head} espera datos fiscales`;
  if (
    input.holdReason &&
    (input.reason === "pending" ||
      input.reason === "retrying" ||
      input.reason === "charge_pending" ||
      input.reason === "original_check")
  ) {
    return `${head} está en espera · ${HOLD_REASON[input.holdReason]}`;
  }
  if (input.reason === "pending") return `${head} está por emitirse`;
  if (input.reason === "retrying") return `${head} aún no se timbra · se reintenta en automático`;
  if (input.reason === "charge_pending") return `${head} espera a que termine un cobro con tarjeta`;
  if (input.reason === "original_check") {
    const missing =
      (input.error?.code ?? "").trim().toUpperCase() === "SAAS_CFDI_STAMP_UNCONFIRMED"
        ? "falta confirmar si se timbró"
        : "falta confirmar en el SAT el estado de la factura anterior";
    return `${head} sigue en espera · ${missing}`;
  }
  if (input.reason === "cancel_waiting") {
    return `${head} sigue vigente · la cancelación sigue sin respuesta final del SAT`;
  }
  const error = input.error ?? {};
  if (isSaasCfdiCancelReview(error.code)) {
    return `${head} sigue vigente · ${CANCEL_REASON[(error.code ?? "").trim().toUpperCase()]}`;
  }
  return `${head} está en revisión · ${reviewReason(error)}`;
}
