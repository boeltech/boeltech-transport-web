import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useTabParam } from "@shared/hooks";
import { saasCfdiAttentionText } from "@shared/saas-cfdi";
import { formatDate, formatDateTime } from "@shared/utils/dateUtils";
import { isPlatformOwner } from "../../domain/entities";
import type { PlatformAccountDetail } from "../../domain/accounts";
import type {
  PlatformAccountCfdiAttentionItem,
  PlatformAccountCfdiSummary,
} from "../../domain/saasCfdi";
import {
  usePlatformAccount,
  usePlatformAccountContacts,
} from "../../application/hooks/usePlatformAccounts";
import { usePlatformModules } from "../../application/hooks/usePlatformBilling";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { getLifecycleStageLabel } from "../config/platformLifecycleConfig";
import { getAuditActionLabel } from "../utils/platformAuditFormatters";
import { formatBillingPriceCents } from "../utils/platformBillingFormatters";
import { opsCopy } from "./opsCopy";
import { opsFichasCopy } from "./opsFichasCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { healthScoreTone, lifecycleStageSealTone } from "./opsStatusTones";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { useOpsTopbarTrail } from "./OpsTopbarTrail";
import { OpsAccountSaasInvoicesPanel } from "./OpsAccountSaasInvoicesPanel";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { OpsFiscalReceiverSheet } from "./OpsFiscalReceiverSheet";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsSubscriptionCard } from "./OpsSubscriptionCard";
import { OpsTenantActivityPanel } from "./OpsTenantActivityPanel";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsKpiStrip, type OpsKpiCell } from "./patterns/OpsKpiStrip";
import { OpsSectionRule } from "./patterns/OpsSectionRule";
import { OpsAlert } from "./ui/OpsAlert";
import { OpsButton } from "./ui/OpsButton";
import { OpsLifecycleSeal } from "./ui/OpsLifecycleSeal";
import { OpsPanel } from "./ui/OpsPanel";
import { OpsProductChip } from "./ui/OpsProductChip";
import { OpsTableStatus } from "./ui/OpsTable";

const TABS = ["resumen", "suscripciones", "cobranza", "contactos", "auditoria"] as const;
type AccountTab = (typeof TABS)[number];

const DAY_MS = 86_400_000;

function daysUntil(iso: string, now: number): number {
  return Math.ceil((new Date(iso).getTime() - now) / DAY_MS);
}

/**
 * Ficha de cuenta (PLT-0001 F3 · X10, X11): cabecera, KPIs de cuenta y tabs
 * Resumen · Suscripciones · Cobranza · Contactos y acceso · Auditoría.
 */
