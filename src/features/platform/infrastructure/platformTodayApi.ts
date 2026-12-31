import { apiClient, type ApiSingleResponse } from "@shared/api";
import { parseSaasCfdiHoldReason } from "@shared/saas-cfdi";
import type {
  PlatformToday,
  PlatformTodayAction,
  PlatformTodayItem,
  PlatformTodayQueueId,
  PlatformTodayUpcomingKind,
} from "../domain/today";
import { mapExternalComplementStatus } from "./platformExternalComplementRead";

type ApiProductCents = Array<{ product_code: string; cents: number }>;

export interface ApiPlatformTodayItem {
  account: { id: string; name: string };
  tenant_id: string;
  product_code: string;
  product_codes: string[];
  amount_cents: number | null;
  facts: Record<string, unknown>;
  action: string;
}

export interface ApiPlatformToday {
  generated_at: string;
  health_as_of: string | null;
  currency: string;
  kpis: {
    mrr: {
      cents: number;
      prev_period: { period_key: string; billed_cents: number } | null;
      by_product: ApiProductCents;
    };
    accounts: {
      total: number;
      active: number;
      trialing: number;
      suspended: number;
      by_product: Array<{ product_code: string; count: number }>;
    };
    overdue: { cents: number; accounts: number; oldest_days: number; by_product: ApiProductCents };
    collected: {
      period_key: string;
      cents: number;
      expected_cents: number;
      by_product: Array<{ product_code: string; cents: number; expected_cents: number }>;
    };
  };
  queues: Array<{ id: string; tone: string; items: ApiPlatformTodayItem[] }>;
  upcoming: Array<{
    date: string;
    kind: string;
    account: { id: string; name: string } | null;
    tenant_id: string | null;
    product_code: string | null;
    amount_cents: number | null;
    count: number;
    /** F4 (V4 F-6, F-9): aditivos; ausentes en un API anterior. */
    folio?: string | null;
    invoice_id?: string | null;
    collection_mode?: string | null;
    auto_charge_count?: number | null;
  }>;
  by_product: Array<{ product_code: string; accounts: number; mrr_cents: number; at_risk: number }>;
}

const cents = (rows: ApiProductCents) => rows.map((r) => ({ productCode: r.product_code, cents: r.cents }));

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const strOrNull = (v: unknown): string | null | undefined =>
  v === null ? null : typeof v === "string" ? v : undefined;
const num = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);

export function mapPlatformTodayItem(raw: ApiPlatformTodayItem): PlatformTodayItem {
  const f = raw.facts ?? {};
  const facts: PlatformTodayItem["facts"] = {};
  if (Array.isArray(f.invoice_ids)) facts.invoiceIds = f.invoice_ids as string[];
  if (Array.isArray(f.invoice_folios)) facts.invoiceFolios = f.invoice_folios as string[];
  if (Array.isArray(f.period_keys)) facts.periodKeys = f.period_keys as string[];
  if (num(f.invoice_count) !== undefined) facts.invoiceCount = num(f.invoice_count);
  if (num(f.days_overdue) !== undefined) facts.daysOverdue = num(f.days_overdue);
  if (strOrNull(f.due_date) !== undefined) facts.dueDate = strOrNull(f.due_date);
  if (strOrNull(f.failure_code) !== undefined) facts.failureCode = strOrNull(f.failure_code);
  if (strOrNull(f.failure_reason_key) !== undefined) facts.failureReasonKey = strOrNull(f.failure_reason_key);
  if (str(f.auto_charge_outcome)) facts.autoChargeOutcome = str(f.auto_charge_outcome);
  if (f.collection_mode === "auto_stripe" || f.collection_mode === "manual") facts.collectionMode = f.collection_mode;
  if (strOrNull(f.access_suspended_at) !== undefined) facts.accessSuspendedAt = strOrNull(f.access_suspended_at);
  if (str(f.invitation_status)) facts.invitationStatus = str(f.invitation_status);
  if (strOrNull(f.invitation_expires_at) !== undefined) facts.invitationExpiresAt = strOrNull(f.invitation_expires_at);
  if (strOrNull(f.invitation_last_sent_at) !== undefined) facts.invitationLastSentAt = strOrNull(f.invitation_last_sent_at);
  if (typeof f.invitation_resent === "boolean") facts.invitationResent = f.invitation_resent;
  if (strOrNull(f.trial_ends_at) !== undefined) facts.trialEndsAt = strOrNull(f.trial_ends_at);
  if (num(f.trip_count) !== undefined) facts.tripCount = num(f.trip_count);
  if (num(f.trial_invoice_count) !== undefined) facts.trialInvoiceCount = num(f.trial_invoice_count);
  if (num(f.quota_pct) !== undefined) facts.quotaPct = num(f.quota_pct);
  if (num(f.quota_used) !== undefined) facts.quotaUsed = num(f.quota_used);
  if (num(f.quota_included) !== undefined) facts.quotaIncluded = num(f.quota_included);
  if (str(f.quota_code)) facts.quotaCode = str(f.quota_code);
  if (f.health_score === null || typeof f.health_score === "number") facts.healthScore = f.health_score as number | null;
  if (str(f.cfdi_id)) facts.cfdiId = str(f.cfdi_id);
  if (str(f.cfdi_kind)) facts.cfdiKind = str(f.cfdi_kind);
  if (str(f.cfdi_status)) facts.cfdiStatus = str(f.cfdi_status);
  if (str(f.reason)) facts.reason = str(f.reason);
  const holdReason = parseSaasCfdiHoldReason(f.hold_reason);
  if (holdReason) facts.holdReason = holdReason;
  if (strOrNull(f.last_error_kind) !== undefined) facts.lastErrorKind = strOrNull(f.last_error_kind);
  if (strOrNull(f.last_error_code) !== undefined) facts.lastErrorCode = strOrNull(f.last_error_code);
  const complementId = str(f.external_complement_id);
  if (complementId) {
    facts.externalComplement = {
      id: complementId,
      status: mapExternalComplementStatus(f.external_complement_status),
      invoiceCount: num(f.invoice_count) ?? 0,
      responsibleName: strOrNull(f.responsible_name) ?? null,
      responsibleAssumed: f.responsible_assumed === true,
      deadline: strOrNull(f.deadline) ?? null,
      daysLeft: num(f.days_left) ?? null,
      ...(f.coexists_active === true ? { coexistsActive: true } : {}),
    };
  }
  if (f.card_paused === true) facts.cardPaused = true;
  return {
    account: raw.account,
    tenantId: raw.tenant_id,
    productCode: raw.product_code,
    productCodes: raw.product_codes?.length ? raw.product_codes : [raw.product_code],
    amountCents: raw.amount_cents,
    facts,
    action: raw.action as PlatformTodayAction,
  };
}

