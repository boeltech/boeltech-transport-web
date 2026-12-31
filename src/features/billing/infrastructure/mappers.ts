import {
  mapSaasCfdiTenantAddon,
  type ApiSaasCfdiTenantAddon,
} from "@shared/saas-cfdi";
import type {
  BillingAccess,
  BillingArrears,
  BillingAutoChargeOutcome,
  BillingCardRail,
  BillingCollection,
  BillingCollectionCard,
  BillingCollectionState,
  BillingLastAutoCharge,
  BillingAvailableModule,
  BillingCapacity,
  BillingCapacityDimension,
  BillingCapacityStatus,
  BillingEntitlements,
  BillingPaymentMethod,
  BillingSetupIntent,
  BillingSubscription,
  BillingUsage,
  ProfitabilityLevel,
  SaasInvoicePayResult,
  SaasPayStatus,
  SaasPaymentSyncInvoiceStatus,
  SaasPaymentSyncResult,
  BillingSaasInvoice,
  BillingSaasInvoiceOrigin,
  BillingSaasInvoiceStatus,
  BillingSaasLastPayment,
  BillingSaasPaymentMethod,
  BillingSaasReversal,
  BillingSaasReversalKind,
  BillingSaasReversalStatus,
  BillingBankTransfer,
  BillingTransferNotice,
  BillingTransferNoticeRef,
  BillingTransferNotices,
  BillingTransferNoticeStatus,
} from "../domain/entities";
import type {
  PendingStamp,
  PendingStampConsultResult,
  PendingStampOriginalInvoice,
} from "../domain/pendingStamps";

export interface ApiBillingCapacityDimension {
  granted: number | null;
  usage: number;
  limit_reached: boolean;
  over_quota: boolean;
  over_quota_count: number;
  status: BillingCapacityStatus;
}

export interface ApiBillingCapacity {
  band_code: string;
  pending_band_code: string | null;
  users: ApiBillingCapacityDimension;
  branches: ApiBillingCapacityDimension;
  history_months: {
    granted: number | null;
  };
}

export interface ApiBillingSubscription {
  plan_code: string;
  plan_name: string;
  status: string;
  billing_cycle: string;
  monthly_price_cents: number;
  included_stamps: number;
  stamps_used_this_period: number;
  quota_policy: string;
  current_period_start: string;
  current_period_end: string;
  trial_ends_at: string | null;
  notes: string | null;
  limits: {
    max_users: number | null;
    max_branches: number | null;
    history_months: number | null;
  };
  /** ADR-0095 — opcionales por compat con payloads legacy. */
  capacity_band_code?: string;
  pending_capacity_band_code?: string | null;
  capacity?: ApiBillingCapacity;
  profitability_level: ProfitabilityLevel;
  /** SoT v5 — opcionales por compat con payloads legacy. */
  price_per_motriz_cents?: number | null;
  stamps_per_motriz?: number;
  band_q_min?: number | null;
  band_q_max?: number | null;
  overage_price_cents?: number;
  q_fact?: number | null;
}


export interface ApiBillingUsage {
  tenant_id: string;
  plan_code: string;
  period_key: string;
  current_period_start: string;
  current_period_end: string;
  included_stamps: number;
  stamps_used: number;
  overage_stamps: number;
  overage_price_cents: number;
  overage_total_cents: number;
  quota_policy: string;
  prepaid_remaining?: number;
  prepaid_consumed?: number;
  history: Array<{
    period_key: string;
    stamps_used: number;
    overage_stamps: number;
  }>;
}

export interface ApiBillingAvailableModule {
  code: string;
  name: string;
  kind: string;
  maturity: string;
}

export interface ApiBillingEntitlements {
  direct_entitlements: Array<{
    module_code: string;
    module_name: string;
    kind: string;
    status: string;
    activated_at: string;
    price_locked_cents: number;
    price_tier: "ea" | "ga";
    member_codes: string[];
  }>;
  effective_module_codes: string[];
  profitability_level: ProfitabilityLevel;
  catalog: Array<{
    code: string;
    name: string;
    kind: string;
    is_active_for_tenant: boolean;
    member_codes: string[];
    price_ea_cents: number | null;
    price_ga_cents: number | null;
    maturity: string;
  }>;
  /** Aditivo F1 — opcional para no romper backends sin el campo. */
  available_modules?: ApiBillingAvailableModule[];
  commercial_summary: {
    plan_monthly_price_cents: number;
    modules_total_cents: number;
    overage_total_cents: number;
    subtotal_cents: number;
    iva_cents: number;
    estimated_total_cents: number;
    currency: "MXN";
    period_key: string;
    billing_cycle: string | null;
  };
}

