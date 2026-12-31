import {
  apiClient,
  type ApiPaginatedResponse,
  type ApiSingleResponse,
  type MappedPaginatedResult,
} from "@shared/api";
import type {
  PlatformAccountContacts,
  PlatformAccountCounts,
  PlatformAccountDetail,
  PlatformAccountIndicator,
  PlatformAccountListItem,
  PlatformAccountsQueryParams,
} from "../domain/accounts";
import type { PlatformAccountCfdiAttentionReason } from "../domain/saasCfdi";
import { mapAccountCardPauses, mapAccountExternalComplements } from "./platformExternalComplementRead";
import {
  mapAccountCfdiSummary,
  mapFiscalReceiver,
  type ApiFiscalReceiver,
} from "./platformSaasCfdiApi";

const BASE = "/platform/accounts";

export interface ApiPlatformAccountListItem {
  id: string;
  display_name: string;
  legal_name: string | null;
  rfc: string | null;
  stage: string | null;
  stage_note: {
    subscription_id: string;
    product_code: string;
    stage: string;
    reason_code: string;
    trial_ends_at: string | null;
  } | null;
  secondary_indicator: {
    axis: string;
    tone: string;
    code: string;
    subscription_id: string;
    product_code: string;
    metric: string | null;
    used: number | null;
    included: number | null;
    score: number | null;
  } | null;
  requires_attention: boolean;
  attention_reasons: Array<{ code: string; subscription_id: string; product_code: string }>;
  subscriptions: Array<{
    id: string;
    product_code: string;
    tenant_name: string;
    subdomain: string;
    stage: string;
    access_status: string;
    subscription_status: string | null;
    plan_code: string | null;
    plan_name: string | null;
    addon_codes: string[];
    addons?: Array<{ code: string; units: number | null }>;
    health_score?: number | null;
    trial_ends_at?: string | null;
    current_period_end?: string | null;
    admin_activation_status?: string;
    admin_activation_expires_at?: string | null;
    quota?: { metric: string; used: number; included: number } | null;
    /** Consola Hoy y Cobranza F3 (RP3): consecuencia visible de reactivar al registrar. */
    active_users?: number;
    suspend_reason_code?: string | null;
  }>;
  balance: {
    currency: string;
    open_cents: number;
    overdue_cents: number;
    max_days_overdue: number;
    next_due_at?: string | null;
    last_auto_charge_status?: string | null;
  };
  created_at?: string | null;
  last_activity: {
    at: string;
    action: string;
    actor: { type: string; email: string | null };
    subscription_id: string;
    product_code: string;
  } | null;
  suggested_action: { code: string; subscription_id: string | null };
}

export type ApiPlatformAccountCounts = Record<string, number>;

export function mapPlatformAccountListItem(
  raw: ApiPlatformAccountListItem,
): PlatformAccountListItem {
  return {
    id: raw.id,
    displayName: raw.display_name,
    legalName: raw.legal_name,
    rfc: raw.rfc,
    stage: (raw.stage as PlatformAccountListItem["stage"]) ?? null,
    stageNote: raw.stage_note
      ? {
          subscriptionId: raw.stage_note.subscription_id,
          productCode: raw.stage_note.product_code,
          stage: raw.stage_note.stage as PlatformAccountListItem["subscriptions"][number]["stage"],
          reasonCode: raw.stage_note.reason_code as NonNullable<
            PlatformAccountListItem["stageNote"]
          >["reasonCode"],
          trialEndsAt: raw.stage_note.trial_ends_at,
        }
      : null,
    secondaryIndicator: raw.secondary_indicator
      ? {
          axis: raw.secondary_indicator.axis as PlatformAccountIndicator["axis"],
          tone: raw.secondary_indicator.tone as PlatformAccountIndicator["tone"],
          code: raw.secondary_indicator.code as PlatformAccountIndicator["code"],
          subscriptionId: raw.secondary_indicator.subscription_id,
          productCode: raw.secondary_indicator.product_code,
          metric: (raw.secondary_indicator.metric as PlatformAccountIndicator["metric"]) ?? null,
          used: raw.secondary_indicator.used,
          included: raw.secondary_indicator.included,
          score: raw.secondary_indicator.score,
        }
      : null,
    requiresAttention: Boolean(raw.requires_attention),
    attentionReasons: (raw.attention_reasons ?? []).map((r) => ({
      code: r.code,
      subscriptionId: r.subscription_id,
      productCode: r.product_code,
    })),
    subscriptions: (raw.subscriptions ?? []).map((s) => ({
      id: s.id,
      productCode: s.product_code,
      tenantName: s.tenant_name,
      subdomain: s.subdomain,
      stage: s.stage as PlatformAccountListItem["subscriptions"][number]["stage"],
      accessStatus: s.access_status as PlatformAccountListItem["subscriptions"][number]["accessStatus"],
      subscriptionStatus: s.subscription_status,
      planCode: s.plan_code,
      planName: s.plan_name,
      addonCodes: s.addon_codes ?? [],
      addons: s.addons ?? (s.addon_codes ?? []).map((code) => ({ code, units: null })),
      healthScore: s.health_score ?? null,
      trialEndsAt: s.trial_ends_at ?? null,
      currentPeriodEnd: s.current_period_end ?? null,
      adminActivationStatus: (s.admin_activation_status ??
        "none") as PlatformAccountListItem["subscriptions"][number]["adminActivationStatus"],
      adminActivationExpiresAt: s.admin_activation_expires_at ?? null,
      quota:
        s.quota && s.quota.included > 0
          ? { metric: "stamps", used: s.quota.used, included: s.quota.included }
          : null,
      activeUsers: s.active_users ?? null,
      suspendReasonCode: s.suspend_reason_code ?? null,
    })),
    balance: {
      currency: raw.balance.currency,
      openCents: raw.balance.open_cents,
      overdueCents: raw.balance.overdue_cents,
      maxDaysOverdue: raw.balance.max_days_overdue,
      nextDueAt: raw.balance.next_due_at ?? null,
      lastAutoChargeStatus:
        (raw.balance.last_auto_charge_status as PlatformAccountListItem["balance"]["lastAutoChargeStatus"]) ??
        null,
    },
    createdAt: raw.created_at ?? null,
    lastActivity: raw.last_activity
      ? {
          at: raw.last_activity.at,
          action: raw.last_activity.action,
          actor: {
            type: raw.last_activity.actor.type === "platform_user" ? "platform_user" : "system",
            email: raw.last_activity.actor.email,
          },
          subscriptionId: raw.last_activity.subscription_id,
          productCode: raw.last_activity.product_code,
        }
      : null,
    suggestedAction: {
      code: raw.suggested_action.code as PlatformAccountListItem["suggestedAction"]["code"],
      subscriptionId: raw.suggested_action.subscription_id,
    },
  };
}