export function mapPlatformToday(raw: ApiPlatformToday): PlatformToday {
  const k = raw.kpis;
  return {
    generatedAt: raw.generated_at,
    healthAsOf: raw.health_as_of,
    kpis: {
      mrr: {
        cents: k.mrr.cents,
        prevPeriod: k.mrr.prev_period
          ? { periodKey: k.mrr.prev_period.period_key, billedCents: k.mrr.prev_period.billed_cents }
          : null,
        byProduct: cents(k.mrr.by_product),
      },
      accounts: {
        total: k.accounts.total,
        active: k.accounts.active,
        trialing: k.accounts.trialing,
        suspended: k.accounts.suspended,
        byProduct: k.accounts.by_product.map((r) => ({ productCode: r.product_code, count: r.count })),
      },
      overdue: {
        cents: k.overdue.cents,
        accounts: k.overdue.accounts,
        oldestDays: k.overdue.oldest_days,
        byProduct: cents(k.overdue.by_product),
      },
      collected: {
        periodKey: k.collected.period_key,
        cents: k.collected.cents,
        expectedCents: k.collected.expected_cents,
        byProduct: k.collected.by_product.map((r) => ({
          productCode: r.product_code,
          cents: r.cents,
          expectedCents: r.expected_cents,
        })),
      },
    },
    queues: raw.queues.map((q) => ({
      id: q.id as PlatformTodayQueueId,
      tone: q.tone === "danger" ? "danger" : "warn",
      items: q.items.map(mapPlatformTodayItem),
    })),
    upcoming: raw.upcoming.map((u) => ({
      date: u.date,
      kind: u.kind as PlatformTodayUpcomingKind,
      account: u.account,
      tenantId: u.tenant_id,
      productCode: u.product_code,
      amountCents: u.amount_cents,
      count: u.count,
      folio: u.folio ?? null,
      invoiceId: u.invoice_id ?? null,
      collectionMode:
        u.collection_mode === "auto_stripe" || u.collection_mode === "manual" || u.collection_mode === "mixed"
          ? u.collection_mode
          : null,
      autoChargeCount: u.auto_charge_count ?? null,
    })),
    byProduct: raw.by_product.map((p) => ({
      productCode: p.product_code,
      accounts: p.accounts,
      mrrCents: p.mrr_cents,
      atRisk: p.at_risk,
    })),
  };
}

export const platformTodayApi = {
  getToday: async (product: string | null): Promise<PlatformToday> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformToday>>("/platform/today", {
      params: product ? { product } : {},
      authScope: "platform",
    });
    return mapPlatformToday(response.data);
  },
};