export interface ApiBillingLastAutoCharge {
  outcome: string;
  skip_reason: string | null;
  failure_code: string | null;
  created_at: string;
}

export interface ApiBillingCollectionCard {
  brand: string | null;
  last4: string | null;
  exp_month: number | null;
  exp_year: number | null;
  expired: boolean;
}

export interface ApiBillingCollection {
  state: string;
  attempted_at?: string | null;
  next_attempt_at?: string | null;
  attempts_exhausted?: boolean;
  card?: ApiBillingCollectionCard | null;
  waiting_since?: string | null;
  delayed?: boolean;
  authentication_failed?: boolean;
  charges_on_card_update?: boolean;
}

export interface ApiBillingCardRail {
  enabled: boolean;
  has_saved_card: boolean;
}

export interface ApiBillingArrearsInvoice {
  id: string;
  period_key: string;
  status: string;
  total_cents: number;
  amount_due_cents: number;
  due_date: string | null;
  days_overdue: number;
  issued_at: string | null;
  last_auto_charge?: ApiBillingLastAutoCharge | null;
  folio?: string | null;
  cfdi?: ApiSaasCfdiTenantAddon | null;
  collection?: ApiBillingCollection | null;
  transfer_notice?: { id: string; status: string } | null;
  payment_under_review?: boolean;
}

export interface ApiBillingArrears {
  currency: "MXN";
  open_count: number;
  total_open_cents: number;
  oldest_due_date: string | null;
  max_days_overdue: number;
  invoices: ApiBillingArrearsInvoice[];
  card_rail?: ApiBillingCardRail | null;
}

export interface ApiBillingAccess {
  subscription_status: string | null;
  is_operational: boolean;
  trial_ends_at: string | null;
  plan_name: string | null;
  effective_module_codes: string[];
  /** Aditivo F1 — opcional para no romper backends sin el campo. */
  unavailable_module_codes?: string[];
}

export const mapBillingAccess = (raw: ApiBillingAccess): BillingAccess => ({
  subscriptionStatus: raw.subscription_status,
  isOperational: raw.is_operational,
  trialEndsAt: raw.trial_ends_at,
  planName: raw.plan_name,
  effectiveModuleCodes: raw.effective_module_codes,
  unavailableModuleCodes: raw.unavailable_module_codes ?? [],
});

export const mapBillingAvailableModule = (
  raw: ApiBillingAvailableModule,
): BillingAvailableModule => ({
  code: raw.code,
  name: raw.name,
  kind: raw.kind,
  maturity: raw.maturity,
});

const DEFAULT_STAMPS_PER_MOTRIZ = 30;

const mapCapacityDimension = (
  raw: ApiBillingCapacityDimension,
): BillingCapacityDimension => ({
  granted: raw.granted,
  usage: raw.usage,
  limitReached: raw.limit_reached,
  overQuota: raw.over_quota,
  overQuotaCount: raw.over_quota_count,
  status: raw.status,
});

/** Legacy: granted desde limits; usage desconocido; sin over_quota inventado. */
const synthesizeLegacyCapacity = (
  planCode: string,
  capacityBandCode: string | undefined,
  pendingBandCode: string | null | undefined,
  limits: {
    max_users: number | null;
    max_branches: number | null;
    history_months: number | null;
  },
): BillingCapacity => {
  const within = (): BillingCapacityDimension => ({
    granted: null,
    usage: null,
    limitReached: false,
    overQuota: false,
    overQuotaCount: 0,
    status: "within_limit",
  });

  return {
    bandCode: capacityBandCode || planCode,
    pendingBandCode: pendingBandCode ?? null,
    users: { ...within(), granted: limits.max_users },
    branches: { ...within(), granted: limits.max_branches },
    historyMonths: { granted: limits.history_months },
  };
};

