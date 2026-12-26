import type { RepCorrection, RepCorrectionState } from "./repCorrection";

/** Textos por estado: dictamen fiscal del pedido 2026-12-25, sección 7. */
const STATE_TEXT: Record<RepCorrectionState, string> = {
  pending_stamp: "Corrección pendiente",
  to_request: "Corrección pendiente",
  in_process: "Sustituido. Cancelación en espera del cliente",
  unconfirmed: "Enviada; el SAT aún no la refleja",
  rejected:
    "El cliente rechazó la cancelación. El complemento anterior sigue vigente",
  expired:
    "El cliente no respondió. El complemento anterior sigue vigente",
  review: "No se pudo cancelar. Requiere revisión",
  cancelled: "Sustituido y cancelado",
};

export const repCorrectionCopy = {
  /** Pago atorado: la cancelación va primero y el sustituto aún no existe. */
  inProcessWithoutSubstitute: "Cancelación en espera del cliente",
  cancelledWithoutSubstitute:
    "Complemento anterior cancelado. Falta timbrar el nuevo",
  blocksNext: "Los complementos siguientes esperan esta corrección.",
  rejectedHint: "Habla con tu cliente antes de volver a pedirla.",
  expiredHint:
    "Vuelve a pedirla. Esta vez tu cliente tiene que aceptarla en el SAT.",
  /** Enviada con un proveedor que no puede preguntar al SAT: nada se actualiza solo. */
  sentWithoutSatCheck:
    "Cancelación enviada. Este proveedor no permite consultar al SAT: revisa el estado en el portal del SAT.",
  confirmationRequired:
    "El complemento anterior sigue vigente. Confirma si quieres sustituirlo.",
  /** Etiqueta en listas: el pago no avanza hasta que una persona confirme. */
  awaitingConfirmation: "Espera confirmación",
  confirmDialog: {
    title: "El complemento sigue vigente",
    body: "El SAT reporta vigente el complemento anterior. Si continúas, se timbra uno nuevo que lo sustituye y se pide cancelar el anterior. Quizá tu cliente tenga que aceptar la cancelación en el SAT.",
    confirm: "Sustituir y cancelar",
    back: "Volver",
  },
  original: "Complemento anterior",
  lastChecked: (when: string) => `Última consulta al SAT: ${when}`,
  resendFrom: (when: string) => `Podrás volver a pedirla desde el ${when}`,
  resend: "Volver a pedir la cancelación",
  resending: "Pidiendo…",
  checkSat: "Consultar en el SAT",
  checking: "Consultando…",
  toast: {
    resendDone: "Solicitud de cancelación atendida",
    resendError: "No se pudo volver a pedir la cancelación",
    checkDone: "Consulta al SAT terminada",
    checkError: "No se pudo consultar en el SAT",
  },
} as const;

/** Solicitud enviada que el sistema nunca podrá confirmar con el SAT. */
export function repCorrectionCannotCheckSat(correction: RepCorrection): boolean {
  return correction.state === "unconfirmed" && !correction.canCheckSat;
}

/** El pago está detenido hasta que una persona acepte sustituir el complemento. */
export function repCorrectionAwaitsConfirmation(
  correction: RepCorrection | null | undefined,
): boolean {
  return correction?.confirmationRequired === true;
}

export function repCorrectionText(correction: RepCorrection): string {
  if (repCorrectionCannotCheckSat(correction)) {
    return repCorrectionCopy.sentWithoutSatCheck;
  }
  if (repCorrectionAwaitsConfirmation(correction)) return repCorrectionCopy.confirmationRequired;
  if (correction.substituteUuid == null) {
    if (correction.state === "in_process") {
      return repCorrectionCopy.inProcessWithoutSubstitute;
    }
    if (correction.state === "cancelled") {
      return repCorrectionCopy.cancelledWithoutSubstitute;
    }
  }
  return STATE_TEXT[correction.state];
}

/** Para listas: el texto solo mientras la corrección siga abierta. */
export function repCorrectionPendingText(
  correction: RepCorrection | null | undefined,
): string | null {
  if (!correction || correction.state === "cancelled") return null;
  return repCorrectionText(correction);
}

/** El complemento anterior sigue vigente y alguien tiene que actuar. */
export function repCorrectionNeedsAttention(correction: RepCorrection): boolean {
  return (
    repCorrectionAwaitsConfirmation(correction) ||
    correction.state === "rejected" ||
    correction.state === "expired" ||
    correction.state === "review"
  );
}
