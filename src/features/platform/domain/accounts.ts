/**
 * PLT-0001 · F2 — lista de Cuentas (handoff-tec §D.3 / §D.4 / §E).
 * Una fila por cuenta; la suscripción es el tenant (`subscription.id` = tenant id).
 */
import type { PlatformLifecycleStageType, PlatformTenantStatusType } from "./entities";

export const PLATFORM_ACCOUNT_VIEWS = [
  "all",
  "requires_attention",
  "trialing",
  "overdue_balance",
  "suspended",
] as const;
export type PlatformAccountView = (typeof PLATFORM_ACCOUNT_VIEWS)[number];

export type PlatformAccountSort = "attention" | "name" | "balance" | "last_activity";

export type PlatformAccountStageReason =
  | "access_suspended"
  | "past_due"
  | "health_below_threshold"
  | "admin_activation_pending"
  | "no_subscription"
  | "trial"
  | "no_trips_yet"
  | "active"
  | "cancelled";

export type PlatformAccountSuggestedActionCode =
  | "review_suspension"
  | "view_collections"
  | "review_trial"
  | "review_activation"
  | "view_health"
  | "open_account";

export interface PlatformAccountStageNote {
  subscriptionId: string;
  productCode: string;
  stage: PlatformLifecycleStageType;
  reasonCode: PlatformAccountStageReason;
  trialEndsAt: string | null;
}

export interface PlatformAccountIndicator {
  axis: "health" | "usage" | "activation";
  tone: "warn" | "danger";
  code: "health_low" | "quota_near_limit" | "quota_exceeded" | "admin_activation_stalled";
  subscriptionId: string;
  productCode: string;
  metric: "stamps" | null;
  used: number | null;
  included: number | null;
  score: number | null;
}

export interface PlatformAccountSubscription {
  id: string;
  productCode: string;
  tenantName: string;
  subdomain: string;
  stage: PlatformLifecycleStageType;
  accessStatus: PlatformTenantStatusType;
  subscriptionStatus: string | null;
  planCode: string | null;
  planName: string | null;
  addonCodes: string[];
  /** V4 F-6: unidades por addon (null = el producto no las mide). */
  addons: Array<{ code: string; units: number | null }>;
  healthScore: number | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  adminActivationStatus: "pending" | "email_failed" | "expired" | "activated" | "none";
  adminActivationExpiresAt: string | null;
  quota: { metric: "stamps"; used: number; included: number } | null;
  /** Consola Hoy y Cobranza F3 (RP3): usuarios activos (null si la API no lo trae). */
  activeUsers?: number | null;
  /** F3 (RP3): motivo de la última suspensión del acceso; null si no está suspendido. */
  suspendReasonCode?: string | null;
}

export type PlatformAutoChargeStatus =
  | "charged"
  | "skipped"
  | "failed"
  | "requires_action"
  | "processing";

export interface PlatformAccountActivity {
  at: string;
  action: string;
  actor: { type: "platform_user" | "system"; email: string | null };
  subscriptionId: string;
  productCode: string;
}

export interface PlatformAccountListItem {
  id: string;
  displayName: string;
  legalName: string | null;
  rfc: string | null;
  stage: PlatformLifecycleStageType | null;
  stageNote: PlatformAccountStageNote | null;
  secondaryIndicator: PlatformAccountIndicator | null;
  requiresAttention: boolean;
  attentionReasons: Array<{ code: string; subscriptionId: string; productCode: string }>;
  subscriptions: PlatformAccountSubscription[];
  balance: {
    currency: string;
    openCents: number;
    overdueCents: number;
    maxDaysOverdue: number;
    /** V4 F-4. */
    nextDueAt: string | null;
    lastAutoChargeStatus: PlatformAutoChargeStatus | null;
  };
  lastActivity: PlatformAccountActivity | null;
  suggestedAction: { code: PlatformAccountSuggestedActionCode; subscriptionId: string | null };
  /** V4 F-3: «cliente desde». */
  createdAt: string | null;
}

export type PlatformRequiredActionCode =
  | "health_below_threshold"
  | "cxc_overdue"
  | "past_due"
  | "trial_ending"
  | "suspended"
  | "invoice_due_soon"
  | "quota_near_limit"
  | "quota_exceeded"
  | "admin_activation_pending"
  | "admin_activation_stalled";

export interface PlatformAccountRequiredAction {
  code: PlatformRequiredActionCode;
  tone: "warn" | "danger";
  subscriptionId: string;
  productCode: string;
  amountCents: number | null;
  at: string | null;
  used: number | null;
  included: number | null;
}

export interface PlatformAccountDetail extends PlatformAccountListItem {
  kpis: {
    health: { score: number | null; subscriptionId: string | null; productCode: string | null };
    balanceBySubscription: Array<{
      subscriptionId: string;
      productCode: string;
      openCents: number;
      overdueCents: number;
    }>;
    subscriptions: { total: number; byStage: Partial<Record<PlatformLifecycleStageType, number>> };
    nextEvent: {
      kind: "trial_ends" | "invoice_due" | "period_end";
      at: string;
      subscriptionId: string;
      productCode: string;
    } | null;
  };
  requiresAction: PlatformAccountRequiredAction[];
  recentActivity: Array<PlatformAccountActivity & { targetType: string | null; metadata: Record<string, unknown> }>;
  /** F4: receptor fiscal + resumen de CFDI (aditivos GET /accounts/:id). */
  fiscalReceiver: import("./saasCfdi").PlatformFiscalReceiver | null;
  cfdiSummary: import("./saasCfdi").PlatformAccountCfdiSummary | null;
  externalComplements?: import("./externalComplements").AccountExternalComplements;
  cardPauses?: import("./externalComplements").AccountCardPauses;
}

export interface PlatformAccountContacts {
  contacts: Array<{
    id: string;
    kind: "billing" | "admin" | "operations" | "other";
    name: string | null;
    email: string | null;
    phone: string | null;
    isPrimary: boolean;
  }>;
  access: Array<{
    subscriptionId: string;
    productCode: string;
    subdomain: string;
    adminActivationStatus: PlatformAccountSubscription["adminActivationStatus"];
    adminActivationExpiresAt: string | null;
    activeUsers: number;
  }>;
}

export interface PlatformAccountsQueryParams {
  product?: string;
  view?: PlatformAccountView;
  stage?: PlatformLifecycleStageType;
  addon?: string;
  accessStatus?: PlatformTenantStatusType;
  search?: string;
  sort?: PlatformAccountSort;
  page?: number;
  limit?: number;
}

/** V4 F-5: `allProducts` = cuentas sin alcance de producto («N de M»). */
export type PlatformAccountCounts = Record<PlatformAccountView, number> & { allProducts: number };

export const platformAccountQueryKeys = {
  /** Prefijo para invalidar la ficha con cualquier filtro de producto. */
  detailAll: (id: string) => ["platform", "accounts", "detail", id] as const,
  detail: (id: string, product?: string) => ["platform", "accounts", "detail", id, product ?? null] as const,
  contacts: (id: string) => ["platform", "accounts", "contacts", id] as const,
  list: (params: PlatformAccountsQueryParams) => ["platform", "accounts", "list", params] as const,
  counts: (params: Omit<PlatformAccountsQueryParams, "view" | "sort" | "page" | "limit">) =>
    ["platform", "accounts", "counts", params] as const,
};