export function mapPlatformAccountCounts(raw: ApiPlatformAccountCounts): PlatformAccountCounts {
  return {
    all: Number(raw.all ?? 0),
    requires_attention: Number(raw.requires_attention ?? 0),
    trialing: Number(raw.trialing ?? 0),
    overdue_balance: Number(raw.overdue_balance ?? 0),
    suspended: Number(raw.suspended ?? 0),
    allProducts: Number(raw.all_products ?? raw.all ?? 0),
  };
}

export interface ApiPlatformAccountDetail extends ApiPlatformAccountListItem {
  kpis: {
    health: { score: number | null; subscription_id: string | null; product_code: string | null };
    balance_by_subscription: Array<{
      subscription_id: string;
      product_code: string;
      open_cents: number;
      overdue_cents: number;
    }>;
    subscriptions: { total: number; by_stage: Record<string, number> };
    next_event: { kind: string; at: string; subscription_id: string; product_code: string } | null;
  };
  requires_action: Array<{
    code: string;
    tone: string;
    subscription_id: string;
    product_code: string;
    amount_cents: number | null;
    at: string | null;
    used: number | null;
    included: number | null;
  }>;
  recent_activity: Array<{
    at: string;
    action: string;
    actor: { type: string; email: string | null };
    subscription_id: string;
    product_code: string;
    target_type: string | null;
    metadata: Record<string, unknown> | null;
  }>;
  /** F4. */
  fiscal_receiver?: ApiFiscalReceiver | null;
  cfdi_summary?: {
    stamped_year: number;
    waiting_receiver: number;
    in_review: number;
    rep_pending?: number;
    credit_note_retry?: number;
    charge_pending?: number;
    original_check?: number;
    cancel_waiting?: number;
    items?: Array<{
      cfdi_id: string;
      charge_folio: string | null;
      tenant_id: string;
      saas_invoice_id: string;
      kind?: string;
      reason: PlatformAccountCfdiAttentionReason;
      hold_reason?: string | null;
      last_error_kind: string | null;
      last_error_code: string | null;
    }>;
  } | null;
  external_complements?: unknown;
  card_pauses?: unknown;
}

