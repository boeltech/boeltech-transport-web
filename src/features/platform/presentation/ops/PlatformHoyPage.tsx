import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@shared/hooks";
import { mapBackendError } from "@shared/utils/errorMapper";
import { isPlatformOwner } from "../../domain/entities";
import type {
  PlatformToday,
  PlatformTodayItem,
  PlatformTodayQueue,
  PlatformTodayUpcoming,
} from "../../domain/today";
import { usePlatformToday } from "../../application/hooks/usePlatformToday";
import { useResendPlatformTenantActivation } from "../../application/hooks/usePlatformTenants";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { platformCopy } from "../copy/platformCopy";
import { opsCopy } from "./opsCopy";
import {
  formatCompactCents,
  formatTodayDayColumn,
  formatWholeCents,
  opsTodayCopy,
  todayItemReason,
} from "./opsTodayCopy";
import { chargeDetailHref } from "./chargeDetailHref";
import { dueText, opsExternalComplementCopy, responsibleText } from "./opsExternalComplementCopy";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { OpsExternalComplementStatus } from "./OpsExternalComplementStatus";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsKpiStrip, type OpsKpiCell } from "./patterns/OpsKpiStrip";
import { OpsButton } from "./ui/OpsButton";
import { OpsProductChip } from "./ui/OpsProductChip";
import { OpsTableStatus } from "./ui/OpsTable";
import { itemKey, todayActionHref } from "./platformHoyItem";

type ProductResolver = {
  name: (code: string) => string;
  monogram: (code: string) => string;
  /** Posición en el catálogo de productos: desgloses y «Por producto» siguen ese orden. */
  order: (code: string) => number;
};

function byCatalog<T extends { productCode: string }>(rows: readonly T[], products: ProductResolver): T[] {
  return [...rows].sort((a, b) => products.order(a.productCode) - products.order(b.productCode));
}

function bySplit(
  rows: Array<{ productCode: string; text: string }>,
  products: ProductResolver,
  scoped: boolean,
): string | undefined {
  if (scoped || rows.length === 0) return undefined;
  return byCatalog(rows, products)
    // NBSP dentro de cada segmento: en 390 px el corte cae entre productos, no a mitad de «[Producto B] 14».
    .map((r) => `${products.name(r.productCode)} ${r.text}`.replace(/ /g, " "))
    .join(" · ");
}

function buildKpis(today: PlatformToday | undefined, loading: boolean, products: ProductResolver, scoped: boolean): OpsKpiCell[] {
  const c = opsTodayCopy.kpi;
  const dots = "…";
  if (!today) {
    return [
      { id: "mrr", label: c.mrr.label, hint: opsCopy.glossary.mrr, value: loading ? dots : "—" },
      { id: "accounts", label: c.accounts.label, hint: opsTodayCopy.glossary.cuentas, value: loading ? dots : "—" },
      { id: "overdue", label: c.overdue.label, hint: opsCopy.glossary.saldoVencido, value: loading ? dots : "—" },
      { id: "collected", label: "Cobrado del mes", hint: opsTodayCopy.glossary.cobrado, value: loading ? dots : "—" },
    ];
  }
  const k = today.kpis;
  return [
    {
      id: "mrr",
      label: c.mrr.label,
      hint: opsCopy.glossary.mrr,
      value: formatCompactCents(k.mrr.cents),
      caption: c.mrr.caption(k.mrr.prevPeriod),
      split: bySplit(
        k.mrr.byProduct.map((p) => ({ productCode: p.productCode, text: formatCompactCents(p.cents) })),
        products,
        scoped,
      ),
    },
    {
      id: "accounts",
      label: c.accounts.label,
      hint: opsTodayCopy.glossary.cuentas,
      value: k.accounts.total,
      caption: c.accounts.caption(k.accounts.active, k.accounts.trialing, k.accounts.suspended),
      split: bySplit(
        k.accounts.byProduct.map((p) => ({ productCode: p.productCode, text: String(p.count) })),
        products,
        scoped,
      ),
    },
    {
      id: "overdue",
      label: c.overdue.label,
      hint: opsCopy.glossary.saldoVencido,
      value: formatWholeCents(k.overdue.cents),
      caption: c.overdue.caption(k.overdue.accounts, k.overdue.oldestDays),
      tone: k.overdue.cents > 0 ? "danger" : undefined,
      toneLabel: c.overdue.toneLabel,
      split: bySplit(
        k.overdue.byProduct.map((p) => ({ productCode: p.productCode, text: formatWholeCents(p.cents) })),
        products,
        scoped,
      ),
    },
    {
      id: "collected",
      label: c.collected.label(k.collected.periodKey),
      hint: opsTodayCopy.glossary.cobrado,
      value: formatCompactCents(k.collected.cents),
      caption: c.collected.caption(k.collected.expectedCents, k.collected.cents),
      split: bySplit(
        k.collected.byProduct.map((p) => ({ productCode: p.productCode, text: formatCompactCents(p.cents) })),
        products,
        scoped,
      ),
    },
  ];
}

