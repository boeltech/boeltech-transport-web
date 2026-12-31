/**
 * CFDI de cobros SaaS — dominio cliente (F4 · SDD §7.1).
 */
import type { ExternalPaymentMethod } from "./externalClose";
import type { ChargeExternalComplement } from "./externalComplements";
import type { SaasCfdiHoldReason, SaasCfdiReviewKind, SaasCfdiStatusView } from "@shared/saas-cfdi";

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

/** Resultado de guardar la ficha; los contadores van en 0 con un API anterior. */
export interface PlatformFiscalReceiverSaveResult {
  fiscalReceiver: PlatformFiscalReceiver;
  /** Sustitutas detenidas por el cambio de RFC. */
  substitutesHeld: number;
  /** Sustitutas que vuelven a timbrarse. */
  substitutesResumed: number;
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

/**
 * `rep_pending` y `credit_note_retry`: el complemento o la nota aún no sale.
 * `charge_pending`: la factura espera el resultado de un cobro de Stripe.
 * `original_check`: la sustituta lleva más de 24 horas esperando al SAT o al PAC.
 * `cancel_waiting`: la cancelación tarda más de lo normal en tener respuesta final del SAT.
 */
export type PlatformAccountCfdiAttentionReason =
  | "waiting_receiver"
  | "in_review"
  | "rep_pending"
  | "credit_note_retry"
  | "charge_pending"
  | "original_check"
  | "cancel_waiting";

export interface PlatformAccountCfdiAttentionItem {
  cfdiId: string;
  /** I, P o E; `null` con un API anterior (solo mandaba facturas). */
  kind: string | null;
  chargeFolio: string | null;
  tenantId: string;
  saasInvoiceId: string;
  reason: PlatformAccountCfdiAttentionReason;
  /** Ausente con un API anterior. */
  holdReason?: SaasCfdiHoldReason | null;
  lastErrorKind: string | null;
  lastErrorCode: string | null;
}

/** Summary de ficha: contadores partidos (no mezclar in_review como «faltan datos»). */
export interface PlatformAccountCfdiSummary {
  stampedYear: number;
  waitingReceiver: number;
  inReview: number;
  /** Pagos en cola o en reintento; 0 con un API anterior. */
  repPending: number;
  /** Notas en reintento; 0 con un API anterior. */
  creditNoteRetry: number;
  /** Facturas que esperan el resultado de un cobro; 0 con un API anterior. */
  chargePending: number;
  /** Sustitutas que esperan al SAT o al PAC; 0 con un API anterior. */
  originalCheck: number;
  /** Cancelaciones en proceso con aviso; 0 con un API anterior. */
  cancelWaiting: number;
  items: PlatformAccountCfdiAttentionItem[];
}

export type PlatformOriginalCheckMinutes = 15 | 60;

export function parseOriginalCheckMinutes(raw: unknown): PlatformOriginalCheckMinutes | null {
  return raw === 15 || raw === 60 ? raw : null;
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

export type PlatformSaasCfdiCancellationResult =
  | "pending"
  | "rejected"
  | "timeout"
  | "failed"
  | "cancelled";

export interface PlatformSaasCfdiCancellation {
  reasonSat: string | null;
  /** El cliente no aceptó una solicitud anterior: su silencio no cancela. `false` con un API anterior. */
  requiresExplicitAcceptance: boolean;
  requests: Array<{
    requestedAt: string | null;
    result: PlatformSaasCfdiCancellationResult | null;
    resolvedAt: string | null;
  }>;
  substitute: {
    id: string;
    series: string | null;
    folio: number | null;
    statusView: SaasCfdiStatusView;
    chargeFolio: string | null;
  } | null;
}

export interface PlatformSaasCfdiRelease {
  status: "active" | "expired";
  releasedAt: string;
  releasedByName: string | null;
}

export interface PlatformSaasCfdiReleasePreview {
  legalName: string | null;
  rfc: string | null;
  totalCents: number | null;
  paymentMethod: "PUE" | "PPD" | null;
  /** Saldría en un año distinto al de la original o al del pago; `null` si no. */
  yearCrossing: { source: "original" | "payment"; year: number; issueYear: number } | null;
  /**
   * El cobro ya se devolvió completo (`registeredOn`: día de México). `queued`: las notas de
   * crédito en cola cubren todo. Ausente con un API anterior.
   */
  fullRefund?: { registeredOn: string; creditNotes: "queued" | "missing" } | null;
}

export interface PlatformSaasCfdiDetail {
  id: string;
  kind: string;
  status: string;
  statusView: SaasCfdiStatusView;
  /** Sin timbrar y en espera; `null` o ausente si no, o con un API anterior. */
  holdReason?: SaasCfdiHoldReason | null;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  paymentMethodSat: string | null;
  paymentFormSat: string | null;
  relatedCfdiId: string | null;
  relationType: string | null;
  /** Plazo del complemento sin timbrar (`YYYY-MM-DD`, día de México). Ausente con un API anterior. */
  repDeadline?: string | null;
  stampedAt: string | null;
  /** Salió a crédito y el cobro completo es anterior; `false` con un API anterior. */
  paidBeforeInvoice: boolean;
  hasXml: boolean;
  hasPdf: boolean;
  receiverSnapshot: Record<string, unknown> | null;
  lastError: { kind: string; code: string | null; message: string | null } | null;
  /** Cada cuánto se consulta en el SAT la original; `null` si no la espera, ausente con un API anterior. */
  originalCheckMinutes?: PlatformOriginalCheckMinutes | null;
  /** `null` si no está en revisión o si el API aún no lo manda. */
  reviewKind: SaasCfdiReviewKind | null;
  /** `null` con un API anterior. */
  totalCents: number | null;
  /** Cobro al que pertenece; `null` con un API anterior. */
  charge: { folio: string | null; status: string } | null;
  /** `null` si nunca se pidió cancelar, o con un API anterior. */
  cancellation: PlatformSaasCfdiCancellation | null;
  /** La decide el API; `false` con un API anterior. */
  canCloseExternal: boolean;
  /** Detenida por un motivo que se puede liberar, aunque hoy algo lo impida; `false` con un API anterior. */
  canRelease: boolean;
  /** Código de lo que hoy impide liberarla; `null` si nada. */
  releaseBlockedCode: string | null;
  /** `active`: liberada hoy y en cola. `expired`: detenida otra vez. */
  release: PlatformSaasCfdiRelease | null;
  /** Con qué datos saldría si se libera. */
  releasePreview: PlatformSaasCfdiReleasePreview | null;
  /** La factura que sustituye. */
  original: { series: string | null; folio: number | null; cancelled: boolean } | null;
  /** Factura hecha a mano con la que se cerró esta sin timbrar. */
  externalInvoice: PlatformSaasCfdiExternalInvoice | null;
  /** Complemento a mano del pago de esa factura; `null` si no hay o con un API anterior. */
  externalComplement: ChargeExternalComplement | null;
  /** Complementos de la consola para ese pago que ya están cancelados. */
  cancelledComplementUuids: string[];
  attempts: PlatformSaasCfdiAttempt[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSaasCfdiExternalInvoice {
  uuid: string;
  reason: string;
  closedAt: string;
  /** Desde aquí, `null` en un cierre anterior o con un API anterior. */
  paymentMethod: ExternalPaymentMethod | null;
  responsibleName: string | null;
  ppdAfterPaymentCase: string | null;
  replacedPueUuid: string | null;
  /** También `null` si ese usuario ya no existe. */
  closedByName: string | null;
}

export type SaasCfdiCancelReason = "01" | "02" | "03" | "04" | "unknown";
export type SaasCfdiSearchResult = "none" | "other_active" | "other_cancelled";

export interface PlatformSaasCfdiReleaseInput {
  cancelReason: SaasCfdiCancelReason;
  cancelAckRef: string;
  searchResult: SaasCfdiSearchResult;
  searchRef: string;
  /** Día de México en que se hizo la búsqueda (`YYYY-MM-DD`). */
  searchDate: string;
  /** Solo con motivo 03, y entonces obligatorio. */
  serviceProof?: string;
  confirmations: {
    noOtherInProgress: true;
    serviceGiven: true;
    dataCorrect: true;
    /** Solo con motivo 03, y entonces obligatorio. */
    accountantNotified?: true;
  };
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
  externalClose: (cfdiId: string) =>
    [...platformSaasCfdiQueryKeys.all(), "external-close", cfdiId] as const,
  invoiceCfdis: (tenantId: string, invoiceId: string) =>
    [...platformSaasCfdiQueryKeys.all(), "invoice", tenantId, invoiceId] as const,
  emitter: () => ["platform", "billing", "emitter"] as const,
  fiscalReceiver: (accountId: string) =>
    [...platformSaasCfdiQueryKeys.all(), "fiscal-receiver", accountId] as const,
};
