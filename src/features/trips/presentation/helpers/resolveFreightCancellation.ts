import type {
  TripFreightCancellationState,
  TripInvoicing,
} from "@features/trips/domain";

import { tripDetailCopy } from "../copy";
import { billingCopy } from "../copy/tripDetail/billingCopy";

const shell = tripDetailCopy.shell.alert;

export type FreightCancellation = {
  readonly state: "not_requested" | TripFreightCancellationState;
  /** Ya se pidió y solo falta respuesta: nadie debe cancelar ni sustituir otra vez. */
  readonly waiting: boolean;
  readonly title: string;
  readonly text: string;
  readonly tone: "critical" | "warning";
};

type FreightInvoicing = Pick<
  TripInvoicing,
  | "hasActivePrimaryInvoice"
  | "primaryTransportInvoiceId"
  | "primaryTransportCancellation"
  | "primaryTransportInvoiceFolio"
  | "invoiceId"
  | "invoiceFolio"
  | "invoiceStatus"
>;

/**
 * En qué va la cancelación de la factura de flete vigente; `null` si no hay.
 * Con una API anterior solo se sabe si está en cancelación: se lee como «pedida».
 */
export function resolveFreightCancellation(
  invoicing: FreightInvoicing,
  canCancel: boolean,
): FreightCancellation | null {
  if (!invoicing.hasActivePrimaryInvoice) return null;

  const isPrincipal =
    invoicing.primaryTransportInvoiceId == null ||
    invoicing.primaryTransportInvoiceId === invoicing.invoiceId;
  const state =
    invoicing.primaryTransportCancellation ??
    (isPrincipal && invoicing.invoiceStatus === "cancellation_pending"
      ? "in_process"
      : null);

  if (!state) {
    return {
      state: "not_requested",
      waiting: false,
      title: shell.falseTripCancelCfdiTitle,
      text: canCancel
        ? shell.falseTripCancelCfdiBody
        : billingCopy.askManagerCancel,
      tone: "critical",
    };
  }

  const folio =
    invoicing.primaryTransportInvoiceFolio ??
    (isPrincipal ? invoicing.invoiceFolio : null);
  const article = state === "rejected" ? "La" : "la";
  const { title, status, action } = billingCopy.freightCancellation[state];
  const text = status(`${article} factura ${folio ?? "de flete"}`);
  return {
    state,
    waiting: state !== "rejected",
    title,
    text: canCancel ? `${text} ${action}` : text,
    tone: state === "rejected" ? "critical" : "warning",
  };
}
