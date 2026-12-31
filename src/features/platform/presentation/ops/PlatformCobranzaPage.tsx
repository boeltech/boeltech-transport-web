import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useToast } from "@shared/hooks";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { toMexicoDayKey } from "@shared/utils/dateUtils";
import { isStripePublishableConfigured } from "@features/billing";
import { isPlatformOwner } from "../../domain/entities";
import { isPausedByRejection } from "../../domain/externalComplements";
import {
  PLATFORM_AR_VIEWS,
  resolveCollectionsView,
  type PlatformArAging,
  type PlatformArCloseSummary,
  type PlatformArCounts,
  type PlatformArView,
  type PlatformCollectionRow,
} from "../../domain/collections";
import {
  usePlatformArAging,
  usePlatformArCloseSummary,
  usePlatformArCounts,
  usePlatformCollectionsList,
  useSendSaasChargeNotice,
} from "../../application/hooks/usePlatformCollections";
import { platformAccountsApi } from "../../infrastructure/platformAccountsApi";
import { usePlatformAccount, usePlatformAccounts } from "../../application/hooks/usePlatformAccounts";
import { useIssueSaasInvoiceDraft } from "../../application/hooks/usePlatformSaasAr";
import { platformCollectionsApi } from "../../infrastructure/platformCollectionsApi";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { platformCopy } from "../copy/platformCopy";
import { getLastClosedMexicoCityPeriodKey, isValidBillingPeriodKey } from "../utils/billingPeriod";
import {
  chargeNoticeSentToast,
  collectionCell,
  closeExceptionReason,
  conceptLine,
  daysUntilDue,
  dueNote,
  formatCollectionsCents,
  formatCollectionsDate,
  formatCollectionsNoticeAt,
  formatPeriodLong,
  noticeWaitActive,
  opsCollectionsCopy as copy,
  type CollectionsTone,
} from "./opsCollectionsCopy";
import {
  chargeActions,
  findChargeAction,
  hasStampedInvoice,
  type ChargeAction,
} from "./chargeActions";
import { chargeDetailHref } from "./chargeDetailHref";
import { chargeBlockText, chargeRowBlockText } from "./opsChargeDetailCopy";
import { useOpsUrlFilterParams } from "./hooks/useOpsUrlFilterParams";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { SAAS_CFDI_PAID_BEFORE_INVOICE_LABEL, saasCfdiColumnCell } from "@shared/saas-cfdi";
import { OpsChargeFlags } from "./OpsChargeFlags";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import { OpsReleaseCardPauseSheet } from "./OpsReleaseCardPauseSheet";
import { todayMexicoCity } from "./registerPaymentForm";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsChargeSaasInvoiceStripeSheet } from "./OpsChargeSaasInvoiceStripeSheet";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import {
  OpsVoidSaasInvoiceSheet,
  type OpsVoidSaasInvoiceSuccess,
} from "./OpsVoidSaasInvoiceSheet";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsFilterChip } from "./patterns/OpsFilterChip";
import { OpsListFilterBar } from "./patterns/OpsListFilterBar";
import { OpsTableSkeleton } from "./patterns/OpsTableSkeleton";
import { OpsAlert } from "./ui/OpsAlert";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsCheckbox } from "./ui/OpsCheckbox";
import { OpsInput } from "./ui/OpsInput";
import { OpsLabel } from "./ui/OpsLabel";
import { OpsProductChip } from "./ui/OpsProductChip";
import {
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
} from "./ui/OpsSelect";
import { OpsTableStatus, type OpsTableStatusTone } from "./ui/OpsTable";
import { useOpsPortalContainer } from "./ui/opsPortalContext";

const PAGE_SIZE = 25;
const FOLIO_Q_MAX = 32;
const ACCOUNT_NONE = "__all_accounts__";
const SUB_NONE = "__all_subs__";
const PERIOD_NONE = "__all_periods__";

function normalizeFolioQ(raw: string): string {
  return raw.trim().toUpperCase().slice(0, FOLIO_Q_MAX);
}
/** BOM para que Excel abra el CSV en UTF-8. */
const UTF8_BOM = String.fromCharCode(0xfeff);
const MONTHS_BACK = 12;
const TONE_COLOR: Record<CollectionsTone, string> = {
  muted: "var(--ops-fg-muted)",
  warn: "var(--ops-warn)",
  danger: "var(--ops-danger)",
  ok: "var(--ops-ok)",
};

type ProductResolver = { name: (code: string) => string; monogram: (code: string) => string };