export function PlatformAccountPage() {
  const { accountId = "" } = useParams();
  const location = useLocation();
  const copy = opsFichasCopy.account;
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const scopeCtx = useOpsProductScope();
  const products = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const scopeCode = scopeCtx?.scope ?? undefined;
  const { data: account, isLoading, isError, refetch } = usePlatformAccount(accountId, scopeCode);
  const { activeTab, setActiveTab } = useTabParam(TABS, "resumen");
  const contactsQuery = usePlatformAccountContacts(accountId, activeTab === "contactos");
  const { data: modules = [] } = usePlatformModules();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [complementId, setComplementId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    if (location.hash !== "#facturas-saas") return;
    setActiveTab("resumen");
    const t = window.setTimeout(() => {
      document.getElementById("facturas-saas")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [location.hash, accountId, setActiveTab, account?.id]);

  const moduleName = useMemo(() => {
    const map = new Map(modules.map((m) => [m.code, m.name]));
    return (code: string) => map.get(code) ?? code;
  }, [modules]);
  const product = (code: string) =>
    products.find((p) => p.code === code) ?? { code, name: code, monogram: code.slice(0, 2), usageUnits: [] };
  // F-V5-1: miga «Cuentas / {cuenta}» en la topbar (reemplaza «← Cuentas»).
  useOpsTopbarTrail(
    account
      ? [{ label: copy.back, href: "/platform/tenants" }, { label: account.displayName }]
      : null,
  );

  if (isError || (!isLoading && !account)) {
    return (
      <div className="space-y-3" data-testid="platform-account-page">
        <Link to="/platform/tenants" className="ops-type-caption ops-text-accent">
          ← {copy.back}
        </Link>
        <OpsEmptyState
          variant={isError ? "error" : "empty"}
          title={isError ? copy.loadError : copy.notFound}
          action={
            isError ? (
              <OpsButton variant="ghost" size="sm" onClick={() => void refetch()}>
                {copy.retry}
              </OpsButton>
            ) : undefined
          }
        />
      </div>
    );
  }
  if (isLoading || !account) {
    return (
      <div data-testid="platform-account-page">
        <OpsEmptyState variant="loading" title="Cargando…" panel />
      </div>
    );
  }

  const subs = account.subscriptions;
  const payTarget = subs.find((s) =>
    account.kpis.balanceBySubscription.some((b) => b.subscriptionId === s.id && b.openCents > 0),
  );
  const complements = account.externalComplements;
  const nextComplement = complements?.items[0];
  const pausedCharges = account.cardPauses?.count ?? 0;
  const kpiCells = buildKpis(account, product, nowMs);

  return (
    <div data-testid="platform-account-page" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="ops-type-h2 ops-text m-0">{account.displayName}</h1>
            {account.stage ? (
              <OpsLifecycleSeal tone={lifecycleStageSealTone(account.stage)}>
                {getLifecycleStageLabel(account.stage)}
              </OpsLifecycleSeal>
            ) : null}
          </div>
          <p className="ops-font-mono ops-type-caption ops-text-muted m-0" data-testid="platform-account-meta">
            {copy.meta({
              rfc: account.rfc,
              idShort: account.id.slice(0, 8),
              since: account.createdAt ? formatDate(account.createdAt) : null,
              subs: subs.length,
            })}
          </p>
        </div>
        {canMutate && payTarget ? (
          <OpsButton variant="primary" onClick={() => setPaymentOpen(true)}>
            {copy.registerPayment}
          </OpsButton>
        ) : null}
      </div>

      {!canMutate ? <OpsAlert tone="notice">{opsCopy.tenants.readOnly}</OpsAlert> : null}
      <BalanceAlert account={account} nowMs={nowMs} />
      <CfdiAttentionBanner
        summary={account.cfdiSummary}
        canMutate={canMutate}
        onCompleteReceiver={() => setFiscalOpen(true)}
      />

      <OpsKpiStrip aria-label={copy.kpi.aria} cells={kpiCells} />

      <div className="ops-border flex flex-wrap border-b" role="tablist" aria-label={copy.tabsAria}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            className="ops-tab"
            data-active={activeTab === t}
            aria-selected={activeTab === t}
            onClick={() => setActiveTab(t as AccountTab)}
          >
            {copy.tabs[t]}
          </button>
        ))}
      </div>

      {activeTab === "resumen" || activeTab === "suscripciones" ? (
        <>
          <OpsSectionRule label={copy.sectionSubscriptions} meta={copy.sectionSubscriptionsMeta(subs.length)} />
          {/* Artboard: repeat(auto-fit, minmax(360px, 1fr)) — una tarjeta sola ocupa el ancho. */}
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr))]">
            {subs.map((s) => (
              <OpsSubscriptionCard
                key={s.id}
                accountId={account.id}
                subscription={s}
                productName={product(s.productCode).name}
                productMonogram={product(s.productCode).monogram}
                moduleName={moduleName}
                canMutate={canMutate}
              />
            ))}
          </div>
        </>
      ) : null}

      {activeTab === "resumen" ? (
        <div className="space-y-3">
        <OpsPanel aria-labelledby="ops-account-fiscal-title" data-testid="ops-account-fiscal">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b ops-border px-3.5 py-3">
            <h2 id="ops-account-fiscal-title" className="ops-type-h3 ops-text m-0">
              A quién facturamos
            </h2>
            {canMutate ? (
              <OpsButton variant="outline" size="sm" onClick={() => setFiscalOpen(true)}>
                {account.fiscalReceiver?.complete ? "Editar datos" : "Completar datos"}
              </OpsButton>
            ) : null}
          </div>
          <div className="space-y-1 px-3.5 py-3 ops-type-caption">
            {account.fiscalReceiver ? (
              <>
                <p className="m-0">
                  {[account.fiscalReceiver.legalName, account.fiscalReceiver.rfc]
                    .filter(Boolean)
                    .join(" · ") || "Sin razón social / RFC"}
                </p>
                <p className="m-0 ops-text-muted">
                  {[
                    account.fiscalReceiver.postalCode
                      ? `CP ${account.fiscalReceiver.postalCode}`
                      : null,
                    account.fiscalReceiver.taxRegime
                      ? `Régimen ${account.fiscalReceiver.taxRegime}`
                      : "Falta régimen",
                    account.fiscalReceiver.billingEmail,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {!account.fiscalReceiver.complete ? (
                  <p className="m-0 text-[var(--ops-warn)]">
                    Incompleto
                    {account.fiscalReceiver.missing.length
                      ? `: falta ${account.fiscalReceiver.missing.join(", ")}`
                      : ""}
                  </p>
                ) : null}
                {account.cfdiSummary ? (
                  <p className="m-0 ops-text-muted">
                    {account.cfdiSummary.stampedYear} timbradas este año
                    {cfdiSubtitleBits(account.cfdiSummary)}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="m-0 ops-text-muted">Sin datos fiscales del receptor.</p>
            )}
          </div>
        </OpsPanel>
        <OpsAccountSaasInvoicesPanel accountId={account.id} />
        <div className="grid gap-3 md:grid-cols-2">
          <OpsPanel aria-labelledby="ops-account-actions-title" data-testid="ops-account-required-actions">
            <div className="border-b ops-border px-3.5 py-3">
              <h2 id="ops-account-actions-title" className="ops-type-h3 ops-text m-0">
                {copy.requiresAction}
              </h2>
            </div>
            {account.requiresAction.length === 0 &&
            !hasCfdiAttention(account.cfdiSummary) &&
            !complements?.open &&
            pausedCharges === 0 ? (
              <p className="ops-type-caption ops-text-muted px-3.5 py-3 m-0">{copy.requiresActionEmpty}</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {complements?.open ? (
                  <li className="ops-audit-line items-center">
                    <OpsTableStatus
                      tone={complements.overdue > 0 ? "danger" : "neutral"}
                      label={opsExternalComplementCopy.status[complements.overdue > 0 ? "overdue" : "pending"]}
                    />
                    <span className="ops-type-caption ops-text flex-1">
                      {opsExternalComplementCopy.toDo(complements.open)}
                    </span>
                    {nextComplement ? (
                      // Con varios, el que vence antes.
                      <button
                        type="button"
                        className="ops-type-caption ops-text-accent ops-ring-accent shrink-0"
                        onClick={() => setComplementId(nextComplement.id)}
                      >
                        {opsExternalComplementCopy.view}
                      </button>
                    ) : null}
                  </li>
                ) : null}
                {pausedCharges > 0 ? (
                  <li className="ops-audit-line items-center">
                    <OpsTableStatus tone="neutral" label={opsExternalComplementCopy.cardPaused.badge} />
                    <span className="ops-type-caption ops-text flex-1">
                      {opsExternalComplementCopy.cardPaused.charges(pausedCharges)}
                    </span>
                    <Link
                      to={`/platform/billing/ar?view=to_collect&account_id=${account.id}`}
                      className="ops-type-caption ops-text-accent shrink-0"
                    >
                      Ver en Cobranza
                    </Link>
                  </li>
                ) : null}
                {(account.cfdiSummary?.items ?? []).map((item) => (
                  <li key={item.cfdiId} className="ops-audit-line items-center">
                    <OpsTableStatus tone="warn" label="Atención" />
                    <span className="ops-type-caption ops-text flex-1">
                      {cfdiAttentionLine(item)}
                    </span>
                    {item.reason === "waiting_receiver" && canMutate ? (
                      <OpsButton variant="ghost" size="sm" onClick={() => setFiscalOpen(true)}>
                        Completar datos
                      </OpsButton>
                    ) : item.reason !== "waiting_receiver" ? (
                      <Link
                        to={`/platform/billing/ar?view=cfdi_attention&tenant_id=${item.tenantId}`}
                        className="ops-type-caption ops-text-accent shrink-0"
                      >
                        Ver en Cobranza
                      </Link>
                    ) : null}
                  </li>
                ))}
                {account.requiresAction.map((a, i) => {
                  const pct = a.included ? Math.round(((a.used ?? 0) / a.included) * 100) : null;
                  const p = product(a.productCode);
                  return (
                    <li key={`${a.code}-${a.subscriptionId}-${i}`} className="ops-audit-line items-center">
                      <OpsTableStatus tone={a.tone} label={a.tone === "danger" ? "Urgente" : "Atención"} />
                      <span className="ops-type-caption ops-text flex-1">
                        {copy.actions[a.code](
                          a.amountCents != null ? formatBillingPriceCents(a.amountCents) : null,
                          a.at ? formatDate(a.at) : null,
                          pct,
                        )}
                      </span>
                      <OpsProductChip name={p.name} monogram={p.monogram} />
                    </li>
                  );
                })}
              </ul>
            )}
          </OpsPanel>
          <OpsPanel aria-labelledby="ops-account-activity-title" data-testid="ops-account-recent-activity">
            <div className="flex items-center justify-between border-b ops-border px-3.5 py-3">
              <h2 id="ops-account-activity-title" className="ops-type-h3 ops-text m-0">
                {copy.recentActivity}
              </h2>
              <button
                type="button"
                className="ops-type-caption ops-text-muted ops-ring-accent"
                onClick={() => setActiveTab("auditoria")}
              >
                {copy.seeAudit}
              </button>
            </div>
            {account.recentActivity.length === 0 ? (
              <p className="ops-type-caption ops-text-muted px-3.5 py-3 m-0">{copy.recentActivityEmpty}</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {account.recentActivity.map((a, i) => {
                  const p = product(a.productCode);
                  return (
                    <li key={`${a.at}-${i}`} className="ops-audit-line items-center">
                      <span className="ops-audit-time">{formatDateTime(a.at)}</span>
                      <span className="ops-audit-actor">
                        {a.actor.email ? a.actor.email.split("@")[0] : copy.system}
                      </span>
                      <span className="ops-audit-verb flex-1">{getAuditActionLabel(a.action)}</span>
                      <OpsProductChip name={p.name} monogram={p.monogram} />
                    </li>
                  );
                })}
              </ul>
            )}
          </OpsPanel>
        </div>
        </div>
      ) : null}

      {activeTab === "cobranza" ? (
        <div className="space-y-4">
          <p className="ops-type-caption ops-text-muted m-0">{copy.cobranzaHint}</p>
          {subs.map((s) => (
            <section key={s.id} className="space-y-2">
              <OpsSectionRule label={product(s.productCode).name} meta={s.subdomain} />
              <OpsTenantSaasArPanel
                tenantId={s.id}
                accountId={account.id}
                canMutate={canMutate}
              />
            </section>
          ))}
        </div>
      ) : null}

      {activeTab === "contactos" ? (
        <ContactsTab accountId={account.id} query={contactsQuery} product={product} />
      ) : null}

      {activeTab === "auditoria" ? (
        <div className="space-y-4">
          {subs.map((s) => (
            <section key={s.id} className="space-y-2">
              <OpsSectionRule label={product(s.productCode).name} meta={s.subdomain} />
              <OpsTenantActivityPanel tenantId={s.id} />
            </section>
          ))}
        </div>
      ) : null}

      {payTarget || paymentOpen ? (
        // Al registrar se acaba el saldo, y la hoja aún dice qué sigue. F3 (RP1): desde la ficha de cuenta, el pago cubre los cobros abiertos de todas sus suscripciones.
        <OpsRegisterPaymentSheet
          accountId={account.id}
          accountLabel={account.displayName}
          open={paymentOpen}
          onOpenChange={setPaymentOpen}
        />
      ) : null}
      <OpsExternalComplementSheet
        complementId={complementId}
        onClose={() => setComplementId(null)}
        canMutate={canMutate}
      />
      <OpsFiscalReceiverSheet
        accountId={account.id}
        open={fiscalOpen}
        onOpenChange={setFiscalOpen}
      />
    </div>
  );
}

function hasCfdiAttention(summary: PlatformAccountCfdiSummary | null | undefined): boolean {
  if (!summary) return false;
  return summary.waitingReceiver > 0 || summary.inReview > 0 || summary.items.length > 0;
}

function cfdiSubtitleBits(summary: PlatformAccountCfdiSummary): string {
  const bits: string[] = [];
  if (summary.waitingReceiver > 0) {
    bits.push(
      `${summary.waitingReceiver} esperando datos`,
    );
  }
  if (summary.inReview > 0) {
    bits.push(
      `${summary.inReview} en revisión`,
    );
  }
  const pending = summary.repPending + summary.creditNoteRetry + summary.originalCheck;
  if (pending > 0) bits.push(`${pending} por timbrar`);
  if (summary.chargePending > 0) bits.push(`${summary.chargePending} en espera de un cobro`);
  if (summary.cancelWaiting > 0) {
    bits.push(
      summary.cancelWaiting === 1
        ? "1 cancelación en proceso"
        : `${summary.cancelWaiting} cancelaciones en proceso`,
    );
  }
  return bits.length ? ` · ${bits.join(" · ")}` : "";
}

function cfdiAttentionLine(item: PlatformAccountCfdiAttentionItem): string {
  return saasCfdiAttentionText({
    documentKind: item.kind,
    chargeFolio: item.chargeFolio,
    reason:
      item.reason === "rep_pending"
        ? "pending"
        : item.reason === "credit_note_retry"
          ? "retrying"
          : item.reason,
    holdReason: item.holdReason,
    error: { kind: item.lastErrorKind, code: item.lastErrorCode },
  });
}

function CfdiAttentionBanner({
  summary,
  canMutate,
  onCompleteReceiver,
}: {
  summary: PlatformAccountCfdiSummary | null;
  canMutate: boolean;
  onCompleteReceiver: () => void;
}) {
  if (!summary) return null;
  const { waitingReceiver, inReview, items } = summary;
  if (waitingReceiver <= 0 && inReview <= 0) return null;

  if (waitingReceiver > 0) {
    // Retenido: completar el receptor no basta para que se timbre.
    const held = items.some((i) => i.reason === "waiting_receiver" && i.holdReason);
    const title =
      waitingReceiver === 1
        ? "Faltan datos fiscales: 1 comprobante esperando"
        : `Faltan datos fiscales: ${waitingReceiver} comprobantes esperando`;
    return (
      <OpsAlert tone="warn" title={title} data-testid="ops-cfdi-banner-waiting-receiver">
        <span className="flex flex-wrap items-start gap-2">
          <span className="flex-1">
            {held
              ? "El administrador también puede completarlos en Tlamx › Tu plan."
              : "Se timbran solos en cuanto completes el receptor. El administrador también puede hacerlo en Tlamx › Tu plan."}
            {inReview > 0
              ? ` Además hay ${inReview} en revisión: se atienden en Cobranza.`
              : ""}
          </span>
          {canMutate ? (
            <OpsButton variant="outline" size="sm" onClick={onCompleteReceiver}>
              Completar datos fiscales
            </OpsButton>
          ) : null}
        </span>
      </OpsAlert>
    );
  }

  const tenantId = items.find((i) => i.reason === "in_review")?.tenantId;
  const title =
    inReview === 1
      ? "1 comprobante en revisión"
      : `${inReview} comprobantes en revisión`;
  return (
    <OpsAlert tone="warn" title={title} data-testid="ops-cfdi-banner-in-review">
      <span className="flex flex-wrap items-start gap-2">
        <span className="flex-1">
          Ábrelos en Cobranza para ver qué pasó y qué sigue.
        </span>
        <Link
          to={
            tenantId
              ? `/platform/billing/ar?view=cfdi_attention&tenant_id=${tenantId}`
              : "/platform/billing/ar?view=cfdi_attention"
          }
          className="ops-type-caption ops-text-accent shrink-0 self-center"
        >
          Ver en Cobranza
        </Link>
      </span>
    </OpsAlert>
  );
}

function BalanceAlert({ account, nowMs }: { account: PlatformAccountDetail; nowMs: number }) {
  const copy = opsFichasCopy.account.alerts;
  const b = account.balance;
  if (b.overdueCents > 0) {
    return (
      <OpsAlert tone="danger" title={copy.overdueTitle(formatBillingPriceCents(b.overdueCents))}>
        {copy.overdueBody(b.maxDaysOverdue)}
      </OpsAlert>
    );
  }
  if (b.nextDueAt && daysUntil(b.nextDueAt, nowMs) <= 7 && b.openCents > 0) {
    return (
      <OpsAlert tone="warn" title={copy.dueSoonTitle(formatBillingPriceCents(b.openCents))}>
        {copy.dueSoonBody(formatDate(b.nextDueAt))}
      </OpsAlert>
    );
  }
  return null;
}

function buildKpis(
  account: PlatformAccountDetail,
  product: (code: string) => { name: string },
  nowMs: number,
): OpsKpiCell[] {
  const k = opsFichasCopy.account.kpi;
  const health = account.kpis.health;
  const tone = healthScoreTone(health.score);
  const healthTone = tone === "ok" || tone === "warn" || tone === "danger" ? tone : undefined;
  const b = account.balance;
  const byStage = Object.entries(account.kpis.subscriptions.byStage)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([stage, n]) => `${n} ${getLifecycleStageLabel(stage).toLowerCase()}`);
  const ev = account.kpis.nextEvent;
  return [
    {
      id: "health",
      label: k.health,
      hint: opsCopy.glossary.salud,
      value: health.score == null ? k.healthEmpty : Math.round(health.score),
      caption: k.healthCaption(
        account.subscriptions.length,
        health.productCode ? product(health.productCode).name : null,
      ),
      tone: healthTone,
      toneLabel: healthTone ? opsCopy.hub.semaphoreTones[healthTone] : undefined,
    },
    {
      id: "balance",
      label: k.balance,
      hint: opsCopy.glossary.saldoPorCobrar,
      value: formatBillingPriceCents(b.openCents),
      caption: k.balanceCaption(
        b.overdueCents > 0,
        b.maxDaysOverdue,
        b.nextDueAt ? formatDate(b.nextDueAt) : null,
      ),
      tone: b.overdueCents > 0 ? "danger" : b.openCents > 0 ? "warn" : undefined,
    },
    {
      id: "subscriptions",
      label: k.subscriptions,
      value: account.kpis.subscriptions.total,
      caption: k.subscriptionsCaption(byStage),
    },
    {
      id: "next-event",
      label: k.nextEvent,
      hint: k.nextEventHint,
      value: ev ? k.nextEventValue(daysUntil(ev.at, nowMs)) : k.nextEventNone,
      caption: ev ? `${k.nextEventKinds[ev.kind]} · ${product(ev.productCode).name}` : undefined,
    },
  ];
}

function ContactsTab({
  query,
  product,
}: {
  accountId: string;
  query: ReturnType<typeof usePlatformAccountContacts>;
  product: (code: string) => { name: string; monogram: string };
}) {
  const c = opsFichasCopy.account.contacts;
  const card = opsFichasCopy.account.card;
  if (query.isLoading) return <OpsEmptyState variant="loading" title="Cargando…" panel />;
  if (query.isError || !query.data) {
    return <OpsEmptyState variant="error" title={opsFichasCopy.account.loadError} />;
  }
  const { contacts, access } = query.data;
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="ops-account-contacts">
      <OpsPanel>
        <div className="border-b ops-border px-3.5 py-3">
          <h2 className="ops-type-h3 ops-text m-0">{c.title}</h2>
          <p className="ops-type-caption ops-text-muted m-0 mt-0.5">{c.readOnly}</p>
        </div>
        {contacts.length === 0 ? (
          <p className="ops-type-caption ops-text-muted px-3.5 py-3 m-0">{c.empty}</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {contacts.map((x) => (
              <li key={x.id} className="ops-audit-line">
                <span className="ops-type-label ops-text">{c.kinds[x.kind] ?? x.kind}</span>
                <span className="ops-type-caption ops-text flex-1">
                  {[x.name, x.email, x.phone].filter(Boolean).join(" · ")}
                </span>
                {x.isPrimary ? <span className="ops-type-caption ops-text-muted">{c.primary}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </OpsPanel>
      <OpsPanel>
        <div className="border-b ops-border px-3.5 py-3">
          <h2 className="ops-type-h3 ops-text m-0">{c.access}</h2>
        </div>
        <ul className="m-0 list-none p-0">
          {access.map((a) => {
            const p = product(a.productCode);
            return (
              <li key={a.subscriptionId} className="ops-audit-line items-center">
                <OpsProductChip name={p.name} monogram={p.monogram} />
                <span className="ops-font-mono ops-type-caption ops-text">{a.subdomain}</span>
                <span className="ops-type-caption ops-text-muted flex-1">
                  {card.activation[a.adminActivationStatus]} · {c.activeUsers(a.activeUsers)}
                </span>
              </li>
            );
          })}
        </ul>
      </OpsPanel>
    </div>
  );
}