export const mapBillingCapacity = (
  raw: ApiBillingCapacity,
): BillingCapacity => ({
  bandCode: raw.band_code,
  pendingBandCode: raw.pending_band_code,
  users: mapCapacityDimension(raw.users),
  branches: mapCapacityDimension(raw.branches),
  historyMonths: { granted: raw.history_months.granted },
});

export const mapBillingSubscription = (
  raw: ApiBillingSubscription,
): BillingSubscription => {
  const capacityBandCode = raw.capacity_band_code ?? raw.plan_code;
  const pendingCapacityBandCode = raw.pending_capacity_band_code ?? null;
  const capacity = raw.capacity
    ? mapBillingCapacity(raw.capacity)
    : synthesizeLegacyCapacity(
        raw.plan_code,
        raw.capacity_band_code,
        raw.pending_capacity_band_code,
        raw.limits,
      );

  return {
    planCode: raw.plan_code,
    planName: raw.plan_name,
    status: raw.status,
    billingCycle: raw.billing_cycle,
    monthlyPriceCents: raw.monthly_price_cents,
    includedStamps: raw.included_stamps,
    stampsUsedThisPeriod: raw.stamps_used_this_period,
    quotaPolicy: raw.quota_policy,
    currentPeriodStart: raw.current_period_start,
    currentPeriodEnd: raw.current_period_end,
    trialEndsAt: raw.trial_ends_at,
    notes: raw.notes,
    limits: {
      maxUsers: raw.limits.max_users,
      maxBranches: raw.limits.max_branches,
      historyMonths: raw.limits.history_months,
    },
    capacityBandCode,
    pendingCapacityBandCode,
    capacity,
    profitabilityLevel: raw.profitability_level,
    pricePerMotrizCents: raw.price_per_motriz_cents ?? null,
    stampsPerMotriz:
      raw.stamps_per_motriz != null && raw.stamps_per_motriz > 0
        ? raw.stamps_per_motriz
        : DEFAULT_STAMPS_PER_MOTRIZ,
    bandQMin: raw.band_q_min ?? null,
    bandQMax: raw.band_q_max ?? null,
    overagePriceCents: raw.overage_price_cents ?? 0,
    qFact: raw.q_fact ?? null,
  };
};

export const mapBillingUsage = (raw: ApiBillingUsage): BillingUsage => ({
  tenantId: raw.tenant_id,
  planCode: raw.plan_code,
  periodKey: raw.period_key,
  currentPeriodStart: raw.current_period_start,
  currentPeriodEnd: raw.current_period_end,
  includedStamps: raw.included_stamps,
  stampsUsed: raw.stamps_used,
  overageStamps: raw.overage_stamps,
  overagePriceCents: raw.overage_price_cents,
  overageTotalCents: raw.overage_total_cents,
  quotaPolicy: raw.quota_policy,
  prepaidRemaining: raw.prepaid_remaining ?? 0,
  prepaidConsumed: raw.prepaid_consumed ?? 0,
  history: raw.history.map((item) => ({
    periodKey: item.period_key,
    stampsUsed: item.stamps_used,
    overageStamps: item.overage_stamps,
  })),
});

export const mapBillingEntitlements = (
  raw: ApiBillingEntitlements,
): BillingEntitlements => ({
  directEntitlements: raw.direct_entitlements.map((item) => ({
    moduleCode: item.module_code,
    moduleName: item.module_name,
    kind: item.kind,
    status: item.status,
    activatedAt: item.activated_at,
    priceLockedCents: item.price_locked_cents,
    priceTier: item.price_tier,
    memberCodes: item.member_codes,
  })),
  effectiveModuleCodes: raw.effective_module_codes,
  profitabilityLevel: raw.profitability_level,
  catalog: raw.catalog.map((item) => ({
    code: item.code,
    name: item.name,
    kind: item.kind,
    isActiveForTenant: item.is_active_for_tenant,
    memberCodes: item.member_codes,
    priceEaCents: item.price_ea_cents,
    priceGaCents: item.price_ga_cents,
    maturity: item.maturity,
  })),
  availableModules: (raw.available_modules ?? []).map(mapBillingAvailableModule),
  commercialSummary: {
    planMonthlyPriceCents: raw.commercial_summary.plan_monthly_price_cents,
    modulesTotalCents: raw.commercial_summary.modules_total_cents,
    overageTotalCents: raw.commercial_summary.overage_total_cents,
    subtotalCents: raw.commercial_summary.subtotal_cents,
    ivaCents: raw.commercial_summary.iva_cents,
    estimatedTotalCents: raw.commercial_summary.estimated_total_cents,
    currency: raw.commercial_summary.currency,
    periodKey: raw.commercial_summary.period_key,
    billingCycle: raw.commercial_summary.billing_cycle,
  },
});