export function mapPlatformAccountDetail(raw: ApiPlatformAccountDetail): PlatformAccountDetail {
  return {
    ...mapPlatformAccountListItem(raw),
    kpis: {
      health: {
        score: raw.kpis.health.score,
        subscriptionId: raw.kpis.health.subscription_id,
        productCode: raw.kpis.health.product_code,
      },
      balanceBySubscription: raw.kpis.balance_by_subscription.map((b) => ({
        subscriptionId: b.subscription_id,
        productCode: b.product_code,
        openCents: b.open_cents,
        overdueCents: b.overdue_cents,
      })),
      subscriptions: {
        total: raw.kpis.subscriptions.total,
        byStage: raw.kpis.subscriptions.by_stage as PlatformAccountDetail["kpis"]["subscriptions"]["byStage"],
      },
      nextEvent: raw.kpis.next_event
        ? {
            kind: raw.kpis.next_event.kind as NonNullable<PlatformAccountDetail["kpis"]["nextEvent"]>["kind"],
            at: raw.kpis.next_event.at,
            subscriptionId: raw.kpis.next_event.subscription_id,
            productCode: raw.kpis.next_event.product_code,
          }
        : null,
    },
    requiresAction: raw.requires_action.map((r) => ({
      code: r.code as PlatformAccountDetail["requiresAction"][number]["code"],
      tone: r.tone === "danger" ? "danger" : "warn",
      subscriptionId: r.subscription_id,
      productCode: r.product_code,
      amountCents: r.amount_cents,
      at: r.at,
      used: r.used,
      included: r.included,
    })),
    recentActivity: raw.recent_activity.map((a) => ({
      at: a.at,
      action: a.action,
      actor: { type: a.actor.type === "platform_user" ? "platform_user" : "system", email: a.actor.email },
      subscriptionId: a.subscription_id,
      productCode: a.product_code,
      targetType: a.target_type,
      metadata: a.metadata ?? {},
    })),
    fiscalReceiver: raw.fiscal_receiver ? mapFiscalReceiver(raw.fiscal_receiver) : null,
    cfdiSummary: raw.cfdi_summary ? mapAccountCfdiSummary(raw.cfdi_summary) : null,
    externalComplements: mapAccountExternalComplements(raw.external_complements),
    cardPauses: mapAccountCardPauses(raw.card_pauses),
  };
}

export interface ApiPlatformAccountContacts {
  contacts: Array<{
    id: string;
    kind: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    is_primary: boolean;
  }>;
  access: Array<{
    subscription_id: string;
    product_code: string;
    subdomain: string;
    admin_activation_status: string;
    admin_activation_expires_at: string | null;
    active_users: number;
  }>;
}

export function mapPlatformAccountContacts(raw: ApiPlatformAccountContacts): PlatformAccountContacts {
  return {
    contacts: raw.contacts.map((c) => ({
      id: c.id,
      kind: c.kind as PlatformAccountContacts["contacts"][number]["kind"],
      name: c.name,
      email: c.email,
      phone: c.phone,
      isPrimary: Boolean(c.is_primary),
    })),
    access: raw.access.map((a) => ({
      subscriptionId: a.subscription_id,
      productCode: a.product_code,
      subdomain: a.subdomain,
      adminActivationStatus:
        a.admin_activation_status as PlatformAccountContacts["access"][number]["adminActivationStatus"],
      adminActivationExpiresAt: a.admin_activation_expires_at,
      activeUsers: a.active_users,
    })),
  };
}

function toQuery(params: PlatformAccountsQueryParams): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  if (params.product) q.product = params.product;
  if (params.view && params.view !== "all") q.view = params.view;
  if (params.stage) q.stage = params.stage;
  if (params.addon) q.addon = params.addon;
  if (params.accessStatus) q.access_status = params.accessStatus;
  if (params.search?.trim()) q.search = params.search.trim();
  if (params.sort) q.sort = params.sort;
  if (params.page) q.page = params.page;
  if (params.limit) q.limit = params.limit;
  return q;
}

export const platformAccountsApi = {
  listAccounts: async (
    params: PlatformAccountsQueryParams,
  ): Promise<MappedPaginatedResult<PlatformAccountListItem>> => {
    const response = await apiClient.get<ApiPaginatedResponse<ApiPlatformAccountListItem>>(
      BASE,
      { params: toQuery(params), authScope: "platform" },
    );
    return {
      data: response.data.map(mapPlatformAccountListItem),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
    };
  },

  getCounts: async (
    params: Omit<PlatformAccountsQueryParams, "view" | "sort" | "page" | "limit">,
  ): Promise<PlatformAccountCounts> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformAccountCounts>>(
      `${BASE}/counts`,
      { params: toQuery(params), authScope: "platform" },
    );
    return mapPlatformAccountCounts(response.data);
  },

  getAccount: async (accountId: string, product?: string): Promise<PlatformAccountDetail> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformAccountDetail>>(
      `${BASE}/${accountId}`,
      { params: product ? { product } : {}, authScope: "platform" },
    );
    return mapPlatformAccountDetail(response.data);
  },

  getContacts: async (accountId: string): Promise<PlatformAccountContacts> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformAccountContacts>>(
      `${BASE}/${accountId}/contacts`,
      { authScope: "platform" },
    );
    return mapPlatformAccountContacts(response.data);
  },
};
