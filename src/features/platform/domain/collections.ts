/**
 * Cobranza (pedido 2026-11-25-consola-hoy-y-cobranza · F2). Contrato: handoff-tec §C.2–C.5
 * (GET /platform/billing/ar/close-summary · /aging · /counts y aditivos de /billing/ar).
 * Decisiones CEO 2026-11-30: 1A sin acciones de correo al cliente · 2A sin reintentos automáticos.
 */
import type { PlatformSaasArRow } from "./entities";

export type PlatformArView = "to_collect" | "overdue" | "exceptions" | "paid" | "all";

export const PLATFORM_AR_VIEWS: readonly PlatformArView[] = [
  "to_collect",
  "overdue",
  "exceptions",
  "paid",
  "all",
];

/** Vista desde la URL. Acepta los parámetros de la pantalla anterior (`status=open`, `min_days_overdue`). */
export function resolveCollectionsView(params: URLSearchParams): PlatformArView {
  const view = params.get("view");
  if (view && (PLATFORM_AR_VIEWS as readonly string[]).includes(view)) return view as PlatformArView;
  if (Number(params.get("min_days_overdue")) >= 1) return "overdue";
  const status = params.get("status");
  if (status === "paid") return "paid";
  if (status === "open" || !status) return "to_collect";
  return "all";
}

export type PlatformArNextAction =
  | "register_payment"
  | "open_subscription_billing"
  | "charge_now"
  | "issue";

export type PlatformFailureLabelKey =
  | "expired_card"
  | "card_declined"
  | "insufficient_funds"
  | "incorrect_cvc"
  | "incorrect_number"
  | "processing_error"
  | "authentication_required"
  | "card_velocity_exceeded"
  | "lost_card"
  | "stolen_card"
  | "other";

export interface PlatformArLastAttempt {
  outcome: "charged" | "failed" | "requires_action" | "processing";
  failureCode: string | null;
  failureLabelKey: PlatformFailureLabelKey | null;
  at: string;
}

export interface PlatformArCollection {
  mode: "auto_stripe" | "manual";
  hasPaymentMethod: boolean;
  /** F-13 (F3): método del último pago manual de la suscripción («Manual · SPEI»). */
  manualMethod: PlatformAccountPaymentMethod | null;
  lastAttempt: PlatformArLastAttempt | null;
}

/** Fila de Cobranza (C4): cobro + cuenta, producto, concepto, folio y «Cómo se cobra». */
export interface PlatformCollectionRow extends PlatformSaasArRow {
  folio: string | null;
  account: { id: string; name: string } | null;
  productCode: string;
  concept: { periodKey: string; planCode: string; motrices: number | null; addons: string[] };
  collection: PlatformArCollection;
  nextAction: PlatformArNextAction | null;
}

export interface PlatformArCloseSummary {
  periodKey: string;
  issuance: {
    ran: boolean;
    issued: number;
    issuedAt: string | null;
    exceptions: Array<{
      account: { id: string; name: string };
      tenantId: string;
      productCode: string;
      reason: string;
      /** F-14 (F3): `trialing` · `paused` · `canceled` … para decir el caso exacto. */
      subscriptionStatus: string | null;
    }>;
  };
  autoCharge: {
    charged: number;
    chargedCents: number;
    failed: number;
    requiresAction: number;
    processing: number;
  };
  manual: { open: number; openCents: number; accounts: Array<{ id: string; name: string }> };
  carryOverOverdue: { invoices: number; cents: number; accounts: number };
}

export type PlatformAgingBucketId = "current" | "d1_30" | "d31_60" | "d60_plus";

export interface PlatformArAging {
  totalOpenCents: number;
  buckets: Array<{ id: PlatformAgingBucketId; cents: number; invoices: number; accounts: number }>;
}

export interface PlatformArCounts {
  toCollect: number;
  overdue: number;
  exceptions: number;
  exceptionsDetail: { autoCharge: number; issuance: number; issuancePeriodKey: string | null };
  paid: number;
  all: number;
}

export interface PlatformCollectionsListParams {
  view: PlatformArView;
  page?: number;
  pageSize?: number;
  periodKey?: string;
  tenantId?: string;
  /** F3: cobros de una cuenta (hoja Registrar pago). */
  accountId?: string;
  product?: string | null;
}

// ── Registrar pago (F3 · handoff-tec §C.6, RP1–RP3) ─────────────────────────

/** Métodos del pago fuera de Stripe. «Transferencia o depósito» = `manual`. */
export type PlatformAccountPaymentMethod = "spei" | "manual" | "card_external" | "other";

export const PLATFORM_ACCOUNT_PAYMENT_METHODS: readonly PlatformAccountPaymentMethod[] = [
  "spei",
  "manual",
  "card_external",
  "other",
];

/** Clave de rastreo SPEI: 18–30 alfanuméricos (mismo patrón que la API). */
export const SPEI_TRACKING_KEY_PATTERN = /^[A-Za-z0-9]{18,30}$/;

export function normalizeSpeiKey(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

/** RP3: el pago solo levanta una suspensión por la política de mora. */
export function canReactivateOnPayment(s: { accessStatus: string; suspendReasonCode?: string | null }): boolean {
  return s.accessStatus === "suspended" && s.suspendReasonCode === "past_due_policy";
}

export interface RecordAccountPaymentPayload {
  invoiceIds: string[];
  amountCents: number;
  paidAt: string;
  method: PlatformAccountPaymentMethod;
  reference: string | null;
  notes: string | null;
  reactivateAccess: boolean;
  idempotencyKey: string;
}

export interface RecordAccountPaymentResult {
  paymentGroupId: string;
  invoiceIds: string[];
  reactivatedTenantIds: string[];
  replayed: boolean;
}

export const platformCollectionsQueryKeys = {
  all: () => ["platform", "ar", "collections"] as const,
  list: (params: PlatformCollectionsListParams) =>
    [...platformCollectionsQueryKeys.all(), "list", params] as const,
  closeSummary: (periodKey: string | null, product: string | null) =>
    [...platformCollectionsQueryKeys.all(), "close-summary", periodKey, product] as const,
  aging: (product: string | null, tenantId: string | null) =>
    [...platformCollectionsQueryKeys.all(), "aging", product, tenantId] as const,
  counts: (filters: { periodKey?: string; tenantId?: string; product: string | null }) =>
    [...platformCollectionsQueryKeys.all(), "counts", filters] as const,
};