function mapBillingAutoChargeOutcome(
  raw: string,
): BillingAutoChargeOutcome | null {
  switch (raw) {
    case "charged":
    case "failed":
    case "requires_action":
    case "processing":
      return raw;
    default:
      return null;
  }
}

export function mapBillingLastAutoCharge(
  raw: ApiBillingLastAutoCharge | null | undefined,
): BillingLastAutoCharge | null {
  if (!raw) return null;
  const outcome = mapBillingAutoChargeOutcome(raw.outcome);
  if (!outcome) return null;
  return {
    outcome,
    skipReason: raw.skip_reason,
    failureCode: raw.failure_code,
    createdAt: raw.created_at,
  };
}

const COLLECTION_STATES = new Set<BillingCollectionState>([
  "none",
  "retry",
  "new_card",
  "authentication",
  "confirming",
]);

function mapBillingCollectionState(
  raw: string | undefined,
): BillingCollectionState | null {
  if (raw && COLLECTION_STATES.has(raw as BillingCollectionState)) {
    return raw as BillingCollectionState;
  }
  return null;
}

function mapBillingCollectionCard(
  raw: ApiBillingCollectionCard | null | undefined,
): BillingCollectionCard | null {
  if (!raw) return null;
  return {
    brand: raw.brand ?? null,
    last4: raw.last4 ?? null,
    expMonth: raw.exp_month ?? null,
    expYear: raw.exp_year ?? null,
    expired: Boolean(raw.expired),
  };
}

export function mapBillingCollection(
  raw: ApiBillingCollection | null | undefined,
): BillingCollection | null {
  if (!raw) return null;
  const state = mapBillingCollectionState(raw.state);
  if (!state) return null;
  return {
    state,
    attemptedAt: raw.attempted_at ?? null,
    nextAttemptAt: raw.next_attempt_at ?? null,
    attemptsExhausted: Boolean(raw.attempts_exhausted),
    card: mapBillingCollectionCard(raw.card),
    waitingSince: raw.waiting_since ?? null,
    delayed: Boolean(raw.delayed),
    authenticationFailed: Boolean(raw.authentication_failed),
    chargesOnCardUpdate: Boolean(raw.charges_on_card_update),
  };
}

export function mapBillingCardRail(
  raw: ApiBillingCardRail | null | undefined,
): BillingCardRail | null {
  if (!raw) return null;
  return {
    enabled: Boolean(raw.enabled),
    hasSavedCard: Boolean(raw.has_saved_card),
  };
}

const TRANSFER_NOTICE_STATUSES = new Set<string>([
  "in_review",
  "not_found",
  "other_amount",
] satisfies BillingTransferNoticeStatus[]);

function isTransferNoticeStatus(
  raw: string,
): raw is BillingTransferNoticeStatus {
  return TRANSFER_NOTICE_STATUSES.has(raw);
}

function mapBillingTransferNoticeRef(
  raw: { id: string; status: string } | null | undefined,
): BillingTransferNoticeRef | null {
  if (!raw || !isTransferNoticeStatus(raw.status)) return null;
  return { id: raw.id, status: raw.status };
}

export interface ApiBillingTransferNotice {
  id: string;
  version: number;
  status: string;
  total_cents: number;
  items: Array<{
    id: string;
    folio: string | null;
    period_key: string;
    amount_cents: number;
    pending: boolean;
  }>;
  paid_on: string;
  tracking_key: string | null;
  file: { name: string; size: number } | null;
  reported_by_name: string;
  reported_at: string;
  response_message: string | null;
  received_amount_cents: number | null;
  card_will_resume: boolean;
}

