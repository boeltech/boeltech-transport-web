/**
 * Cobranza (pedido 2026-11-25-consola-hoy-y-cobranza · F2). Contrato: handoff-tec §C.2–C.5
 * (GET /platform/billing/ar/close-summary · /aging · /counts y aditivos de /billing/ar).
 * Decisiones CEO 2026-11-30: 1A sin acciones de correo al cliente · 2A sin reintentos automáticos.
 * F4 saas-cfdi-cobros: vista `cfdi_attention`, aditivo `cfdi`, paso `invoicing`.
 */
import type { SaasCfdiArAddon } from "@shared/saas-cfdi";
import type { PlatformSaasArRow } from "./entities";
import type { ExternalComplementPreview, RegisteredExternalComplement } from "./externalComplements";

export type PlatformArView =
  | "to_collect"
  | "overdue"
  | "exceptions"
  | "cfdi_attention"
  | "paid"
  | "all";

export const PLATFORM_AR_VIEWS: readonly PlatformArView[] = [
  "to_collect",
  "overdue",
  "exceptions",
  "cfdi_attention",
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

export type PlatformCollectionState =
  | "none"
  | "retry"
  | "new_card"
  | "authentication"
  | "confirming";

export type PlatformNoticeAction =
  | "request_new_card"
  | "resend_payment_link"
  | "notify";

export type PlatformReversalKind = "refund" | "dispute";
export type PlatformReversalStatus = "done" | "open" | "won" | "lost";

/** F5/F8: reverso de consola (devolución o contracargo). Solo lectura. */
export interface PlatformCollectionReversal {
  kind: PlatformReversalKind;
  amountCents: number;
  at: string;
  closedAt: string | null;
  status: PlatformReversalStatus;
  duplicate: boolean;
  reason: string | null;
  evidenceDueAt: string | null;
}

export interface PlatformArCollection {
  mode: "auto_stripe" | "manual";
  hasPaymentMethod: boolean;
  /** F-13 (F3): método del último pago manual de la suscripción («Manual · SPEI»). */
  manualMethod: PlatformAccountPaymentMethod | null;
  lastAttempt: PlatformArLastAttempt | null;
  /** F8: aditivos de F5/F6. Ausentes = la fila se ve como hoy. */
  cardRailEnabled?: boolean;
  state?: PlatformCollectionState;
  failureReasonKey?: string | null;
  nextAttemptAt?: string | null;
  attemptsExhausted?: boolean;
  waitingSince?: string | null;
  delayed?: boolean;
  noticeAction?: PlatformNoticeAction | null;
  lastNoticeAt?: string | null;
  manualNoticeNextAllowedAt?: string | null;
}

/** Resultado de POST …/charge-notice. La API validada en F6 no expone la dirección. */
export interface SendSaasChargeNoticeResult {
  sentAt: string;
  billingEmail: string | null;
  billingEmailPresent: boolean;
  adminCount: number;
  nextAllowedAt: string;
}

/** Fila de Cobranza (C4): cobro + cuenta, producto, concepto, folio y «Cómo se cobra». */
export interface PlatformCollectionRow extends PlatformSaasArRow {
  folio: string | null;
  account: { id: string; name: string } | null;
  productCode: string;
  concept: { periodKey: string; planCode: string; motrices: number | null; addons: string[] };
  collection: PlatformArCollection;
  nextAction: PlatformArNextAction | null;
  /** F8: reversos de un cargo pagado. Ausente o vacío = sin nota de devolución. */
  reversals?: PlatformCollectionReversal[];
  /** F4: estado visible de la factura del cobro (FS8). */
  cfdi: SaasCfdiArAddon | null;
}

/** Paso 4 del cierre (F3 API / F4 web). */
export interface PlatformArCloseInvoicing {
  cash: number;
  credit: number;
  attention: number;
  repPending: number;
  repDeadline: string | null;
  /** Los que alguien hace a mano. `id` solo si hay uno. */
  byHand?: { pending: number; deadline: string | null; id: string | null };
}

export interface PlatformArCloseSummary {
  periodKey: string;
  issuance: {
    ran: boolean;
    issued: number;
    /** HS-20: primera y última emisión de los cobros contados en `issued`; null si el API no las manda. */
    firstIssuedAt: string | null;
    lastIssuedAt: string | null;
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
    /** En pausa por un depósito rechazado. `invoice` solo si hay uno. */
    cardPaused?: { count: number; invoice: { id: string; tenantId: string } | null };
  };
  manual: { open: number; openCents: number; accounts: Array<{ id: string; name: string }> };
  carryOverOverdue: { invoices: number; cents: number; accounts: number };
  invoicing: PlatformArCloseInvoicing;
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
  /** F4: facturas por atender (esperando datos · en revisión · …). */
  cfdiAttention: number;
}

export interface PlatformCollectionsListParams {
  view: PlatformArView;
  page?: number;
  pageSize?: number;
  periodKey?: string;
  tenantId?: string;
  /** F3: cobros de una cuenta (hoja Registrar pago). */
  accountId?: string;
  /**
   * Prefijo de folio de cobro (`saas_invoices.folio`). Mayúsculas; máx. 32.
   * No busca Serie·Folio CFDI ni UUID.
   */
  q?: string;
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

/** Formas SAT del selector F12b (artboard RegistrarPago). Sin 99: el pago ya ocurrió (HS-52). */
export const PLATFORM_SAT_PAYMENT_FORMS = [
  { code: "04", label: "04 · Tarjeta de crédito" },
  { code: "28", label: "28 · Tarjeta de débito" },
  { code: "01", label: "01 · Efectivo" },
  { code: "03", label: "03 · Transferencia electrónica" },
] as const;

export type PlatformSatPaymentFormCode = (typeof PLATFORM_SAT_PAYMENT_FORMS)[number]["code"];

export function requiresSatPaymentForm(method: PlatformAccountPaymentMethod): boolean {
  return method === "card_external" || method === "other";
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
  /** F12b: obligatorio si method ∈ card_external | other. */
  satPaymentForm?: PlatformSatPaymentFormCode | null;
  /** Cobros sin factura del sistema que el operador confirmó sin factura a crédito por fuera. */
  noExternalCreditInvoiceIds?: string[];
  /** Quién hará cada complemento a mano, uno por RFC. */
  externalComplements?: Array<{ receiverRfc: string; responsibleName: string }>;
  /** El cobro que faltó de un depósito ya registrado. */
  joinExternalComplement?: { id: string | null; expectedVersion: number | null } | null;
  /** Por qué la misma clave es de otro depósito. */
  otherDepositReason?: string | null;
}

export interface AccountPaymentPreviewParams {
  invoiceIds: string[];
  paidAt: string;
  method: PlatformAccountPaymentMethod;
  satPaymentForm: PlatformSatPaymentFormCode | null;
}

/** Qué comprobantes saldrían al registrar el depósito. No guarda nada. */
export interface AccountPaymentPreview {
  complements: Array<{ receiverRfc: string; invoiceIds: string[]; amountCents: number }>;
  /** Los que alguien hace a mano. Vacío con la API anterior. */
  externalComplements: ExternalComplementPreview[];
  pue: Array<{
    invoiceId: string;
    amountCents: number;
    alreadyStamped: boolean;
    /** Con `external_pue_month`: cuándo vence el complemento de la que la sustituya. */
    deadline: string | null;
    daysLeft: number | null;
  }>;
  needsExternalConfirmation: Array<{
    invoiceId: string;
    folio: string | null;
    amountCents: number;
    /** Se cerró por fuera sin guardar si es de contado o a crédito. */
    closedWithoutMethod: boolean;
  }>;
  warnings: string[];
  blocked: { code: string; message: string } | null;
}

export interface ReleaseCardPausePayload {
  tenantId: string;
  invoiceId: string;
  reason: string;
}

export interface RecordAccountPaymentResult {
  paymentGroupId: string;
  invoiceIds: string[];
  reactivatedTenantIds: string[];
  replayed: boolean;
  /** Los que quedaron por hacer a mano. Vacío con la API anterior. */
  externalComplements: RegisteredExternalComplement[];
}

/**
 * Fuera de `["platform", "ar"]`: al registrar se refresca todo Cobranza, y esta consulta
 * no debe repetirse con cobros que ya se pagaron.
 */
export const accountPaymentPreviewQueryKey = (accountId: string, params: AccountPaymentPreviewParams) => {
  const { invoiceIds, ...rest } = params;
  return ["platform", "account-payment-preview", accountId, invoiceIds, rest] as const;
};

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
