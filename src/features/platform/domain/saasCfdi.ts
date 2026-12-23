/**
 * CFDI de cobros SaaS — dominio cliente (F4 · SDD §7.1).
 */
import type { SaasCfdiReviewKind, SaasCfdiStatusView } from "@shared/saas-cfdi";

export interface PlatformFiscalReceiver {
  legalName: string | null;
  rfc: string | null;
  postalCode: string | null;
  taxRegime: string | null;
  cfdiUse: string;
  billingEmail: string | null;
  complete: boolean;
  missing: string[];
  errors: Array<{ code: string; field: string; message: string }>;
  updatedAt: string | null;
  updatedBy: { kind: "platform" | "tenant" | null; id: string | null };
}

export interface PlatformFiscalReceiverInput {
  legalName: string;
  rfc: string;
  postalCode: string;
  taxRegime: string;
  cfdiUse?: string | null;
  /** Ausente = no se toca el contacto de facturación de la cuenta. */
  billingEmail?: string | null;
}

export type PlatformAccountCfdiAttentionReason = "waiting_receiver" | "in_review";

export interface PlatformAccountCfdiAttentionItem {
  cfdiId: string;
  chargeFolio: string | null;
  tenantId: string;
  saasInvoiceId: string;
  reason: PlatformAccountCfdiAttentionReason;
  lastErrorKind: string | null;
  lastErrorCode: string | null;
}

/** Summary de ficha: contadores partidos (no mezclar in_review como «faltan datos»). */
export interface PlatformAccountCfdiSummary {
  stampedYear: number;
  waitingReceiver: number;
  inReview: number;
  items: PlatformAccountCfdiAttentionItem[];
}

export interface PlatformSaasCfdiAttempt {
  id: string;
  attemptedAt: string;
  outcome: string;
  errorKind: string | null;
  satCode: string | null;
  pacCode: string | null;
  message: string | null;
}

export interface PlatformSaasCfdiDetail {
  id: string;
  kind: string;
  status: string;
  statusView: SaasCfdiStatusView;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  paymentMethodSat: string | null;
  paymentFormSat: string | null;
  relatedCfdiId: string | null;
  relationType: string | null;
  stampedAt: string | null;
  hasXml: boolean;
  hasPdf: boolean;
  receiverSnapshot: Record<string, unknown> | null;
  lastError: { kind: string; code: string | null; message: string | null } | null;
  /** `null` si no está en revisión o si el API aún no lo manda. */
  reviewKind: SaasCfdiReviewKind | null;
  attempts: PlatformSaasCfdiAttempt[];
  createdAt: string;
  updatedAt: string;
}

export type PlatformSaasCfdiCancellationOutcome =
  | "already_cancelled"
  | "cancelled"
  | "in_process"
  | "requested"
  | "request_failed";

export interface PlatformSaasCfdiCancelRetryResult {
  id: string;
  status: string;
  cancellationOutcome: PlatformSaasCfdiCancellationOutcome;
  /** Texto del API para el aviso. */
  message: string;
}

export interface PlatformSaasInvoiceCfdis {
  invoiceId: string;
  tenantId: string;
  cfdis: PlatformSaasCfdiDetail[];
}

export interface PlatformEmitterCsd {
  number: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysLeft: number | null;
  uploadedAt: string | null;
}

export interface PlatformEmitterProfile {
  enabled: boolean;
  rfc: string | null;
  legalName: string | null;
  taxRegime: string | null;
  expeditionPostalCode: string | null;
  csd: PlatformEmitterCsd;
  attention: string[];
  updatedAt: string | null;
  pac: { provider: string; lastStampAt: string | null };
  series: Array<{ productCode: string; kind: string; series: string }>;
}

export interface PlatformEmitterUpdateInput {
  rfc: string;
  legalName: string;
  taxRegime: string;
  expeditionPostalCode: string;
}

export const platformSaasCfdiQueryKeys = {
  all: () => ["platform", "saas-cfdi"] as const,
  invoiceCfdis: (tenantId: string, invoiceId: string) =>
    [...platformSaasCfdiQueryKeys.all(), "invoice", tenantId, invoiceId] as const,
  emitter: () => ["platform", "billing", "emitter"] as const,
  fiscalReceiver: (accountId: string) =>
    [...platformSaasCfdiQueryKeys.all(), "fiscal-receiver", accountId] as const,
};
