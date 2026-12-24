/**
 * Textos de consola para comprobantes por atender (factura, complemento de pago y nota).
 * Un código sin texto propio cae en un mensaje neutro, nunca en Emisor fiscal.
 */
import {
  isPacFechaOutOfRangeMessage,
  isSaasCfdiCancelReview,
  isSaasCfdiEmitterSetupError,
  saasCfdiInReviewNextStep,
  type SaasCfdiReviewKind,
} from "./saasCfdiInReviewNextStep";
import type { SaasCfdiDocumentKind } from "./types";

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
      return "Faltan datos fiscales del cliente.";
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

/** Motivo corto, para una sola línea. */
function reviewReason(error: SaasCfdiReviewError): string {
  const code = (error.code ?? "").trim().toUpperCase();
  switch (saasCfdiInReviewNextStep(error.kind, error.code, error.message)) {
    case "contact_support":
      return "falta un dato del cobro; lo revisa soporte técnico";
    case "fix_receiver_requeue":
      return "faltan datos fiscales del cliente";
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
};

/** Línea de «Hoy» y de la ficha de la cuenta. */
export function saasCfdiAttentionText(input: {
  documentKind?: string | null;
  chargeFolio?: string | null;
  reason: "waiting_receiver" | "in_review" | "pending" | "retrying";
  error?: SaasCfdiReviewError;
}): string {
  const doc = DOC[parseSaasCfdiDocumentKind(input.documentKind)];
  const the = doc.the.charAt(0).toUpperCase() + doc.the.slice(1);
  const head = input.chargeFolio ? `${the} de ${input.chargeFolio}` : doc.a;
  if (input.reason === "waiting_receiver") return `${head} espera datos fiscales`;
  if (input.reason === "pending") return `${head} está por emitirse`;
  if (input.reason === "retrying") return `${head} aún no se timbra · se reintenta en automático`;
  const error = input.error ?? {};
  if (isSaasCfdiCancelReview(error.code)) {
    return `${head} sigue vigente · ${CANCEL_REASON[(error.code ?? "").trim().toUpperCase()]}`;
  }
  return `${head} está en revisión · ${reviewReason(error)}`;
}
