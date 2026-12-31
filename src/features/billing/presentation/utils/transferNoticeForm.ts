/**
 * Hoja «Avisar transferencia»: qué cargos se pueden marcar, qué falta y qué
 * significa cada rechazo de la API. Funciones puras.
 */
import { isApiError } from "@shared/api/interceptors/error-handler";
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
  TransferReceiptAction,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";

const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const RECEIPT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
export const RECEIPT_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

/** Cargos que nadie ha avisado y que Boeltech no revisa. */
export function unreportedInvoices<
  T extends Pick<BillingArrearsInvoice, "transferNotice" | "paymentUnderReview">,
>(invoices: readonly T[]): T[] {
  return invoices.filter(
    (invoice) =>
      !invoice.transferNotice && invoice.paymentUnderReview !== true,
  );
}

/** Al corregir se suman los cargos del propio aviso. Mismo orden que la tabla. */
export function eligibleInvoices(
  invoices: readonly BillingArrearsInvoice[],
  noticeId: string | null,
): BillingArrearsInvoice[] {
  const unreported = new Set(unreportedInvoices(invoices));
  return invoices.filter(
    (invoice) =>
      unreported.has(invoice) ||
      (noticeId !== null && invoice.transferNotice?.id === noticeId),
  );
}

export function cleanTrackingKey(raw: string): string {
  return raw.replace(/\s/g, "").toUpperCase();
}

export function isReceiptAccepted(
  file: Pick<File, "name" | "size" | "type">,
): boolean {
  if (file.size === 0 || file.size > RECEIPT_MAX_BYTES) return false;
  /** Algunos equipos no dicen el tipo; ahí decide la extensión. */
  return file.type
    ? RECEIPT_TYPES.has(file.type)
    : /\.(pdf|jpe?g|png)$/i.test(file.name);
}

/** «184 KB», «2.4 MB». */
export function formatReceiptSize(bytes: number): string {
  const kb = bytes / 1024;
  return kb < 1024
    ? `${Math.max(1, Math.round(kb))} KB`
    : `${(kb / 1024).toFixed(1)} MB`;
}

/** El archivo que ya tenía el aviso, uno nuevo o ninguno. */
export type TransferReceiptValue =
  | { kind: "none" }
  | { kind: "sent"; name: string; size: number | null }
  | { kind: "new"; file: File };

export interface TransferNoticeFormValues {
  invoiceIds: string[];
  /** AAAA-MM-DD */
  paidOn: string;
  trackingKey: string;
  receipt: TransferReceiptValue;
}

export type TransferNoticeField =
  | "charges"
  | "paidOn"
  /** Falta la clave o el comprobante: se liga a los dos campos. */
  | "evidence"
  | "trackingKey"
  | "receipt";

export type TransferNoticeErrors = Partial<Record<TransferNoticeField, string>>;

/** Orden en pantalla: el foco va al primero con error. */
export const TRANSFER_NOTICE_FIELDS: readonly TransferNoticeField[] = [
  "charges",
  "paidOn",
  "evidence",
  "trackingKey",
  "receipt",
];

export function initialTransferNoticeValues(
  eligible: readonly BillingArrearsInvoice[],
  notice: BillingTransferNotice | null,
): TransferNoticeFormValues {
  if (!notice) {
    return {
      invoiceIds: eligible.map((invoice) => invoice.id),
      paidOn: "",
      trackingKey: "",
      receipt: { kind: "none" },
    };
  }
  return {
    invoiceIds: eligible
      .filter((invoice) => invoice.transferNotice?.id === notice.id)
      .map((invoice) => invoice.id),
    paidOn: notice.paidOn,
    trackingKey: notice.trackingKey ?? "",
    receipt: notice.fileName
      ? { kind: "sent", name: notice.fileName, size: notice.fileSize }
      : { kind: "none" },
  };
}