export interface ApiBillingTransferNotices {
  enabled: boolean;
  notices: ApiBillingTransferNotice[];
}

/** Nulo si el estado no se muestra aquí, como el de un aviso retirado. */
export const mapBillingTransferNotice = (
  raw: ApiBillingTransferNotice,
): BillingTransferNotice | null =>
  isTransferNoticeStatus(raw.status)
    ? {
        id: raw.id,
        version: raw.version,
        status: raw.status,
        totalCents: raw.total_cents,
        items: (raw.items ?? []).map((item) => ({
          id: item.id,
          folio: item.folio,
          periodKey: item.period_key,
          amountCents: item.amount_cents,
          pending: item.pending,
        })),
        paidOn: raw.paid_on,
        trackingKey: raw.tracking_key,
        fileName: raw.file?.name ?? null,
        fileSize: raw.file?.size ?? null,
        reportedByName: raw.reported_by_name,
        reportedAt: raw.reported_at,
        responseMessage: raw.response_message ?? null,
        receivedAmountCents: raw.received_amount_cents ?? null,
        cardWillResume: Boolean(raw.card_will_resume),
      }
    : null;

export const mapBillingTransferNotices = (
  raw: ApiBillingTransferNotices,
): BillingTransferNotices => ({
  enabled: Boolean(raw.enabled),
  notices: (raw.notices ?? []).flatMap(
    (notice) => mapBillingTransferNotice(notice) ?? [],
  ),
});

export const mapBillingArrears = (raw: ApiBillingArrears): BillingArrears => ({
  currency: raw.currency,
  openCount: raw.open_count,
  totalOpenCents: raw.total_open_cents,
  oldestDueDate: raw.oldest_due_date,
  maxDaysOverdue: raw.max_days_overdue,
  cardRail: mapBillingCardRail(raw.card_rail),
  invoices: raw.invoices.map((invoice) => ({
    id: invoice.id,
    periodKey: invoice.period_key,
    status: invoice.status,
    totalCents: invoice.total_cents,
    amountDueCents: invoice.amount_due_cents,
    dueDate: invoice.due_date,
    daysOverdue: invoice.days_overdue,
    issuedAt: invoice.issued_at,
    lastAutoCharge: mapBillingLastAutoCharge(invoice.last_auto_charge),
    folio: invoice.folio ?? null,
    cfdi: mapSaasCfdiTenantAddon(invoice.cfdi),
    collection: mapBillingCollection(invoice.collection),
    transferNotice: mapBillingTransferNoticeRef(invoice.transfer_notice),
    paymentUnderReview: Boolean(invoice.payment_under_review),
  })),
});

