/**
 * M2-0 — textos de la salida del timbrado colgado (copy en `invoicingCopy`).
 * Nunca se muestra el estado interno `stamping` ni códigos técnicos.
 */

import {
  secondsToRetryMinutes,
  type ConsultPacFeedback,
  type StampUnconfirmedInfo,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.whatNext.consultPacResult;

export interface ConsultPacFeedbackMessage {
  readonly title: string;
  readonly description: string | undefined;
  readonly variant: "success" | "info" | "warning";
}

function unresponsiveMessage(
  retryAfterMinutes: number | null,
  showSupportHint: boolean,
): ConsultPacFeedbackMessage {
  return {
    title: copy.unresponsive,
    description:
      retryAfterMinutes !== null
        ? copy.retryAfter(retryAfterMinutes)
        : showSupportHint
          ? copy.supportHint
          : undefined,
    variant: "warning",
  };
}

/** `null` = API anterior a M2-0 sin timbre recuperado: el llamador conserva su aviso previo. */
export function describeConsultPacFeedback(
  feedback: ConsultPacFeedback,
): ConsultPacFeedbackMessage | null {
  switch (feedback.kind) {
    case "stamped":
      return {
        title: copy.stamped,
        description: undefined,
        variant: "success",
      };
    case "released_to_draft":
      return {
        title: copy.releasedToDraft,
        description: undefined,
        variant: "info",
      };
    case "unresponsive":
      return unresponsiveMessage(
        feedback.retryAfterMinutes,
        feedback.showSupportHint,
      );
    default:
      return null;
  }
}

/** 409 `INVOICE_STAMP_UNCONFIRMED`: mismo trato que `unresponsive`; la factura sigue sin confirmar. */
export function describeStampUnconfirmed(
  info: StampUnconfirmedInfo,
): ConsultPacFeedbackMessage {
  const retryAfterMinutes = secondsToRetryMinutes(info.retryAfterSeconds);
  return unresponsiveMessage(retryAfterMinutes, retryAfterMinutes === null);
}