export function validateTransferNotice(
  values: TransferNoticeFormValues,
  /** Día de hoy en la Ciudad de México, AAAA-MM-DD. */
  today: string,
): TransferNoticeErrors {
  const copy = billingCopy.transferNotice.errors;
  const errors: TransferNoticeErrors = {};
  if (values.invoiceIds.length === 0) errors.charges = copy.chargesRequired;
  if (!values.paidOn) errors.paidOn = copy.paidOnRequired;
  else if (values.paidOn > today) errors.paidOn = copy.paidOnFuture;
  const key = cleanTrackingKey(values.trackingKey);
  if (key) {
    if (!/^[A-Z0-9]{18,30}$/.test(key)) {
      errors.trackingKey = copy.trackingKeyInvalid;
    }
  } else if (values.receipt.kind === "none") {
    errors.evidence = copy.evidenceRequired;
  }
  return errors;
}

export function receiptActionFor(
  receipt: TransferReceiptValue,
): TransferReceiptAction {
  if (receipt.kind === "new") return "replace";
  return receipt.kind === "sent" ? "keep" : "remove";
}

export type TransferNoticeFailure =
  | { kind: "field"; field: TransferNoticeField; message: string }
  /** Va en los cargos señalados; hay que volver a leer la página. */
  | { kind: "charges"; invoiceIds: string[]; message: string }
  /** No se puede reenviar lo que está en la hoja; hay que volver a leer. */
  | { kind: "blocked"; message: string }
  | { kind: "retry" };

export function resolveTransferNoticeFailure(
  error: unknown,
  noticesEnabled: boolean,
): TransferNoticeFailure {
  if (!isApiError(error)) return { kind: "retry" };
  const copy = billingCopy.transferNotice.errors;
  const field = (
    name: TransferNoticeField,
    message: string,
  ): TransferNoticeFailure => ({ kind: "field", field: name, message });
  const charges = (message: string): TransferNoticeFailure => {
    const ids = error.details?.invoice_ids;
    return {
      kind: "charges",
      invoiceIds: Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === "string")
        : [],
      message,
    };
  };
  const blocked = (message: string): TransferNoticeFailure => ({
    kind: "blocked",
    message,
  });

  switch (error.code) {
    case "SAAS_TRANSFER_EVIDENCE_REQUIRED":
      return field("evidence", copy.evidenceRequired);
    case "SAAS_TRANSFER_KEY_INVALID":
      return field("trackingKey", copy.trackingKeyInvalid);
    case "SAAS_TRANSFER_DATE_IN_FUTURE":
      return field("paidOn", copy.paidOnFuture);
    case "SAAS_TRANSFER_RECEIPT_INVALID":
      return field("receipt", copy.receiptInvalid);
    case "SAAS_TRANSFER_RECEIPT_UPLOAD_FAILED":
      return field("receipt", copy.receiptUploadFailed);
    case "SAAS_TRANSFER_CHARGE_NOT_OPEN":
      return charges(copy.chargeNotOpen);
    case "SAAS_TRANSFER_ALREADY_REPORTED":
      return charges(copy.alreadyReported);
    case "SAAS_CHARGE_PAUSED":
      return charges(copy.chargePaused);
    case "SAAS_CHARGE_IN_FLIGHT":
      return charges(copy.chargeInFlight);
    case "SAAS_TRANSFER_NOTICE_CHANGED":
      return blocked(copy.changed);
    case "SAAS_TRANSFER_NOTICE_WITHDRAWN":
      return blocked(noticesEnabled ? copy.withdrawn : copy.withdrawnDisabled);
    case "SAAS_TRANSFER_NOTICE_NOT_FOUND":
      return blocked(copy.notFound);
    case "SAAS_TRANSFER_NOTICE_KEY_REUSED":
      return blocked(copy.keyReused);
    case "SAAS_TRANSFER_NOTICE_DISABLED":
      return blocked(copy.disabled);
    /** La API distingue si se registró o se cerró sin pago. */
    case "SAAS_TRANSFER_NOTICE_RESOLVED":
      return blocked(error.message);
    default:
      return { kind: "retry" };
  }
}