function closedMonths(now: Date): string[] {
  const out: string[] = [];
  let key = getLastClosedMexicoCityPeriodKey(now);
  for (let i = 0; i < MONTHS_BACK; i++) {
    out.push(key);
    const [y, m] = key.split("-").map(Number);
    key = m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, "0")}`;
  }
  return out;
}

function subscriptionHref(row: { account: { id: string } | null; tenantId: string }): string {
  return row.account
    ? `/platform/accounts/${row.account.id}/subscriptions/${row.tenantId}?tab=cobranza`
    : `/platform/tenants/${row.tenantId}?tab=cobranza`;
}

function rowTone(row: PlatformCollectionRow, now: Date): OpsTableStatusTone {
  if (row.status === "paid") return "ok";
  if (row.status === "open") return (daysUntilDue(row, now) ?? 0) < 0 ? "danger" : "warn";
  return "notice";
}

function amountOf(row: PlatformCollectionRow): number {
  return row.status === "open" && row.amountDueCents > 0 ? row.amountDueCents : row.totalCents;
}

// ── Cierre del mes (C1) ─────────────────────────────────────────────────────

interface Step {
  id: string;
  n: number;
  title: string;
  badge: string;
  tone: "ok" | "warn" | "muted";
  line: string;
  meta: string;
  link?: { label: string; onClick: () => void };
  /** Lo que falta por hacer a mano: no es un error, y se suma a lo que haya por atender. */
  manual?: { meta: string; label?: string; to?: string; onClick?: () => void };
}

function buildSteps(
  s: PlatformArCloseSummary,
  onView: (v: PlatformArView) => void,
  onViewComplement: (id: string) => void,
): Step[] {
  const c = copy.close;
  const ex = s.issuance.exceptions;
  const first = ex[0];
  const reasons = platformCopy.ar.skipReasons as Record<string, string>;
  const autoPending = s.autoCharge.failed + s.autoCharge.requiresAction + s.autoCharge.processing;
  const autoAttention = s.autoCharge.failed + s.autoCharge.requiresAction;
  const inv = s.invoicing;
  const invAttention = inv.attention + inv.repPending;
  const paused = s.autoCharge.cardPaused?.count ? s.autoCharge.cardPaused : null;
  const byHand = inv.byHand?.pending ? inv.byHand : null;
  const byHandId = byHand?.id;
  return [
    {
      id: "issuance",
      n: 1,
      title: c.steps.issuance,
      badge: !s.issuance.ran
        ? c.issuance.badgePending
        : ex.length > 0
          ? c.issuance.badgeExceptions(ex.length)
          : c.issuance.badgeOk,
      tone: !s.issuance.ran || ex.length > 0 ? "warn" : "ok",
      line: !s.issuance.ran && s.issuance.issued === 0
        ? c.issuance.notRan
        : c.issuance.line(s.issuance.issued, s.issuance.firstIssuedAt, s.issuance.lastIssuedAt),
      meta: first
        ? c.issuance.exceptionMeta(first.account.name, closeExceptionReason(first, reasons), ex.length - 1)
        : c.issuance.noExceptions,
      link: ex.length > 0 ? { label: c.issuance.link(ex.length), onClick: () => onView("exceptions") } : undefined,
    },
    {
      id: "auto_charge",
      n: 2,
      title: c.steps.autoCharge,
      badge:
        autoPending > 0
          ? c.autoCharge.badgePending(autoPending)
          : paused
            ? c.autoCharge.badgePaused(paused.count)
            : c.autoCharge.badgeOk,
      tone: autoPending > 0 ? "warn" : paused ? "muted" : "ok",
      manual: paused
        ? {
            meta: c.autoCharge.metaPaused(paused.count),
            label: c.autoCharge.link(1),
            to: paused.invoice ? chargeDetailHref(paused.invoice.tenantId, paused.invoice.id) : undefined,
          }
        : undefined,
      line: c.autoCharge.line(s.autoCharge.charged, s.autoCharge.chargedCents),
      meta: c.autoCharge.meta(s.autoCharge.failed, s.autoCharge.requiresAction, s.autoCharge.processing),
      link: autoAttention > 0 ? { label: c.autoCharge.link(autoAttention), onClick: () => onView("exceptions") } : undefined,
    },
    {
      id: "manual",
      n: 3,
      title: c.steps.manual,
      badge: s.manual.open > 0 ? c.manual.badgePending(s.manual.open) : c.manual.badgeOk,
      tone: s.manual.open > 0 ? "warn" : "ok",
      line: c.manual.line(s.manual.open, s.manual.accounts.map((a) => a.name)),
      meta: c.manual.carry(s.carryOverOverdue.invoices, s.carryOverOverdue.accounts),
      link: s.carryOverOverdue.invoices > 0 ? { label: c.manual.link, onClick: () => onView("overdue") } : undefined,
    },
    {
      id: "invoicing",
      n: 4,
      title: c.steps.invoicing,
      badge:
        invAttention > 0
          ? c.invoicing.badgePending(invAttention)
          : byHand
            ? c.invoicing.badgeByHand(byHand.pending)
            : c.invoicing.badgeOk,
      tone: invAttention > 0 ? "warn" : byHand ? "muted" : "ok",
      manual: byHand
        ? {
            meta: `${opsExternalComplementCopy.toDo(byHand.pending)}${
              byHand.deadline ? c.invoicing.byHandDue(byHand.pending, byHand.deadline, byHand.deadline < todayMexicoCity()) : ""
            }`,
            label: opsExternalComplementCopy.view,
            onClick: byHandId ? () => onViewComplement(byHandId) : undefined,
          }
        : undefined,
      line: c.invoicing.line(inv.cash, inv.credit),
      meta: c.invoicing.meta(inv.attention, inv.repPending, inv.repDeadline),
      link:
        invAttention > 0
          ? { label: c.invoicing.link, onClick: () => onView("cfdi_attention") }
          : undefined,
    },
  ];
}

function ClosePanel({
  summary,
  isLoading,
  isError,
  periodKey,
  months,
  onPeriodChange,
  onView,
  onViewComplement,
}: {
  summary: PlatformArCloseSummary | undefined;
  isLoading: boolean;
  isError: boolean;
  periodKey: string;
  months: string[];
  onPeriodChange: (key: string) => void;
  onView: (v: PlatformArView) => void;
  onViewComplement: (id: string) => void;
}) {
  const selectId = useId();
  const steps = summary ? buildSteps(summary, onView, onViewComplement) : [];
  return (
    <section className="ops-panel" aria-labelledby="ops-close-title" data-testid="ops-collections-close">
      <div className="ops-collections-panel-head">
        <h2 id="ops-close-title" className="ops-collections-h2">
          {copy.close.title(periodKey)}
        </h2>
        <label htmlFor={selectId} className="ops-collections-month">
          <span className="ops-text-muted">{copy.close.monthLabel}</span>
          <select
            id={selectId}
            aria-label={copy.close.monthAria}
            className="ops-collections-month-select"
            value={periodKey}
            onChange={(e) => onPeriodChange(e.target.value)}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {formatPeriodLong(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {isError ? (
        <p className="ops-collections-step-line m-0 px-3.5 py-3">{copy.close.error}</p>
      ) : !summary ? (
        <p className="ops-collections-step-meta m-0 px-3.5 py-3">{isLoading ? copy.close.loading : ""}</p>
      ) : (
        <ol className="ops-collections-steps">
          {steps.map((step) => (
            <li key={step.id} data-testid={`ops-close-step-${step.id}`}>
              <div className="flex items-center gap-2">
                <span className="ops-font-mono ops-type-caption ops-text-muted">{step.n}</span>
                <span className="ops-collections-step-title">{step.title}</span>
                <OpsBadge tone={step.tone} status className="ml-auto">
                  {step.badge}
                </OpsBadge>
              </div>
              <p className="ops-collections-step-line m-0">{step.line}</p>
              {/* Solo falta lo hecho a mano: «Sin rechazos» o «Sin facturas por atender» confundiría. */}
              {step.manual && step.tone === "muted" ? null : (
                <p className="ops-collections-step-meta m-0">{step.meta}</p>
              )}
              {step.link ? (
                <button type="button" className="ops-collections-link" onClick={step.link.onClick}>
                  {step.link.label}
                </button>
              ) : null}
              {step.manual ? (
                <>
                  <p className="ops-collections-step-meta m-0">{step.manual.meta}</p>
                  {step.manual.to ? (
                    <Link to={step.manual.to} className="ops-collections-link">
                      {step.manual.label}
                    </Link>
                  ) : step.manual.onClick ? (
                    <button type="button" className="ops-collections-link" onClick={step.manual.onClick}>
                      {step.manual.label}
                    </button>
                  ) : null}
                </>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ── Antigüedad (C2) ─────────────────────────────────────────────────────────

const BUCKET_COLOR: Record<string, string> = {
  current: "var(--ops-fg)",
  d1_30: "var(--ops-warn)",
  d31_60: "var(--ops-danger)",
  d60_plus: "var(--ops-danger)",
};

/** Tramo vencido con saldo: el monto toma el color del tramo (ámbar 1–30, rojo después); en 0 queda en tinta. */
function bucketAmountTone(id: string, cents: number): string | undefined {
  if (cents <= 0 || id === "current") return undefined;
  return id === "d1_30" ? "var(--ops-warn)" : "var(--ops-danger)";
}

function AgingSection({ aging, isError }: { aging: PlatformArAging | undefined; isError: boolean }) {
  const total = aging?.totalOpenCents ?? 0;
  return (
    <section aria-labelledby="ops-aging-title" className="space-y-2" data-testid="ops-collections-aging">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="ops-aging-title" className="ops-collections-h2">
          {copy.aging.title}
        </h2>
        {aging ? <span className="ops-font-mono ops-type-caption ops-text">{copy.aging.total(total)}</span> : null}
      </div>
      {isError ? <p className="ops-type-caption ops-text-muted m-0">{copy.aging.error}</p> : null}
      {aging ? (
        <>
          <div className="ops-collections-aging-bar" aria-hidden>
            {total > 0
              ? aging.buckets
                  .filter((b) => b.cents > 0)
                  .map((b) => (
                    <div key={b.id} style={{ width: `${(b.cents / total) * 100}%`, background: BUCKET_COLOR[b.id] }} />
                  ))
              : null}
          </div>
          <ul className="ops-collections-aging-tiles" aria-label={copy.aging.aria}>
            {aging.buckets.map((b) => {
              const amountTone = bucketAmountTone(b.id, b.cents);
              return (
                <li key={b.id} className="ops-collections-aging-tile" data-ops-aging-bucket={b.id}>
                  <span className="ops-collections-aging-label">
                    <span className="ops-collections-aging-swatch" style={{ background: BUCKET_COLOR[b.id] }} aria-hidden />
                    {copy.aging.buckets[b.id]}
                  </span>
                  <span className="ops-collections-aging-amount" style={amountTone ? { color: amountTone } : undefined}>
                    {formatCollectionsCents(b.cents)}
                    {amountTone ? <span className="sr-only"> · {copy.aging.toneLabel}</span> : null}
                  </span>
                  <span className="ops-collections-aging-count">
                    {copy.aging.count(b.invoices, b.accounts, b.id !== "current")}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}

// ── Acciones por fila (C5) ──────────────────────────────────────────────────

function NoticeWaitCaption({ iso }: { iso: string }) {
  return (
    <span className="ops-type-caption ops-text-muted inline-block text-right leading-tight" data-testid="ops-notice-wait">
      <span className="block whitespace-nowrap">siguiente aviso:</span>
      <span className="block whitespace-nowrap">{formatCollectionsNoticeAt(iso)}</span>
    </span>
  );
}

function RowMenu({
  row,
  voidAction,
  canNotify,
  notifying,
  onVoid,
  onNotify,
  onReleasePause,
}: {
  row: PlatformCollectionRow;
  voidAction: ChargeAction | null;
  canNotify: boolean;
  notifying: boolean;
  onVoid: () => void;
  onNotify: () => void;
  /** Solo con la tarjeta en pausa por un depósito rechazado. */
  onReleasePause?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const voidReasonId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const portalHost = useOpsPortalContainer() ?? document.body;
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = 200;
      const height = menuRef.current?.offsetHeight ?? 160;
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      let top = rect.bottom + 4;
      if (top + height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - height - 4);
      }
      setPos({ top, left });
    };
    place();
    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const label = row.folio ?? formatPeriodLong(row.periodKey);
  return (
    <div className="ops-collections-menu">
      <OpsButton
        ref={triggerRef}
        variant="ghost"
        size="sm"
        aria-label={copy.more.aria(label)}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        ···
      </OpsButton>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              className="ops-collections-menu-list"
              style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto" }}
            >
              <Link role="menuitem" to={subscriptionHref(row)} onClick={() => setOpen(false)}>
                {copy.more.subscription}
              </Link>
              {row.account ? (
                <Link role="menuitem" to={`/platform/accounts/${row.account.id}`} onClick={() => setOpen(false)}>
                  {copy.more.account}
                </Link>
              ) : null}
              {canNotify ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={notifying || noticeWaitActive(row.collection.manualNoticeNextAllowedAt)}
                  onClick={() => {
                    setOpen(false);
                    onNotify();
                  }}
                >
                  {noticeWaitActive(row.collection.manualNoticeNextAllowedAt) && row.collection.manualNoticeNextAllowedAt
                    ? copy.notice.wait(row.collection.manualNoticeNextAllowedAt)
                    : copy.more.notify}
                </button>
              ) : null}
              {onReleasePause ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onReleasePause();
                  }}
                >
                  {opsExternalComplementCopy.cardPaused.release}
                </button>
              ) : null}
              {voidAction ? (
                <button
                  type="button"
                  role="menuitem"
                  data-tone={voidAction.blockedBy ? undefined : "danger"}
                  disabled={voidAction.blockedBy != null}
                  aria-describedby={voidAction.blockedBy ? voidReasonId : undefined}
                  onClick={() => {
                    setOpen(false);
                    onVoid();
                  }}
                >
                  {copy.more.void}
                </button>
              ) : null}
              {voidAction?.blockedBy ? (
                <p id={voidReasonId}>{chargeRowBlockText(voidAction.blockedBy)}</p>
              ) : null}
            </div>,
            portalHost,
          )
        : null}
    </div>
  );
}

function RowAction({
  row,
  actions,
  canMutate,
  issuing,
  notifying,
  onRegister,
  onCharge,
  onIssue,
  onNotice,
}: {
  row: PlatformCollectionRow;
  actions: readonly ChargeAction[];
  canMutate: boolean;
  issuing: boolean;
  notifying: boolean;
  onRegister: () => void;
  onCharge: () => void;
  onIssue: () => void;
  onNotice: () => void;
}) {
  const action = row.nextAction;
  const state = row.collection.state;
  const noticeAction = row.collection.noticeAction;
  const waiting = noticeWaitActive(row.collection.manualNoticeNextAllowedAt);
  const linkButton = (label: string) => (
    <OpsButton variant="outline" size="sm" asChild>
      <Link to={subscriptionHref(row)}>{label}</Link>
    </OpsButton>
  );
  if (!canMutate) return action || state ? linkButton(copy.viewSubscription) : null;
  if (state === "confirming") return null;
  const paused = isPausedByRejection(row.cardPause);
  // En pausa no se cobra a la tarjeta: tampoco se pide otra.
  if (!paused && (noticeAction === "request_new_card" || noticeAction === "resend_payment_link")) {
    if (waiting && row.collection.manualNoticeNextAllowedAt && !notifying) {
      return <NoticeWaitCaption iso={row.collection.manualNoticeNextAllowedAt} />;
    }
    const label =
      noticeAction === "request_new_card"
        ? copy.notice.request_new_card
        : copy.notice.resend_payment_link;
    return (
      <OpsButton variant="outline" size="sm" disabled={waiting || notifying} onClick={onNotice}>
        {notifying ? copy.notice.sending : label}
      </OpsButton>
    );
  }
  if (!action && !paused) return null;
  const register = findChargeAction(actions, "register_payment");
  const registerButton = register?.blockedBy ? (
    <span className="ops-type-caption ops-text-muted" data-testid="ops-pay-needs-account">
      {chargeBlockText("register_payment", register.blockedBy)}
    </span>
  ) : register ? (
    <OpsButton variant="outline" size="sm" onClick={onRegister}>
      {copy.actions.register_payment}
    </OpsButton>
  ) : null;
  if (paused) return registerButton;
  switch (action) {
    case "register_payment":
      return registerButton;
    case "charge_now":
      return findChargeAction(actions, "charge_card") ? (
        <OpsButton variant="outline" size="sm" onClick={onCharge}>
          {copy.actions.charge_now}
        </OpsButton>
      ) : (
        registerButton
      );
    case "issue":
      return !findChargeAction(actions, "issue") ? null : (
        <OpsButton variant="outline" size="sm" disabled={issuing} onClick={onIssue}>
          {issuing ? platformCopy.ar.actions.issueDraftSubmitting : copy.actions.issue}
        </OpsButton>
      );
    case "open_subscription_billing":
      return linkButton(
        row.collection.lastAttempt?.outcome === "requires_action"
          ? copy.actionsOpenBilling.requires_action
          : row.collection.lastAttempt?.outcome === "failed"
            ? copy.actionsOpenBilling.new_card
            : copy.actions.open_subscription_billing,
      );
    default:
      return null;
  }
}

// ── CSV para CFDI (4A: incluye folio) ──────────────────────────────────────

function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function exportCfdiCsv(periodKey: string, product: string | null, products: ProductResolver): Promise<number> {
  const rows: PlatformCollectionRow[] = [];
  for (let page = 1; ; page++) {
    const res = await platformCollectionsApi.list({ view: "all", periodKey, product, page, pageSize: 100 });
    rows.push(...res.data);
    if (page >= res.pagination.totalPages || res.data.length === 0) break;
  }
  const issued = rows.filter((r) => r.status === "open" || r.status === "paid");
  const money = (c: number) => (c / 100).toFixed(2);
  const lines = [
    copy.csv.headers.join(","),
    ...issued.map((r) =>
      [
        r.folio,
        r.account?.name ?? r.tenantName,
        products.name(r.productCode),
        r.periodKey,
        r.planCode,
        money(r.subtotalCents),
        money(r.taxCents),
        money(r.totalCents),
        r.status,
        toMexicoDayKey(r.issuedAt),
        toMexicoDayKey(r.dueDate),
        toMexicoDayKey(r.paidAt),
        r.lastPayment?.method,
        r.cfdi?.uuid ?? "",
        r.cfdi?.statusView ?? "",
        r.cfdi?.paymentMethodSat ?? "",
        "",
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  const blob = new Blob([UTF8_BOM, `${lines.join("\n")}\n`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = copy.csv.filename(periodKey);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return issued.length;
}

// ── Página ──────────────────────────────────────────────────────────────────

/**
 * Cobranza (pedido 2026-11-25-consola-hoy-y-cobranza · F2, artboard `Cobranza.dc.html`).
 * Cierre del mes en 3 pasos (C1) · antigüedad en 4 tramos del servidor (C2) · vistas con conteo (C3) ·
 * fila cuenta + producto + concepto + folio + «Cómo se cobra» (C4) · una acción + «···» (C5) ·
 * Agrupar por cuenta (C6). Datos: /platform/billing/ar{,/close-summary,/aging,/counts} con el alcance.
 */
export function PlatformCobranzaPage() {
  const { toast } = useToast();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const canChargeStripe = canMutate && isStripePublishableConfigured() && !stripeGatewayDown;
  const scopeCtx = useOpsProductScope();
  const scope = scopeCtx?.scope ?? null;
  const productList = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const products = useMemo<ProductResolver>(
    () => ({
      name: (code) => productList.find((p) => p.code === code)?.name ?? code,
      monogram: (code) => productList.find((p) => p.code === code)?.monogram ?? code.slice(0, 2),
    }),
    [productList],
  );

  const { searchParams, setSearchParams, setParam } = useOpsUrlFilterParams();
  const view = resolveCollectionsView(searchParams);
  const accountId = searchParams.get("account_id") || undefined;
  const tenantId = searchParams.get("tenant_id") || undefined;
  const periodParam = searchParams.get("period_key") || "";
  const periodFilter = isValidBillingPeriodKey(periodParam) ? periodParam : undefined;
  const folioQ = normalizeFolioQ(searchParams.get("q") || "") || undefined;
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const months = useMemo(() => closedMonths(new Date()), []);
  const [closeKey, setCloseKey] = useState<string>(months[0]!);
  const [grouped, setGrouped] = useState(() => Boolean(accountId));
  const [accountSearch, setAccountSearch] = useState("");
  const [folioDraft, setFolioDraft] = useState(folioQ ?? "");

  useEffect(() => {
    setFolioDraft(folioQ ?? "");
  }, [folioQ]);

  useEffect(() => {
    if (accountId) setGrouped(true);
  }, [accountId]);

  const list = usePlatformCollectionsList({
    view,
    page,
    pageSize: PAGE_SIZE,
    periodKey: periodFilter,
    tenantId,
    accountId,
    q: folioQ,
    product: scope,
  });
  const counts = usePlatformArCounts({ periodKey: periodFilter, tenantId, product: scope });
  const aging = usePlatformArAging(scope, tenantId ?? null);
  const close = usePlatformArCloseSummary(closeKey, scope);
  const accountDetail = usePlatformAccount(accountId ?? "", scope ?? undefined);
  const accountResults = usePlatformAccounts({
    search: accountSearch.trim() || undefined,
    sort: "name",
    limit: 25,
  });
  const accountItems = accountResults.data?.data ?? [];
  const selectedAccount =
    accountDetail.data ??
    accountItems.find((a) => a.id === accountId) ??
    null;
  const accountChipName =
    selectedAccount?.displayName ??
    list.data?.data.find((r) => r.account?.id === accountId)?.account?.name ??
    (accountId ? accountId.slice(0, 8) : null);
  const accountSubs = selectedAccount?.subscriptions ?? [];
  const subscriptionChipLabel = (() => {
    if (!tenantId) return null;
    const sub = accountSubs.find((s) => s.id === tenantId);
    if (sub) {
      return copy.filters.subscriptionOption(products.name(sub.productCode), sub.subdomain);
    }
    const row = list.data?.data.find((r) => r.tenantId === tenantId);
    if (row) return copy.filters.subscriptionOption(products.name(row.productCode), row.subdomain);
    return tenantId.slice(0, 8);
  })();
  const hasActiveFilters = Boolean(accountId || tenantId || periodFilter || folioQ);

  // F3: «Registrar pago» abre la hoja por cuenta (RP1) con el cobro de la fila preseleccionado.
  const [accountPayRow, setAccountPayRow] = useState<PlatformCollectionRow | null>(null);
  const [chargeRow, setChargeRow] = useState<PlatformCollectionRow | null>(null);
  const [noticingId, setNoticingId] = useState<string | null>(null);
  const [releaseRow, setReleaseRow] = useState<PlatformCollectionRow | null>(null);
  const [complementId, setComplementId] = useState<string | null>(null);
  const [voidRow, setVoidRow] = useState<PlatformCollectionRow | null>(null);
  const [cfdiRow, setCfdiRow] = useState<PlatformCollectionRow | null>(null);
  // D-10 (F3): la hoja de emisión pide cuenta y suscripción; "" = sin preselección.
  const [issueTenantId, setIssueTenantId] = useState<string | null>(null);
  const [issuePeriodKey, setIssuePeriodKey] = useState<string | null>(null);
  const [issueAfterVoid, setIssueAfterVoid] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const sendNotice = useSendSaasChargeNotice();

  const handleSendNotice = async (row: PlatformCollectionRow) => {
    setNoticingId(row.id);
    try {
      const result = await sendNotice.mutateAsync({ tenantId: row.tenantId, invoiceId: row.id });
      let billingEmail = result.billingEmail;
      if (!billingEmail && result.billingEmailPresent && row.account?.id) {
        try {
          const contacts = await platformAccountsApi.getContacts(row.account.id);
          billingEmail =
            contacts.contacts.find((c) => c.kind === "billing" && c.isPrimary)?.email ??
            contacts.contacts.find((c) => c.kind === "billing")?.email ??
            null;
        } catch {
          billingEmail = null;
        }
      }
      toast({
        title: chargeNoticeSentToast({ ...result, billingEmail }),
        variant: "success",
      });
    } catch (error) {
      const code = isApiError(error) ? error.code : undefined;
      if (code === "SAAS_CHARGE_NOTICE_NOT_NEEDED") {
        toast({ title: copy.notice.notNeeded, variant: "error" });
        void list.refetch();
      } else if (code === "SAAS_CHARGE_NOTICE_NO_RECIPIENTS") {
        toast({ title: copy.notice.noRecipients, variant: "error" });
      } else if (code === "SAAS_CHARGE_NOTICE_RATE_LIMIT") {
        toast({
          title:
            isApiError(error) &&
            (typeof error.details?.next_allowed_at === "string" ||
              typeof error.details?.manual_notice_next_allowed_at === "string")
              ? copy.notice.wait(
                  String(error.details.next_allowed_at ?? error.details.manual_notice_next_allowed_at),
                )
              : copy.notice.failed,
          variant: "error",
        });
        void list.refetch();
      } else {
        toast({ title: copy.notice.failed, variant: "error" });
      }
    } finally {
      setNoticingId(null);
    }
  };

  const issueDraft = useIssueSaasInvoiceDraft({
    onSuccess: () => {
      toast({ title: platformCopy.ar.actions.issueDraftSuccess, variant: "success" });
      setIssuingId(null);
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, platformCopy.ar.actions.issueDraftError),
        variant: "error",
      });
      setIssuingId(null);
    },
  });

  const setView = (next: PlatformArView) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("view", next);
      p.delete("status");
      p.delete("min_days_overdue");
      p.delete("page");
      return p;
    });
  };
  const setAccountFilter = (nextAccountId: string) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (nextAccountId) p.set("account_id", nextAccountId);
      else p.delete("account_id");
      p.delete("tenant_id");
      p.delete("page");
      return p;
    });
    setAccountSearch("");
  };
  const applyFolioQ = (raw: string) => {
    const next = normalizeFolioQ(raw);
    setFolioDraft(next);
    setParam("q", next || null);
  };
  const clearFilters = () => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.delete("account_id");
      p.delete("tenant_id");
      p.delete("period_key");
      p.delete("q");
      p.delete("page");
      return p;
    });
    setAccountSearch("");
    setFolioDraft("");
  };

  const rows = useMemo(() => list.data?.data ?? [], [list.data]);
  const pagination = list.data?.pagination;
  const paginationTotal = pagination?.total ?? 0;
  const paginationFrom =
    !pagination || paginationTotal === 0 ? 0 : (pagination.page - 1) * PAGE_SIZE + 1;
  const paginationTo = !pagination
    ? 0
    : Math.min(pagination.page * PAGE_SIZE, paginationTotal);
  const now = new Date();
  const countFor = (v: PlatformArView, c: PlatformArCounts | undefined): number | undefined => {
    if (!c) return undefined;
    return {
      to_collect: c.toCollect,
      overdue: c.overdue,
      exceptions: c.exceptions,
      cfdi_attention: c.cfdiAttention,
      paid: c.paid,
      all: c.all,
    }[v];
  };
  const viewCount = countFor(view, counts.data);
  const footerCents =
    !periodFilter && (view === "to_collect" || view === "overdue")
      ? (aging.data?.buckets ?? [])
          .filter((b) => view === "to_collect" || b.id !== "current")
          .reduce((s, b) => s + b.cents, 0)
      : null;

  const groups = useMemo(() => {
    if (!grouped) return null;
    const map = new Map<string, { name: string; rows: PlatformCollectionRow[] }>();
    for (const r of rows) {
      const id = r.account?.id ?? r.tenantId;
      const g = map.get(id) ?? { name: r.account?.name ?? r.tenantName, rows: [] };
      g.rows.push(r);
      map.set(id, g);
    }
    return [...map.entries()].map(([id, g]) => ({ id, ...g }));
  }, [grouped, rows]);

  const closeExceptions =
    view === "exceptions" && close.data && closeKey === close.data.periodKey ? close.data.issuance.exceptions : [];
  const scopedExceptions = tenantId ? closeExceptions.filter((e) => e.tenantId === tenantId) : closeExceptions;

  const handleExport = async () => {
    setExporting(true);
    try {
      const n = await exportCfdiCsv(closeKey, scope, products);
      toast({ title: copy.exportCsvDone(n), variant: "success" });
    } catch (error) {
      toast({
        title: copy.exportCsvError,
        description: error instanceof Error ? error.message : undefined,
        variant: "error",
      });
    } finally {
      setExporting(false);
    }
  };

  const renderRow = (row: PlatformCollectionRow) => {
    const tone = rowTone(row, now);
    const how = collectionCell(row, now);
    const due = dueNote(row, now);
    const external = opsExternalComplementCopy.externalCredit;
    const invoice = row.externalCreditInvoice
      ? { label: external.label, note: external.note, tone: "muted" as const }
      : saasCfdiColumnCell(row.cfdi, "console");
    const actions = chargeActions({
      status: row.status,
      canMutate,
      voidBlock: row.cfdi?.voidBlock,
      hasStampedInvoice: hasStampedInvoice(row.cfdi),
      hasAccount: Boolean(row.account),
      cardConfirming: row.collection.state === "confirming",
      canChargeCard: canChargeStripe && row.nextAction === "charge_now",
    });
    return (
      <tr key={row.id} data-testid="ops-collections-row">
        <td>
          <OpsTableStatus tone={tone} label={copy.rowStatus[tone as keyof typeof copy.rowStatus] ?? ""} />
        </td>
        <td>
          <div className="ops-table-primary">
            <span className="flex flex-wrap items-center gap-2">
              {/* Agrupado: la cuenta ya va en la cabecera del grupo; la fila solo dice el producto. */}
              {grouped ? null : row.account ? (
                <Link to={`/platform/accounts/${row.account.id}`} className="ops-table-primary-title no-underline hover:underline">
                  {row.account.name}
                </Link>
              ) : (
                <span className="ops-table-primary-title">{row.tenantName}</span>
              )}
              <OpsProductChip name={products.name(row.productCode)} monogram={products.monogram(row.productCode)} />
            </span>
            <span className="ops-table-primary-meta">{conceptLine(row)}</span>
          </div>
        </td>
        <td className="ops-font-mono ops-collections-folio">
          <Link to={chargeDetailHref(row.tenantId, row.id)} className="ops-text no-underline hover:underline">
            {row.folio ?? copy.viewCharge}
          </Link>
        </td>
        <td className="ops-font-mono tabular-nums text-right ops-collections-amount">{formatCollectionsCents(amountOf(row))}</td>
        <td>
          <span className="ops-font-mono ops-collections-date">{formatCollectionsDate(row.dueDate)}</span>
          {due.text ? (
            <span className="block ops-type-caption" style={{ color: TONE_COLOR[due.tone] }}>
              {due.text}
            </span>
          ) : null}
          <OpsChargeFlags invoice={row} />
        </td>
        <td className="ops-collections-how">
          <span className="ops-type-caption ops-text">{how.method}</span>
          <span className="block ops-type-caption" style={{ color: TONE_COLOR[how.tone] }}>
            {how.note}
          </span>
        </td>
        <td className="ops-collections-invoice">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 ops-type-caption text-left hover:underline"
            style={{ color: TONE_COLOR[invoice.tone] }}
            onClick={() => setCfdiRow(row)}
            data-testid="ops-collections-invoice"
          >
            <span
              aria-hidden
              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: TONE_COLOR[invoice.tone] }}
            />
            <span className="whitespace-nowrap">{invoice.label}</span>
          </button>
          {invoice.note ? (
            <span className="block break-words ops-type-caption ops-text-muted">{invoice.note}</span>
          ) : null}
          {row.cfdi?.paidBeforeInvoice ? (
            <span className="block ops-type-caption ops-text-muted">
              {SAAS_CFDI_PAID_BEFORE_INVOICE_LABEL}
            </span>
          ) : null}
        </td>
        <td className="ops-collections-actions">
          <RowAction
            row={row}
            actions={actions}
            canMutate={canMutate}
            issuing={issuingId === row.id && issueDraft.isPending}
            notifying={noticingId === row.id}
            onRegister={() => setAccountPayRow(row)}
            onCharge={() => setChargeRow(row)}
            onIssue={() => {
              setIssuingId(row.id);
              issueDraft.mutate({ tenantId: row.tenantId, invoiceId: row.id });
            }}
            onNotice={() => void handleSendNotice(row)}
          />
        </td>
        <td className="ops-collections-menu-col">
          <RowMenu
            row={row}
            voidAction={findChargeAction(actions, "void")}
            canNotify={canMutate && row.collection.noticeAction === "notify"}
            notifying={noticingId === row.id}
            onVoid={() => setVoidRow(row)}
            onNotify={() => void handleSendNotice(row)}
            onReleasePause={
              canMutate && isPausedByRejection(row.cardPause) ? () => setReleaseRow(row) : undefined
            }
          />
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-4" data-testid="platform-cobranza-page">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <h1 className="ops-type-h2 ops-text m-0">{copy.title}</h1>
          <p className="ops-type-body ops-text-muted m-0">{copy.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canMutate ? (
            <OpsButton
              variant="outline"
              onClick={() => {
                setIssueAfterVoid(false);
                setIssuePeriodKey(null);
                setIssueTenantId(tenantId ?? "");
              }}
            >
              {copy.issueManual}
            </OpsButton>
          ) : null}
          <OpsButton variant="ghost" asChild>
            <Link to="/platform/billing/emitter">{copy.emitterLink}</Link>
          </OpsButton>
          <OpsButton variant="ghost" disabled={exporting} onClick={() => void handleExport()}>
            {exporting ? copy.exportCsvBusy : copy.exportCsv}
          </OpsButton>
        </div>
      </header>

      {!canMutate ? <OpsAlert tone="notice" title={copy.readOnly} /> : null}

      <ClosePanel
        summary={close.data}
        isLoading={close.isLoading}
        isError={close.isError}
        periodKey={closeKey}
        months={months}
        onPeriodChange={setCloseKey}
        onView={setView}
        onViewComplement={setComplementId}
      />

      <AgingSection aging={aging.data} isError={aging.isError} />

      <div className="ops-collections-tabs">
        <div
          role="tablist"
          aria-label={copy.views.aria}
          className="flex flex-wrap gap-1.5"
          data-testid="ops-collections-views"
        >
          {PLATFORM_AR_VIEWS.map((v) => {
            const n = countFor(v, counts.data);
            return (
              <OpsButton
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                variant={view === v ? "solid" : "outline"}
                size="sm"
                data-view={v}
                onClick={() => setView(v)}
              >
                {copy.views.labels[v]}
                {n != null ? (
                  <span className="ops-font-mono tabular-nums ml-1.5 opacity-85">{n}</span>
                ) : null}
              </OpsButton>
            );
          })}
        </div>
        <span className="ops-collections-group-toggle">
          <OpsCheckbox
            label={copy.views.groupByAccount}
            checked={grouped}
            onChange={(e) => setGrouped(e.target.checked)}
          />
        </span>
      </div>

      <OpsListFilterBar
        role="search"
        aria-label={copy.filters.toolbarAria}
        data-testid="ops-collections-filters"
        chips={
          hasActiveFilters ? (
            <>
              {accountId && accountChipName ? (
                <OpsFilterChip
                  label={copy.filters.accountChip(accountChipName)}
                  clearAriaLabel={copy.filters.clearAccount}
                  onClear={() => setAccountFilter("")}
                />
              ) : null}
              {tenantId ? (
                <OpsFilterChip
                  label={
                    subscriptionChipLabel
                      ? copy.filters.subscriptionChip(subscriptionChipLabel)
                      : copy.filters.tenantLegacy
                  }
                  clearAriaLabel={copy.filters.clearSubscription}
                  onClear={() => setParam("tenant_id", null)}
                />
              ) : null}
              {periodFilter ? (
                <OpsFilterChip
                  label={copy.filters.periodChip(periodFilter)}
                  clearAriaLabel={copy.filters.clearPeriod}
                  onClear={() => setParam("period_key", null)}
                />
              ) : null}
              {folioQ ? (
                <OpsFilterChip
                  label={copy.filters.folioChip(folioQ)}
                  clearAriaLabel={copy.filters.clearFolio}
                  onClear={() => {
                    setFolioDraft("");
                    setParam("q", null);
                  }}
                />
              ) : null}
              <OpsButton type="button" variant="ghost" size="sm" onClick={clearFilters}>
                {copy.filters.clearAll}
              </OpsButton>
            </>
          ) : null
        }
      >
        <div className="min-w-[12rem] flex-1 space-y-1">
          <OpsLabel id="ops-collections-account-label" htmlFor="ops-collections-account-search">
            {copy.filters.accountSearch}
          </OpsLabel>
          <OpsInput
            id="ops-collections-account-search"
            placeholder={copy.filters.accountSearchPlaceholder}
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            autoComplete="off"
          />
          <OpsSelect
            value={accountId ?? ACCOUNT_NONE}
            onValueChange={(v) => setAccountFilter(v === ACCOUNT_NONE ? "" : v)}
          >
            <OpsSelectTrigger
              id="ops-collections-account"
              aria-labelledby="ops-collections-account-label"
            >
              <OpsSelectValue
                placeholder={
                  accountResults.isLoading
                    ? copy.filters.accountLoading
                    : accountItems.length || accountId
                      ? copy.filters.accountPlaceholder
                      : copy.filters.accountEmpty
                }
              />
            </OpsSelectTrigger>
            <OpsSelectContent>
              <OpsSelectItem value={ACCOUNT_NONE}>{copy.filters.accountPlaceholder}</OpsSelectItem>
              {accountId && !accountItems.some((a) => a.id === accountId) && accountChipName ? (
                <OpsSelectItem value={accountId}>
                  {copy.filters.accountOption(accountChipName, selectedAccount?.rfc ?? null)}
                </OpsSelectItem>
              ) : null}
              {accountItems.map((a) => (
                <OpsSelectItem key={a.id} value={a.id}>
                  {copy.filters.accountOption(a.displayName, a.rfc)}
                </OpsSelectItem>
              ))}
            </OpsSelectContent>
          </OpsSelect>
        </div>
        {accountId && accountSubs.length > 1 ? (
          <div className="w-[12.5rem] space-y-1">
            <OpsLabel id="ops-collections-subscription-label" htmlFor="ops-collections-subscription">
              {copy.filters.subscription}
            </OpsLabel>
            <OpsSelect
              value={tenantId ?? SUB_NONE}
              onValueChange={(v) => setParam("tenant_id", v === SUB_NONE ? null : v)}
            >
              <OpsSelectTrigger
                id="ops-collections-subscription"
                aria-labelledby="ops-collections-subscription-label"
              >
                <OpsSelectValue placeholder={copy.filters.subscriptionPlaceholder} />
              </OpsSelectTrigger>
              <OpsSelectContent>
                <OpsSelectItem value={SUB_NONE}>{copy.filters.subscriptionPlaceholder}</OpsSelectItem>
                {accountSubs.map((sub) => (
                  <OpsSelectItem key={sub.id} value={sub.id}>
                    {copy.filters.subscriptionOption(products.name(sub.productCode), sub.subdomain)}
                  </OpsSelectItem>
                ))}
              </OpsSelectContent>
            </OpsSelect>
          </div>
        ) : null}
        <div className="w-[11rem] space-y-1">
          <OpsLabel id="ops-collections-period-label" htmlFor="ops-collections-period">
            {copy.filters.period}
          </OpsLabel>
          <OpsSelect
            value={periodFilter ?? PERIOD_NONE}
            onValueChange={(v) => setParam("period_key", v === PERIOD_NONE ? null : v)}
          >
            <OpsSelectTrigger
              id="ops-collections-period"
              aria-labelledby="ops-collections-period-label"
            >
              <OpsSelectValue placeholder={copy.filters.periodAll} />
            </OpsSelectTrigger>
            <OpsSelectContent>
              <OpsSelectItem value={PERIOD_NONE}>{copy.filters.periodAll}</OpsSelectItem>
              {months.map((key) => (
                <OpsSelectItem key={key} value={key}>
                  {formatPeriodLong(key)}
                </OpsSelectItem>
              ))}
            </OpsSelectContent>
          </OpsSelect>
        </div>
        <div className="min-w-[12rem] space-y-1">
          <OpsLabel htmlFor="ops-collections-folio">{copy.filters.folio}</OpsLabel>
          <div className="flex gap-1.5">
            <OpsInput
              id="ops-collections-folio"
              mono
              placeholder={copy.filters.folioPlaceholder}
              value={folioDraft}
              maxLength={FOLIO_Q_MAX}
              onChange={(e) => setFolioDraft(e.target.value.toUpperCase())}
              onBlur={() => applyFolioQ(folioDraft)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyFolioQ(folioDraft);
                }
              }}
            />
            <OpsButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applyFolioQ(folioDraft)}
            >
              {copy.filters.applyFolio}
            </OpsButton>
          </div>
        </div>
      </OpsListFilterBar>

      {scopedExceptions.length > 0 ? (
        <section className="ops-panel" aria-labelledby="ops-close-exceptions" data-testid="ops-collections-close-exceptions">
          <div className="ops-collections-panel-head">
            <h3 id="ops-close-exceptions" className="ops-collections-step-title m-0">
              {copy.exceptions.title(closeKey)}
            </h3>
          </div>
          <ul className="m-0 list-none p-0">
            {scopedExceptions.map((e) => (
              <li key={e.tenantId} className="ops-collections-exception">
                <div className="ops-table-primary">
                  <span className="flex flex-wrap items-center gap-2">
                    <Link to={`/platform/accounts/${e.account.id}`} className="ops-table-primary-title no-underline hover:underline">
                      {e.account.name}
                    </Link>
                    <OpsProductChip name={products.name(e.productCode)} monogram={products.monogram(e.productCode)} />
                  </span>
                  <span className="ops-table-primary-meta">
                    {closeExceptionReason(e, platformCopy.ar.skipReasons as Record<string, string>)}
                  </span>
                </div>
                {canMutate ? (
                  <OpsButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIssueAfterVoid(false);
                      setIssuePeriodKey(null);
                      setIssueTenantId(e.tenantId);
                    }}
                  >
                    {copy.issueManual}
                  </OpsButton>
                ) : (
                  <OpsButton variant="outline" size="sm" asChild>
                    <Link to={subscriptionHref({ account: e.account, tenantId: e.tenantId })}>{copy.viewSubscription}</Link>
                  </OpsButton>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {list.isLoading ? (
        <OpsTableSkeleton />
      ) : list.isError ? (
        <div className="ops-panel">
          <OpsEmptyState
            variant="error"
            className="ops-collections-empty-body"
            title={copy.error.title}
            description={copy.error.description}
            action={
              <OpsButton variant="outline" size="sm" onClick={() => void list.refetch()}>
                {copy.error.retry}
              </OpsButton>
            }
          />
        </div>
      ) : rows.length === 0 ? (
        scopedExceptions.length > 0 ? null : (
          <div className="ops-panel">
            <OpsEmptyState
              className="ops-collections-empty-body"
              title={hasActiveFilters ? copy.emptyFiltered.title : copy.empty[view].title}
              description={
                hasActiveFilters ? copy.emptyFiltered.description : copy.empty[view].description
              }
              action={
                hasActiveFilters ? (
                  <OpsButton variant="outline" size="sm" onClick={clearFilters}>
                    {copy.emptyFiltered.clear}
                  </OpsButton>
                ) : undefined
              }
            />
          </div>
        )
      ) : (
        <>
          {scopedExceptions.length > 0 ? (
            <h3 className="ops-collections-step-title m-0">{copy.exceptions.autoTitle}</h3>
          ) : null}
          {/* `relative`: los `sr-only` (position:absolute) de las cabeceras no escapan del scroll horizontal. */}
          <div className="ops-table-wrap relative overflow-x-auto" style={{ background: "var(--ops-surface)" }}>
            <table className="ops-table w-full ops-collections-table" data-testid="ops-collections-table">
              <thead>
                <tr>
                  <th style={{ width: 28 }}>
                    <span className="sr-only">{copy.columns.status}</span>
                  </th>
                  <th className="text-left">{copy.columns.account}</th>
                  <th className="text-left">{copy.columns.folio}</th>
                  <th className="text-right">{copy.columns.amount}</th>
                  <th className="text-left">{copy.columns.due}</th>
                  <th className="text-left ops-collections-how">{copy.columns.how}</th>
                  <th className="text-left ops-collections-invoice">{copy.columns.invoice}</th>
                  <th className="text-right">
                    <span className="sr-only">{copy.columns.action}</span>
                  </th>
                  <th className="ops-collections-menu-col">
                    <span className="sr-only">{copy.columns.more}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups
                  ? groups.map((g) => (
                      <GroupRows key={g.id} name={g.name} rows={g.rows} render={renderRow} />
                    ))
                  : rows.map(renderRow)}
              </tbody>
            </table>
          </div>
          <p className="ops-type-caption ops-text-muted m-0" data-testid="ops-collections-footer">
            {copy.footer(viewCount ?? rows.length, view, footerCents, canMutate && view !== "paid")}
          </p>
        </>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-2 ops-type-caption ops-text-muted">
          <span>{copy.paginationRange(paginationFrom, paginationTo, paginationTotal)}</span>
          <div className="flex gap-1.5">
            <OpsButton
              size="sm"
              variant="outline"
              disabled={pagination.page <= 1}
              onClick={() => setParam("page", String(pagination.page - 1))}
            >
              {copy.prev}
            </OpsButton>
            <OpsButton
              size="sm"
              variant="outline"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setParam("page", String(pagination.page + 1))}
            >
              {copy.next}
            </OpsButton>
          </div>
        </div>
      ) : null}

      {canMutate && issueTenantId != null ? (
        <OpsIssueSaasInvoiceSheet
          tenantId={issueTenantId || null}
          open
          onOpenChange={(o) => {
            if (!o) {
              setIssueTenantId(null);
              setIssuePeriodKey(null);
              setIssueAfterVoid(false);
            }
          }}
          defaultPeriodKey={issuePeriodKey ?? closeKey}
          afterVoid={issueAfterVoid}
        />
      ) : null}
      <OpsRegisterPaymentSheet
        accountId={accountPayRow?.account?.id ?? null}
        accountLabel={accountPayRow?.account?.name}
        invoiceIds={accountPayRow ? [accountPayRow.id] : null}
        open={!!accountPayRow}
        onOpenChange={(o) => {
          if (!o) setAccountPayRow(null);
        }}
      />
      <OpsExternalComplementSheet
        complementId={complementId}
        onClose={() => setComplementId(null)}
        canMutate={canMutate}
      />
      {releaseRow ? (
        <OpsReleaseCardPauseSheet
          open
          onOpenChange={(o) => {
            if (!o) setReleaseRow(null);
          }}
          tenantId={releaseRow.tenantId}
          invoiceId={releaseRow.id}
          folio={releaseRow.folio ?? formatPeriodLong(releaseRow.periodKey)}
          accountName={releaseRow.account?.name ?? releaseRow.tenantName}
          totalCents={releaseRow.totalCents}
          productCode={releaseRow.productCode}
        />
      ) : null}
      <OpsChargeSaasInvoiceStripeSheet
        invoice={chargeRow}
        open={!!chargeRow}
        onOpenChange={(o) => {
          if (!o) setChargeRow(null);
        }}
        onGatewayUnavailable={() => setStripeGatewayDown(true)}
      />
      <OpsVoidSaasInvoiceSheet
        invoice={voidRow}
        folio={voidRow?.folio ?? null}
        accountLabel={voidRow?.account?.name ?? voidRow?.tenantName ?? null}
        open={!!voidRow}
        onOpenChange={(o) => {
          if (!o) setVoidRow(null);
        }}
        onVoided={(result: OpsVoidSaasInvoiceSuccess) => {
          if (!result.followThroughReissue) return;
          setIssueTenantId(result.tenantId);
          setIssuePeriodKey(result.periodKey);
          setIssueAfterVoid(true);
        }}
        onOpenInvoice={() => setCfdiRow(voidRow)}
      />
      <OpsSaasCfdiSheet
        tenantId={cfdiRow?.tenantId ?? null}
        invoiceId={cfdiRow?.id ?? null}
        accountId={cfdiRow?.account?.id ?? null}
        folio={cfdiRow?.folio ?? null}
        open={!!cfdiRow}
        onOpenChange={(o) => {
          if (!o) setCfdiRow(null);
        }}
      />
    </div>
  );
}

function GroupRows({
  name,
  rows,
  render,
}: {
  name: string;
  rows: PlatformCollectionRow[];
  render: (row: PlatformCollectionRow) => ReactElement;
}) {
  const total = rows.reduce((s, r) => s + amountOf(r), 0);
  return (
    <>
      <tr className="ops-collections-group" data-testid="ops-collections-group">
        <td />
        <td colSpan={8}>
          <span className="font-medium ops-text">{name}</span>{" "}
          <span className="ops-font-mono ops-type-caption ops-text-muted">{copy.group.summary(rows.length, total)}</span>
        </td>
      </tr>
      {rows.map(render)}
    </>
  );
}
