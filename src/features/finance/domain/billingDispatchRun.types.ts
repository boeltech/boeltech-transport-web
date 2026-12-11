/** ADR-0082 — corridas de despacho de facturas. */

export const DISPATCH_RUN_STATUSES = [
  "draft",
  "previewed",
  "send_confirmed",
  "sending",
  "completed",
  "failed",
  "cancelled",
] as const;

export type DispatchRunStatus = (typeof DISPATCH_RUN_STATUSES)[number];

/** ADR-0083 — disparo humano vs job programado. */
export const DISPATCH_RUN_ORIGINS = ["manual", "scheduled"] as const;

export type DispatchRunOrigin = (typeof DISPATCH_RUN_ORIGINS)[number];

/** Ventana civil vs horas desde el evento (contrato GET list/detail/period-preview). */
export const DISPATCH_WINDOW_KINDS = ["calendar_cut", "event_hours"] as const;

export type DispatchWindowKind = (typeof DISPATCH_WINDOW_KINDS)[number];

export const DISPATCH_CADENCE_KINDS = [
  "event",
  "periodic_weekly",
  "periodic_decadal",
  "periodic_monthly",
] as const;

export type DispatchCadenceKind = (typeof DISPATCH_CADENCE_KINDS)[number];

export interface DispatchPeriodWindowFields {
  windowKind: DispatchWindowKind | null;
  cadenceKind: DispatchCadenceKind | null;
  inclusiveStart: string | null;
  inclusiveEnd: string | null;
  cutDate: string | null;
  windowHours: number | null;
}

export interface BillingDispatchPeriodPreview extends DispatchPeriodWindowFields {
  billingSchemeId: string;
  timezone: string;
  periodStart: string;
  periodEnd: string;
  /** A6: próximo corte ≥ hoy (YYYY-MM-DD); null en payload viejo. */
  nextCutAt?: string | null;
}

export const DISPATCH_ITEM_KINDS = ["pending_stamp", "ready_to_send"] as const;

export type DispatchItemKind = (typeof DISPATCH_ITEM_KINDS)[number];

/** Addendum 0082 — tipado factura vs comprobante de pago (REP). */
export const DISPATCH_DOCUMENT_KINDS = ["invoice", "rep"] as const;

export type DispatchDocumentKind = (typeof DISPATCH_DOCUMENT_KINDS)[number];

export type DispatchRecipientKind = "billing_email" | "contact";

/** Destinatario elegible / snapshot (addendum destinatarios). */
export interface DispatchRecipient {
  key: string;
  kind: DispatchRecipientKind;
  contactId?: string;
  label: string;
  email: string;
}

export interface RecipientsByClient {
  clientId: string;
  clientName: string;
  recipients: DispatchRecipient[];
}

export interface BillingDispatchClientReceipt {
  clientId: string;
  recipients: DispatchRecipient[];
  emailMessageId: string | null;
  status: "sent" | "failed";
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecipientOverrideEntry {
  clientId: string;
  recipientKeys: string[];
}

export interface BillingDispatchRunSummary {
  pendingStampCount: number;
  /** Facturas listed ready_to_send (D8 — no mezcla REP). */
  readyToSendCount: number;
  alreadySentSkipped: number;
  /** REPs listed ready_to_send. */
  readyToSendRepCount: number;
  alreadySentSkippedRep: number;
}

export interface BillingDispatchRunItem {
  id: string;
  itemKind: DispatchItemKind;
  /** invoice | rep; pending_stamp siempre invoice. */
  documentKind: DispatchDocumentKind;
  tripId: string | null;
  invoiceId: string | null;
  /** Presente cuando documentKind=rep. */
  paymentId: string | null;
  billingScope: string | null;
  clientId: string;
  clientName?: string | null;
  /** RFC (`tax_id`) del cliente, si la API lo enriqueció. */
  clientRfc?: string | null;
  /**
   * P9 — RFC receptor del CFDI (factura: el suyo; REP: el de su factura ligada).
   * null en pending_stamp; ausente (`undefined`) con API previa → sin aviso.
   */
  receiverRfc?: string | null;
  /** P9 — razón social del receptor del CFDI; null si vacía o pending_stamp. */
  receiverName?: string | null;
  /** Extremos de ruta del viaje, si la API los enriqueció. */
  originCity?: string | null;
  destinationCity?: string | null;
  /** Primer envío de la factura; si es anterior a `sentAt`, el ítem nació en Ya enviadas. */
  invoiceDispatchSentAt?: string | null;
  /** Primer envío del REP (`payments.rep_dispatch_sent_at`). */
  paymentRepDispatchSentAt?: string | null;
  status: string;
  folio?: string | null;
  /** A4: serie-folio del REP timbrado («REP-30»); null → `folio`. */
  repSerieFolio?: string | null;
  emailMessageId: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillingDispatchRun extends DispatchPeriodWindowFields {
  id: string;
  tenantId: string;
  billingSchemeId: string | null;
  periodStart: string;
  periodEnd: string;
  anchorKind: string;
  origin: DispatchRunOrigin;
  status: DispatchRunStatus;
  previewedAt: string | null;
  sendConfirmedAt: string | null;
  sendConfirmedBy: string | null;
  completedAt: string | null;
  failedAt: string | null;
  errorSummary: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  summary?: BillingDispatchRunSummary;
  items?: BillingDispatchRunItem[];
  /** Elegibles live del maestro (clientes con ready_to_send). */
  recipientsByClient?: RecipientsByClient[];
  /** Snapshot post-send; null si aún no hay receipts. */
  clientReceipts?: BillingDispatchClientReceipt[] | null;
}

/** A1-F4 / handoff-tec-a1 §C.4 — conteos de documentos por corrida. */
export interface BillingDispatchRunDocuments {
  invoices: number;
  reps: number;
  clients: number;
}

export interface BillingDispatchRunListItem extends DispatchPeriodWindowFields {
  id: string;
  billingSchemeId: string | null;
  periodStart: string;
  periodEnd: string;
  origin: DispatchRunOrigin;
  status: DispatchRunStatus;
  previewedAt: string | null;
  sendConfirmedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  /** A1-F4 — facturas · comprobantes · clientes (ready_to_send). */
  documents: BillingDispatchRunDocuments;
  /**
   * A1-F4 — true si la corrida está por revisar (draft/previewed) o con errores
   * (failed); alimenta el meta del pipe de Envíos.
   */
  needsAction: boolean;
}

export interface CreateBillingDispatchRunPayload {
  billingSchemeId: string;
  autoPreview?: boolean;
}

export interface CreateBillingDispatchRunResult {
  run: BillingDispatchRun;
  reused: boolean;
}

export interface ConfirmSendDispatchRunPayload {
  forceResend?: boolean;
  invoiceIds?: string[];
  /** Addendum 0082 force_resend tipado — REPs por payment_id. */
  paymentIds?: string[];
  /** Solo clientes con subset ≠ all elegibles (compat A1). */
  recipientOverrides?: RecipientOverrideEntry[];
}
