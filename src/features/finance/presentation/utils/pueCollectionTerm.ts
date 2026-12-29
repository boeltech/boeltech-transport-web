import type { FinanceInvoiceListItem } from "@features/finance/domain";
import {
  PAYMENT_FORM_TO_BE_DEFINED,
  pueDeadlineMonth,
} from "@shared/cfdi/pueCollection";

export { pueDeadlineMonth };

const MONEY_TOLERANCE = 0.009;

export type PueInvoice = Pick<
  FinanceInvoiceListItem,
  | "id"
  | "serie"
  | "folio"
  | "issuedAt"
  | "receiverRfc"
  | "receiverName"
  | "paymentMethod"
  | "total"
  | "totalPaid"
  | "balanceDue"
  | "pueCollection"
> & { readonly paymentForm: string };

export interface PueCollectionTerm {
  /** Límite de la primera PUE de la cadena; null si la API no lo manda. */
  readonly deadline: string | null;
  readonly fromOriginal: boolean;
  /** El mes de cobro ya cerró: solo se registra un pago que llegó a tiempo. */
  readonly closed: boolean;
}

export function resolvePueCollectionTerm(
  invoice: Pick<PueInvoice, "pueCollection">,
): PueCollectionTerm {
  const term = invoice.pueCollection;
  if (!term || term.phase === "ok") {
    return { deadline: null, fromOriginal: false, closed: false };
  }
  return {
    deadline: term.deadline ?? null,
    fromOriginal: term.deadlineFromOriginal === true,
    closed: term.phase === "overdue_unpaid",
  };
}

/** Una PUE se cobra completa y una sola vez: con saldo y sin cobros previos. */
export function canCollectPue(
  invoice: Pick<PueInvoice, "balanceDue" | "totalPaid">,
): boolean {
  return (
    invoice.balanceDue > MONEY_TOLERANCE && invoice.totalPaid <= MONEY_TOLERANCE
  );
}

export type PuePaymentFormIssue = "undefined" | "mismatch";

/** Motivo por el que la forma no deja registrar el cobro; null si coincide. */
export function resolvePuePaymentFormIssue(
  invoiceForm: string,
  selectedForm: string,
): PuePaymentFormIssue | null {
  if (invoiceForm === PAYMENT_FORM_TO_BE_DEFINED) return "undefined";
  return selectedForm && selectedForm !== invoiceForm ? "mismatch" : null;
}

/** La PUE como única fila de «Qué cubre». */
export function toCollectionInvoice(invoice: PueInvoice): FinanceInvoiceListItem {
  return {
    id: invoice.id,
    serie: invoice.serie,
    folio: invoice.folio,
    receiverRfc: invoice.receiverRfc,
    receiverName: invoice.receiverName,
    clientId: null,
    issuedAt: invoice.issuedAt,
    dueDate: null,
    paymentMethod: invoice.paymentMethod,
    total: invoice.total,
    balanceDue: invoice.balanceDue,
    totalPaid: invoice.totalPaid,
    tripCodes: [],
    status: "stamped",
    dispatchSentAt: null,
  };
}