export interface ApiBillingPaymentMethod {
  id: string;
  tenant_id: string;
  gateway: string;
  gateway_payment_method_id: string;
  brand: string | null;
  last4: string | null;
  exp_month: number | null;
  exp_year: number | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiBillingSetupIntent {
  client_secret: string;
  customer_id: string;
  setup_intent_id: string;
}

export interface ApiSaasInvoicePayResult {
  saas_invoice_id: string;
  status: SaasPayStatus | string;
  gateway_payment_id: string;
  amount_cents?: number;
  client_secret?: string | null;
  payment_method_id?: string | null;
}

export interface ApiSaasPaymentSyncResult {
  saas_invoice_id: string;
  invoice_status: string;
  collection?: ApiBillingCollection | null;
}

/** Function declarations (not const) so ESM live bindings resolve under barrel/HMR load. */
export function mapBillingPaymentMethod(
  raw: ApiBillingPaymentMethod,
): BillingPaymentMethod {
  return {
    id: raw.id,
    tenantId: raw.tenant_id,
    gateway: raw.gateway,
    gatewayPaymentMethodId: raw.gateway_payment_method_id,
    brand: raw.brand,
    last4: raw.last4,
    expMonth: raw.exp_month,
    expYear: raw.exp_year,
    isDefault: raw.is_default,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export function mapBillingSetupIntent(
  raw: ApiBillingSetupIntent,
): BillingSetupIntent {
  return {
    clientSecret: raw.client_secret,
    customerId: raw.customer_id,
    setupIntentId: raw.setup_intent_id,
  };
}

export function mapSaasInvoicePayResult(
  raw: ApiSaasInvoicePayResult,
): SaasInvoicePayResult {
  return {
    saasInvoiceId: raw.saas_invoice_id,
    status: raw.status as SaasPayStatus,
    gatewayPaymentId: raw.gateway_payment_id,
    amountCents: raw.amount_cents,
    clientSecret: raw.client_secret ?? null,
    paymentMethodId: raw.payment_method_id ?? null,
  };
}

function mapPaymentSyncInvoiceStatus(
  raw: string,
): SaasPaymentSyncInvoiceStatus {
  if (raw === "paid" || raw === "void") return raw;
  return "open";
}

export function mapSaasPaymentSyncResult(
  raw: ApiSaasPaymentSyncResult,
): SaasPaymentSyncResult {
  return {
    saasInvoiceId: raw.saas_invoice_id,
    invoiceStatus: mapPaymentSyncInvoiceStatus(raw.invoice_status),
    collection: mapBillingCollection(raw.collection),
  };
}

export interface ApiBillingSaasLastPayment {
  paid_at: string;
  method: string;
  card_brand?: string | null;
  card_last4?: string | null;
}

export interface ApiBillingSaasReversal {
  kind: string;
  amount_cents: number;
  at: string;
  closed_at: string | null;
  status: string;
  duplicate?: boolean;
  covered_by_credit_note?: boolean;
}

/** Allowlist GET /billing/saas-invoices — last4 solo vía `last_payment.card_last4`. */
export interface ApiBillingSaasInvoice {
  id: string;
  period_key: string;
  status: string;
  total_cents: number;
  amount_due_cents: number;
  issued_at: string | null;
  due_date: string | null;
  paid_at: string | null;
  origin?: string;
  folio?: string | null;
  last_payment?: ApiBillingSaasLastPayment | null;
  cfdi?: ApiSaasCfdiTenantAddon | null;
  reversals?: ApiBillingSaasReversal[] | null;
}

const SAAS_PAYMENT_METHODS = new Set<BillingSaasPaymentMethod>([
  "manual",
  "spei",
  "card_external",
  "other",
  "stripe",
]);

function mapBillingSaasPaymentMethod(
  raw: string,
): BillingSaasPaymentMethod | null {
  return SAAS_PAYMENT_METHODS.has(raw as BillingSaasPaymentMethod)
    ? (raw as BillingSaasPaymentMethod)
    : null;
}

export function mapBillingSaasLastPayment(
  raw: ApiBillingSaasLastPayment | null | undefined,
): BillingSaasLastPayment | null {
  if (!raw) return null;
  const method = mapBillingSaasPaymentMethod(raw.method);
  if (!method || !raw.paid_at) return null;
  const last4 = raw.card_last4?.trim() || null;
  return {
    paidAt: raw.paid_at,
    method,
    ...(last4
      ? { cardBrand: raw.card_brand ?? null, cardLast4: last4 }
      : {}),
  };
}

const REVERSAL_KINDS = new Set<BillingSaasReversalKind>(["refund", "dispute"]);
const REVERSAL_STATUSES = new Set<BillingSaasReversalStatus>([
  "done",
  "open",
  "won",
  "lost",
]);

export function mapBillingSaasReversal(
  raw: ApiBillingSaasReversal | null | undefined,
): BillingSaasReversal | null {
  if (!raw) return null;
  if (!REVERSAL_KINDS.has(raw.kind as BillingSaasReversalKind)) return null;
  if (!REVERSAL_STATUSES.has(raw.status as BillingSaasReversalStatus)) {
    return null;
  }
  if (!raw.at) return null;
  return {
    kind: raw.kind as BillingSaasReversalKind,
    amountCents: raw.amount_cents,
    at: raw.at,
    closedAt: raw.closed_at ?? null,
    status: raw.status as BillingSaasReversalStatus,
    duplicate: Boolean(raw.duplicate),
    coveredByCreditNote: Boolean(raw.covered_by_credit_note),
  };
}

function mapBillingSaasInvoiceStatus(
  raw: string,
): BillingSaasInvoiceStatus | null {
  if (raw === "paid" || raw === "void") return raw;
  return null;
}

function mapBillingSaasInvoiceOrigin(raw: string | undefined): BillingSaasInvoiceOrigin {
  return raw === "auto_period_issue" ? "auto_period_issue" : "manual";
}

export function mapBillingSaasInvoice(
  raw: ApiBillingSaasInvoice,
): BillingSaasInvoice | null {
  const status = mapBillingSaasInvoiceStatus(raw.status);
  if (!status) return null;
  return {
    id: raw.id,
    periodKey: raw.period_key,
    status,
    totalCents: raw.total_cents,
    amountDueCents: raw.amount_due_cents,
    issuedAt: raw.issued_at,
    dueDate: raw.due_date,
    paidAt: raw.paid_at,
    origin: mapBillingSaasInvoiceOrigin(raw.origin),
    lastPayment: mapBillingSaasLastPayment(raw.last_payment),
    folio: raw.folio ?? null,
    cfdi: mapSaasCfdiTenantAddon(raw.cfdi),
    reversals: (raw.reversals ?? [])
      .map(mapBillingSaasReversal)
      .filter((item): item is BillingSaasReversal => item != null),
  };
}

export function mapBillingSaasInvoiceList(
  raw: ApiBillingSaasInvoice[] | null | undefined,
): BillingSaasInvoice[] {
  return (raw ?? [])
    .map(mapBillingSaasInvoice)
    .filter((invoice): invoice is BillingSaasInvoice => invoice != null);
}

export interface ApiBillingBankTransfer {
  configured: boolean;
  bank_name: string | null;
  beneficiary: string | null;
  clabe: string | null;
}

const UNCONFIGURED_BANK_TRANSFER: BillingBankTransfer = {
  configured: false,
  bankName: null,
  beneficiary: null,
  clabe: null,
};

/** Todo o nada: si falta un dato, no se entrega ninguno. */
export function mapBillingBankTransfer(
  raw: ApiBillingBankTransfer | null | undefined,
): BillingBankTransfer {
  const bankName = raw?.bank_name?.trim() || null;
  const beneficiary = raw?.beneficiary?.trim() || null;
  const clabe = raw?.clabe?.replace(/\s/g, "") || null;
  if (!raw?.configured || !bankName || !beneficiary || !clabe) {
    return UNCONFIGURED_BANK_TRANSFER;
  }
  return { configured: true, bankName, beneficiary, clabe };
}

export interface ApiPendingStamp {
  id: string;
  serie: string | null;
  folio: number;
  receiver_name: string | null;
  sent_at: string | null;
  state: "unconfirmed" | "stamped";
  last_checked_at: string | null;
  retry_after_seconds: number | null;
  original_invoice: PendingStampOriginalInvoice | null;
}

export function mapPendingStamp(raw: ApiPendingStamp): PendingStamp {
  return {
    id: raw.id,
    serie: raw.serie ?? "",
    folio: Number(raw.folio),
    receiverName: raw.receiver_name ?? "",
    sentAt: raw.sent_at,
    state: raw.state === "stamped" ? "stamped" : "unconfirmed",
    lastCheckedAt: raw.last_checked_at,
    retryAfterSeconds: raw.retry_after_seconds,
    originalInvoice: raw.original_invoice ?? null,
  };
}

export interface ApiPendingStampConsultResult {
  outcome?: string;
  retry_after_seconds?: number | null;
  original_invoice?: PendingStampOriginalInvoice | null;
}

/** Sin un `outcome` conocido no se afirma nada: se trata como consulta con error. */
export function mapPendingStampConsultResult(
  raw: ApiPendingStampConsultResult,
): PendingStampConsultResult {
  const { outcome } = raw;
  if (
    outcome !== "stamped" &&
    outcome !== "released_to_draft" &&
    outcome !== "unresponsive"
  ) {
    throw new Error("Respuesta de consulta sin resultado");
  }
  return {
    outcome,
    retryAfterSeconds: raw.retry_after_seconds ?? null,
    originalInvoice: raw.original_invoice ?? null,
  };
}