function QueueIcon({ tone }: { tone: "danger" | "warn" }) {
  return <OpsTableStatus tone={tone} label={tone === "danger" ? "Urgente" : "Atender"} />;
}

interface QueuePanelProps {
  queue: PlatformTodayQueue;
  products: ProductResolver;
  canMutate: boolean;
  resendPendingId: string | null;
  onResend: (item: PlatformTodayItem) => void;
  onRegisterPayment: (item: PlatformTodayItem) => void;
  onViewComplement: (id: string) => void;
}

function TodayItemAction({
  item,
  canMutate,
  resendPending,
  onResend,
  onRegisterPayment,
  onViewComplement,
}: {
  item: PlatformTodayItem;
  canMutate: boolean;
  resendPending: boolean;
  onResend: () => void;
  onRegisterPayment: () => void;
  onViewComplement: (id: string) => void;
}) {
  const label =
    item.facts.reason && (item.facts.cfdiId || item.facts.reason === "waiting_receiver")
      ? opsTodayCopy.cfdiAttentionAction(item.facts.reason)
      : opsTodayCopy.actions[item.action];
  const className = "ops-today-item-action";
  const complementId = item.facts.externalComplement?.id;
  if (complementId) {
    return (
      <OpsButton variant="outline" size="sm" className={className} onClick={() => onViewComplement(complementId)}>
        {canMutate ? label : opsTodayCopy.viewExternalComplement}
      </OpsButton>
    );
  }
  if (canMutate && item.action === "register_payment") {
    return (
      <OpsButton variant="outline" size="sm" className={className} onClick={onRegisterPayment}>
        {label}
      </OpsButton>
    );
  }
  if (canMutate && item.action === "resend_invitation") {
    return (
      <OpsButton variant="outline" size="sm" className={className} disabled={resendPending} onClick={onResend}>
        {label}
      </OpsButton>
    );
  }
  // Soporte (solo lectura) ve el destino donde se hace la acción.
  const fallback =
    item.action === "register_payment"
      ? opsTodayCopy.actions.open_collections
      : item.action === "resend_invitation"
        ? opsTodayCopy.actions.open_subscription
        : label;
  return (
    <OpsButton variant="outline" size="sm" className={className} asChild>
      <Link to={todayActionHref(item)}>{fallback}</Link>
    </OpsButton>
  );
}

/** «2 facturas · lo hace Laura Ortiz · vence en 2 días», con el plazo resaltado si urge. */
function ComplementReason({ complement }: { complement: NonNullable<PlatformTodayItem["facts"]["externalComplement"]> }) {
  const { status } = complement;
  if (complement.coexistsActive) {
    return (
      <>
        {opsExternalComplementCopy.invoices(complement.invoiceCount)} ·{" "}
        {opsExternalComplementCopy.coexists.today(complement.deadline, status === "overdue")}
      </>
    );
  }
  const due = dueText(complement);
  return (
    <>
      {opsExternalComplementCopy.invoices(complement.invoiceCount)} · {responsibleText(complement)}
      {due ? " · " : null}
      {status === "overdue" || status === "due_soon" ? (
        <strong
          className="font-semibold"
          style={{ color: status === "overdue" ? "var(--ops-danger)" : "var(--ops-warn)" }}
        >
          {due}
        </strong>
      ) : (
        due
      )}
    </>
  );
}

