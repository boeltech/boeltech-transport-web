/**
 * Mappers del estado de cobro y de los reversos de consola (F8).
 * Todos los campos son opcionales: un API anterior deja la fila como hoy.
 */
import type {
  PlatformArCollection,
  PlatformCollectionReversal,
  PlatformCollectionState,
  PlatformNoticeAction,
  PlatformReversalKind,
  PlatformReversalStatus,
  SendSaasChargeNoticeResult,
} from "../domain/collections";

const STATES: readonly PlatformCollectionState[] = [
  "none",
  "retry",
  "new_card",
  "authentication",
  "confirming",
];
const NOTICE_ACTIONS: readonly PlatformNoticeAction[] = [
  "request_new_card",
  "resend_payment_link",
  "notify",
];
const REVERSAL_KINDS: readonly PlatformReversalKind[] = ["refund", "dispute"];
const REVERSAL_STATUSES: readonly PlatformReversalStatus[] = ["done", "open", "won", "lost"];

export interface ApiPlatformCollectionExtras {
  card_rail_enabled?: boolean;
  state?: string;
  failure_reason_key?: string | null;
  next_attempt_at?: string | null;
  attempts_exhausted?: boolean;
  waiting_since?: string | null;
  delayed?: boolean;
  notice_action?: string | null;
  last_notice_at?: string | null;
  manual_notice_next_allowed_at?: string | null;
}

export interface ApiPlatformCollectionReversal {
  kind?: string;
  amount_cents?: number;
  at?: string;
  closed_at?: string | null;
  status?: string;
  duplicate?: boolean;
  reason?: string | null;
  evidence_due_at?: string | null;
}

export interface ApiSendSaasChargeNotice {
  sent_at?: string;
  billing_email?: string | boolean | null;
  admin_count?: number;
  next_allowed_at?: string;
  manual_notice_next_allowed_at?: string;
  recipients?: {
    billing_email?: boolean | string | null;
    admin_count?: number;
  };
}

function asState(raw: string | undefined): PlatformCollectionState | undefined {
  return raw && (STATES as readonly string[]).includes(raw) ? (raw as PlatformCollectionState) : undefined;
}

function asNoticeAction(raw: string | null | undefined): PlatformNoticeAction | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  return (NOTICE_ACTIONS as readonly string[]).includes(raw) ? (raw as PlatformNoticeAction) : null;
}

export function mapPlatformCollectionExtras(
  raw: ApiPlatformCollectionExtras | null | undefined,
): Partial<PlatformArCollection> {
  if (!raw) return {};
  const extras: Partial<PlatformArCollection> = {};
  if (typeof raw.card_rail_enabled === "boolean") extras.cardRailEnabled = raw.card_rail_enabled;
  const state = asState(raw.state);
  if (state) extras.state = state;
  if (raw.failure_reason_key !== undefined) extras.failureReasonKey = raw.failure_reason_key;
  if (raw.next_attempt_at !== undefined) extras.nextAttemptAt = raw.next_attempt_at;
  if (typeof raw.attempts_exhausted === "boolean") extras.attemptsExhausted = raw.attempts_exhausted;
  if (raw.waiting_since !== undefined) extras.waitingSince = raw.waiting_since;
  if (typeof raw.delayed === "boolean") extras.delayed = raw.delayed;
  const notice = asNoticeAction(raw.notice_action);
  if (notice !== undefined) extras.noticeAction = notice;
  if (raw.last_notice_at !== undefined) extras.lastNoticeAt = raw.last_notice_at;
  if (raw.manual_notice_next_allowed_at !== undefined) {
    extras.manualNoticeNextAllowedAt = raw.manual_notice_next_allowed_at;
  }
  return extras;
}

export function mapPlatformCollectionReversals(
  raw: ApiPlatformCollectionReversal[] | null | undefined,
): PlatformCollectionReversal[] {
  if (!raw?.length) return [];
  return raw.flatMap((item) => {
    if (!item.kind || !(REVERSAL_KINDS as readonly string[]).includes(item.kind)) return [];
    if (!item.status || !(REVERSAL_STATUSES as readonly string[]).includes(item.status)) return [];
    if (!item.at || typeof item.amount_cents !== "number") return [];
    return [
      {
        kind: item.kind as PlatformReversalKind,
        amountCents: item.amount_cents,
        at: item.at,
        closedAt: item.closed_at ?? null,
        status: item.status as PlatformReversalStatus,
        duplicate: item.duplicate === true,
        reason: item.reason ?? null,
        evidenceDueAt: item.evidence_due_at ?? null,
      },
    ];
  });
}

export function mapSendSaasChargeNoticeResult(raw: ApiSendSaasChargeNotice): SendSaasChargeNoticeResult {
  const billingRaw = raw.billing_email ?? raw.recipients?.billing_email ?? null;
  const billingEmail = typeof billingRaw === "string" && billingRaw.trim() ? billingRaw.trim() : null;
  const billingEmailPresent = billingEmail != null || billingRaw === true;
  return {
    sentAt: raw.sent_at ?? "",
    billingEmail,
    billingEmailPresent,
    adminCount: raw.admin_count ?? raw.recipients?.admin_count ?? 0,
    nextAllowedAt: raw.next_allowed_at ?? raw.manual_notice_next_allowed_at ?? "",
  };
}