function QueuePanel({
  queue,
  products,
  canMutate,
  resendPendingId,
  onResend,
  onRegisterPayment,
  onViewComplement,
}: QueuePanelProps) {
  const title = opsTodayCopy.queues[queue.id];
  const headingId = `ops-today-q-${queue.id}`;
  return (
    <section className="ops-panel" aria-labelledby={headingId} data-testid={`ops-today-queue-${queue.id}`}>
      <div className="ops-today-queue-head">
        <QueueIcon tone={queue.tone} />
        <h3 id={headingId} className="ops-today-queue-title">
          {title}
        </h3>
        <span className="ops-today-queue-count">{queue.items.length}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {queue.items.map((item) => (
          <li key={itemKey(queue.id, item)} className="ops-today-item" data-testid="ops-today-item">
            <div className="ops-today-item-body">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/platform/accounts/${item.account.id}`}
                  className="font-medium ops-text hover:underline underline-offset-2"
                >
                  {item.account.name}
                </Link>
                <OpsProductChip name={products.name(item.productCode)} monogram={products.monogram(item.productCode)} />
                {item.facts.externalComplement ? (
                  <OpsExternalComplementStatus status={item.facts.externalComplement.status} />
                ) : null}
              </div>
              <span className="ops-type-caption ops-text-muted">
                {item.facts.externalComplement ? (
                  <ComplementReason complement={item.facts.externalComplement} />
                ) : (
                  todayItemReason(queue.id, item, products.name)
                )}
                {item.facts.cardPaused ? " · tarjeta en pausa" : null}
              </span>
            </div>
            <span
              className="ops-today-item-amount"
              data-tone={item.amountCents != null && !item.facts.externalComplement ? queue.tone : undefined}
            >
              {item.amountCents != null ? formatOpsCents(item.amountCents) : ""}
            </span>
            <TodayItemAction
              item={item}
              canMutate={canMutate}
              resendPending={resendPendingId === item.tenantId}
              onResend={() => onResend(item)}
              onRegisterPayment={() => onRegisterPayment(item)}
              onViewComplement={onViewComplement}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatOpsCents(cents: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

function upcomingLine(u: PlatformTodayUpcoming, products: ProductResolver): { what: string; who: string } {
  const c = opsTodayCopy.upcoming;
  const who = u.account
    ? `${u.account.name}${u.productCode ? ` · ${products.name(u.productCode)}` : ""}`
    : opsTodayCopy.renewalsHow(u);
  switch (u.kind) {
    case "invitation_expires":
      return { what: c.invitation_expires(), who };
    case "trial_ends":
      return { what: c.trial_ends(), who };
    case "external_complement_due":
      return { what: c.external_complement_due(), who };
    case "invoice_due":
      return { what: c.invoice_due(u.amountCents != null ? formatWholeCents(u.amountCents) : null, u.folio), who };
    case "renewals":
      return { what: c.renewals(u.count), who };
    default:
      return { what: "", who };
  }
}

/**
 * Hoy (pedido 2026-11-25-consola-hoy-y-cobranza · F1, artboard `Hoy.dc.html`).
 * KPIs de negocio (H1) · todas las colas por urgencia (H2–H3) · una frase y una acción
 * por pendiente, sin Suspender (H4–H5) · Próximos 7 días y Por producto (H6).
 * Datos: GET /platform/today con el alcance del operador.
 */
export function PlatformHoyPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const scopeCtx = useOpsProductScope();
  const scope = scopeCtx?.scope ?? null;
  const productList = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const products = useMemo<ProductResolver>(
    () => ({
      name: (code) => productList.find((p) => p.code === code)?.name ?? code,
      monogram: (code) => productList.find((p) => p.code === code)?.monogram ?? code.slice(0, 2),
      order: (code) => {
        const i = productList.findIndex((p) => p.code === code);
        return i === -1 ? Number.MAX_SAFE_INTEGER : i;
      },
    }),
    [productList],
  );
  const { data: today, isLoading, isError, refetch, isFetching } = usePlatformToday(scope);
  // F3: Registrar pago por cuenta, con los cobros de la cola preseleccionados (RP1).
  const [paymentTarget, setPaymentTarget] = useState<{
    accountId: string;
    label: string;
    tenantId: string;
    invoiceIds: string[];
  } | null>(null);

  const [complementId, setComplementId] = useState<string | null>(null);

  const resendMutation = useResendPlatformTenantActivation({
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      toast({ title: platformCopy.tenants.detail.adminActivation.resendSuccess, variant: "success" });
    },
    onError: (err) => {
      toast({
        title: platformCopy.tenants.detail.adminActivation.resendError,
        description: mapBackendError(err).message,
        variant: "error",
      });
    },
  });

  const kpis = useMemo(
    () => buildKpis(today, isLoading, products, scope != null),
    [today, isLoading, products, scope],
  );

  // Una API más nueva puede traer colas y fechas que esta versión no sabe nombrar.
  const knownQueues = today?.queues.filter((q) => q.id in opsTodayCopy.queues) ?? [];
  const activeQueues = knownQueues.filter((q) => q.items.length > 0);
  const emptyQueues = knownQueues.filter((q) => q.items.length === 0);
  const upcoming = today?.upcoming.filter((u) => u.kind in opsTodayCopy.upcoming) ?? [];
  const pending = activeQueues.reduce((n, q) => n + q.items.length, 0);
  const pendingAccounts = new Set(activeQueues.flatMap((q) => q.items.map((i) => i.account.id))).size;
  const copy = opsTodayCopy;

  return (
    <div data-testid="platform-hoy-page" className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 space-y-1">
          <h1 className="ops-type-h2 ops-text m-0">{copy.title}</h1>
          <p className="ops-type-body ops-text-muted m-0" data-testid="ops-today-subtitle">
            {today ? copy.subtitle(new Date(today.generatedAt), pending, pendingAccounts) : copy.loading}
          </p>
        </div>
        {today ? (
          <p className="ops-type-caption ops-font-mono ops-text-muted m-0">
            {copy.updatedAt(today.generatedAt)} ·{" "}
            <button
              type="button"
              className="underline underline-offset-2 ops-text-muted"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {copy.reload}
            </button>
          </p>
        ) : null}
      </header>

      <OpsKpiStrip aria-label={copy.kpiAria} cells={kpis} />

      {isError ? (
        <OpsEmptyState
          variant="error"
          panel
          title={copy.error.title}
          description={copy.error.description}
          action={
            <OpsButton variant="outline" size="sm" onClick={() => void refetch()}>
              {copy.error.retry}
            </OpsButton>
          }
        />
      ) : (
        <div className="ops-today-layout">
          <section className="ops-today-main" aria-labelledby="ops-today-req">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="ops-today-req" className="ops-type-h2 ops-text m-0">
                {copy.requiresAction}
              </h2>
              <span className="ops-type-caption ops-text-muted">{copy.byUrgency}</span>
            </div>
            {isLoading ? (
              <p className="ops-type-caption ops-text-muted">{copy.loading}</p>
            ) : null}
            {activeQueues.map((q) => (
              <QueuePanel
                key={q.id}
                queue={q}
                products={products}
                canMutate={canMutate}
                resendPendingId={resendMutation.isPending ? (resendMutation.variables?.id ?? null) : null}
                onResend={(item) => resendMutation.mutate({ id: item.tenantId })}
                onViewComplement={setComplementId}
                onRegisterPayment={(item) =>
                  setPaymentTarget({
                    accountId: item.account.id,
                    label: item.account.name,
                    tenantId: item.tenantId,
                    invoiceIds: item.facts.invoiceIds ?? [],
                  })
                }
              />
            ))}
            {today && (activeQueues.length === 0 || emptyQueues.length > 0) ? (
              <div className="ops-panel ops-today-empty-line" data-testid="ops-today-empty-queues">
                <CircleCheck className="h-4 w-4 shrink-0" style={{ color: "var(--ops-ok)" }} aria-hidden />
                {activeQueues.length === 0
                  ? copy.allClear
                  : copy.emptyQueues(emptyQueues.map((q) => copy.queues[q.id]))}
              </div>
            ) : null}
          </section>

          <aside className="ops-today-aside">
            <section className="ops-panel" aria-labelledby="ops-today-upcoming" data-testid="ops-today-upcoming">
              <div className="ops-today-queue-head ops-today-aside-head">
                <h2 id="ops-today-upcoming" className="ops-today-queue-title">
                  {copy.upcomingTitle}
                </h2>
              </div>
              {today && upcoming.length === 0 ? (
                <p className="ops-today-empty-line m-0">{copy.upcomingEmpty}</p>
              ) : (
                <ol className="ops-today-upcoming">
                  {upcoming.map((u, i) => {
                    const line = upcomingLine(u, products);
                    return (
                      <li key={`${u.kind}-${u.date}-${u.tenantId ?? i}`}>
                        <span className="ops-today-upcoming-day">{formatTodayDayColumn(u.date)}</span>
                        <span className="flex flex-col gap-0.5">
                          {u.invoiceId && u.tenantId ? (
                            <Link
                              to={chargeDetailHref(u.tenantId, u.invoiceId)}
                              className="font-medium ops-text no-underline hover:underline"
                            >
                              {line.what}
                            </Link>
                          ) : (
                            <span className="font-medium ops-text">{line.what}</span>
                          )}
                          <span className="ops-text-muted">{line.who}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <section className="ops-panel" aria-labelledby="ops-today-by-product" data-testid="ops-today-by-product">
              <div className="ops-today-queue-head ops-today-aside-head">
                <h2 id="ops-today-by-product" className="ops-today-queue-title">
                  {copy.byProductTitle}
                </h2>
              </div>
              <table className="ops-table w-full" style={{ borderCollapse: "collapse", fontSize: "0.8125rem" }}>
                <thead>
                  <tr>
                    <th className="text-left">{copy.byProductColumns.product}</th>
                    <th className="text-right">{copy.byProductColumns.accounts}</th>
                    <th className="text-right">{copy.byProductColumns.mrr}</th>
                    <th className="text-right">{copy.byProductColumns.atRisk}</th>
                  </tr>
                </thead>
                <tbody>
                  {byCatalog(today?.byProduct ?? [], products).map((p) => (
                    <tr key={p.productCode}>
                      <td>
                        <OpsProductChip name={products.name(p.productCode)} monogram={products.monogram(p.productCode)} />
                      </td>
                      <td className="text-right ops-font-mono">{p.accounts}</td>
                      <td className="text-right ops-font-mono">{formatCompactCents(p.mrrCents)}</td>
                      <td
                        className="text-right ops-font-mono"
                        style={p.atRisk > 0 ? { color: "var(--ops-warn)" } : undefined}
                      >
                        {p.atRisk}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="ops-type-caption ops-text-muted m-0 px-3.5 pb-3 pt-2">{copy.byProductNote}</p>
            </section>
          </aside>
        </div>
      )}

      <OpsRegisterPaymentSheet
        accountId={paymentTarget?.accountId ?? null}
        accountLabel={paymentTarget?.label}
        tenantId={paymentTarget?.tenantId ?? null}
        invoiceIds={paymentTarget?.invoiceIds ?? null}
        open={Boolean(paymentTarget)}
        onOpenChange={(next) => {
          // El registro refresca Hoy (useRecordAccountPayment invalida ["platform","today"]).
          if (!next) setPaymentTarget(null);
        }}
      />
      <OpsExternalComplementSheet
        complementId={complementId}
        onClose={() => setComplementId(null)}
        canMutate={canMutate}
      />
    </div>
  );
}
