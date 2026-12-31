import { useId, type ReactNode } from "react";
import { Info } from "lucide-react";
import { formatSaasCfdiSeriesFolio, parseSaasCfdiDocumentKind } from "@shared/saas-cfdi";
import type { PlatformSaasInvoiceDetail, PlatformSaasInvoiceEvent } from "../../domain/entities";
import type { ChargeExternalComplement } from "../../domain/externalComplements";
import type { PlatformSaasCfdiDetail } from "../../domain/saasCfdi";
import type { ChargeAction, ChargeActionId } from "./chargeActions";
import { coexistingNote, externalComplementNote, pendingComplementNote } from "./externalCloseNotes";
import {
  chargeActionText,
  chargeBlockText,
  chargeDocumentLine,
  chargeDocumentName,
  chargeDocumentState,
  chargeEventText,
  chargeItemMeta,
  chargeMethodLine,
  chargeTaxLabel,
  formatChargeMoment,
  opsChargeDetailCopy as copy,
  type ChargeActionContext,
} from "./opsChargeDetailCopy";
import {
  formatCollectionsCents,
  formatCollectionsDate,
  formatDeadlineDay,
  type CollectionsTone,
} from "./opsCollectionsCopy";
import { hasResponsible, opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsSaasCfdiDocumentDownloads } from "./OpsSaasCfdiDocumentDownloads";
import { OpsTableSkeleton } from "./patterns/OpsTableSkeleton";
import { OpsButton } from "./ui/OpsButton";
import { OPS_STATUS_ICON } from "./ui/opsStatusIcons";

function ChargePanel({
  title,
  meta,
  children,
  testId,
}: {
  title: string;
  meta?: string;
  children: ReactNode;
  testId: string;
}) {
  const id = useId();
  return (
    <section className="ops-panel" aria-labelledby={id} data-testid={testId}>
      <div className="ops-collections-panel-head">
        <h2 id={id} className="ops-collections-h2">
          {title}
        </h2>
        {meta ? <span className="ops-charge-meta">{meta}</span> : null}
      </div>
      {children}
    </section>
  );
}

function PanelStatus({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="ops-charge-row" role={onRetry ? "alert" : "status"}>
      <p className="ops-charge-row-main ops-charge-meta m-0">{text}</p>
      {onRetry ? (
        <OpsButton variant="outline" size="sm" onClick={onRetry}>
          {copy.error.retry}
        </OpsButton>
      ) : null}
    </div>
  );
}

function StatusDot({ tone, label }: { tone: CollectionsTone; label: string }) {
  return (
    <span className="ops-charge-dot" data-tone={tone}>
      <span aria-hidden />
      {label}
    </span>
  );
}

export function ChargeCompositionPanel({ invoice }: { invoice: PlatformSaasInvoiceDetail }) {
  const items = [...invoice.items].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <ChargePanel
      title={copy.composition.title}
      meta={invoice.replaces ? undefined : copy.composition.meta(invoice.periodKey)}
      testId="ops-charge-composition"
    >
      {items.length === 0 ? (
        <PanelStatus text={copy.composition.empty} />
      ) : (
        <table className="ops-table ops-charge-items">
          <thead>
            <tr>
              <th className="text-left">{copy.composition.concept}</th>
              <th className="text-right">{copy.composition.quantity}</th>
              <th className="text-right">{copy.composition.amount}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <span className="font-medium">{item.description}</span>
                  <span className="ops-charge-meta block">
                    {chargeItemMeta(item, invoice.periodKey)}
                  </span>
                </td>
                <td className="ops-font-mono text-right">{item.quantity}</td>
                <td className="ops-font-mono whitespace-nowrap text-right">
                  {formatCollectionsCents(item.totalCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className="ops-charge-totals">
        <dt>{copy.composition.subtotal}</dt>
        <dd>{formatCollectionsCents(invoice.subtotalCents)}</dd>
        <dt>{chargeTaxLabel(invoice.subtotalCents, invoice.taxCents)}</dt>
        <dd>{formatCollectionsCents(invoice.taxCents)}</dd>
        <dt data-total>{copy.composition.total}</dt>
        <dd data-total>{formatCollectionsCents(invoice.totalCents)}</dd>
      </dl>
    </ChargePanel>
  );
}

export function ChargePaymentsPanel({
  invoice,
  onCredit,
  billingEmail,
}: {
  invoice: PlatformSaasInvoiceDetail;
  onCredit: boolean;
  billingEmail: string | null;
}) {
  const empty =
    invoice.status === "draft"
      ? copy.payments.draft
      : invoice.status === "void"
        ? copy.payments.void
        : onCredit
          ? copy.payments.noneCredit(billingEmail)
          : copy.payments.none;
  return (
    <ChargePanel
      title={copy.payments.title}
      meta={copy.payments.meta(invoice.amountPaidCents, invoice.totalCents)}
      testId="ops-charge-payments"
    >
      {invoice.payments.length === 0 ? (
        <p className="ops-charge-note">{empty}</p>
      ) : (
        <ul className="ops-charge-list">
          {invoice.payments.map((p) => (
            <li key={p.id} className="ops-charge-row">
              <div className="ops-charge-row-main">
                <p className="m-0">
                  <span className="ops-font-mono font-semibold">
                    {formatCollectionsCents(p.amountCents)}
                  </span>{" "}
                  · {formatCollectionsDate(p.paidAt)} · {chargeMethodLine(p.method)}
                </p>
                <p className="ops-charge-meta m-0">
                  {p.reference ? (
                    <>
                      {p.method === "spei" ? "Clave de rastreo" : "Referencia"}{" "}
                      <span className="ops-font-mono">{p.reference}</span> ·{" "}
                    </>
                  ) : null}
                  {copy.payments.recordedBy(p.recordedByName, p.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChargePanel>
  );
}

/** El complemento que alguien hace a mano y cubre este cobro. */
function ExternalComplementRow({
  complement,
  closedInvoice,
  owner,
  onView,
}: {
  complement: ChargeExternalComplement;
  /** Este cobro es el que se facturó por fuera. */
  closedInvoice: PlatformSaasCfdiDetail["externalInvoice"];
  owner: boolean;
  onView: () => void;
}) {
  const text = opsExternalComplementCopy.document;
  const { status, currentFolio, deadline } = complement;
  const captured = status === "captured";
  const pendingNote =
    !captured && (complement.coexistsWith || closedInvoice?.paymentMethod === "PPD")
      ? pendingComplementNote(complement, closedInvoice?.closedByName ?? null, owner)
      : null;
  const coexisting = coexistingNote(complement);
  const overdue = status === "overdue" && deadline !== null;
  const Icon = OPS_STATUS_ICON[captured ? "ok" : overdue ? "danger" : "neutral"];
  return (
    <li className="ops-charge-row" data-testid="ops-charge-external-complement">
      <div className="ops-charge-row-main">
        <p className="m-0 font-medium">{text.name}</p>
        <p
          className="m-0 flex items-start gap-1.5 text-[13px]"
          style={{ color: overdue && !pendingNote ? "var(--ops-danger)" : "var(--ops-fg)" }}
        >
          <Icon
            className="ops-status-icon mt-0.5 shrink-0"
            strokeWidth={2}
            style={captured ? { color: "var(--ops-ok)" } : overdue ? { color: "var(--ops-danger)" } : undefined}
            aria-hidden
          />
          {captured ? (
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span style={{ color: "var(--ops-ok)" }}>{opsExternalComplementCopy.captured.badge}</span>
              {currentFolio ? (
                <span className="ops-text-muted">
                  {" · "}
                  <span className="ops-font-mono">{currentFolio.uuid}</span>
                  {currentFolio.issuedOn ? ` · ${text.issuedOn(currentFolio.issuedOn)}` : null}
                </span>
              ) : null}
            </span>
          ) : pendingNote ? (
            <span className="min-w-0 [overflow-wrap:anywhere]">{pendingNote}</span>
          ) : overdue ? (
            <span>{text.overdue(deadline)}</span>
          ) : hasResponsible(complement) ? (
            <span>
              {text.pending}
              <strong className="font-semibold">{complement.responsibleName}</strong>
              {deadline ? (
                <>
                  {text.by}
                  <strong className="font-semibold">{formatDeadlineDay(deadline)}</strong>
                </>
              ) : null}
            </span>
          ) : (
            <span>
              {text.pending}
              {text.unconfirmed}
              {deadline ? ` · vence el ${formatDeadlineDay(deadline)}` : null}
            </span>
          )}
        </p>
        {coexisting ? (
          <p className="ops-charge-meta m-0 [overflow-wrap:anywhere]">{coexisting}</p>
        ) : null}
      </div>
      <div className="ops-charge-row-actions">
        <OpsButton variant="outline" size="sm" onClick={onView}>
          {opsExternalComplementCopy.view}
        </OpsButton>
      </div>
    </li>
  );
}

const DOC_ORDER = { I: 0, P: 1, E: 2 } as const;

export function ChargeDocumentsPanel({
  documents,
  isLoading,
  isError,
  isVoid,
  awaitsPaymentComplement,
  externalCredit,
  externalComplement,
  canMutate,
  resendingId,
  onRetryLoad,
  onView,
  onViewComplement,
  onResend,
}: {
  documents: PlatformSaasCfdiDetail[];
  isLoading: boolean;
  isError: boolean;
  isVoid: boolean;
  awaitsPaymentComplement: boolean;
  /** La factura vigente se hizo por fuera, a crédito. */
  externalCredit: boolean;
  externalComplement: ChargeExternalComplement | null;
  canMutate: boolean;
  resendingId: string | null;
  onRetryLoad: () => void;
  onView: () => void;
  onViewComplement: (id: string) => void;
  onResend: (id: string) => void;
}) {
  const rows = [...documents]
    .sort(
      (a, b) =>
        DOC_ORDER[parseSaasCfdiDocumentKind(a.kind)] - DOC_ORDER[parseSaasCfdiDocumentKind(b.kind)] ||
        a.createdAt.localeCompare(b.createdAt),
    )
    .map((doc) => {
      const state = chargeDocumentState(doc);
      const external = externalCredit && doc.status === "invoiced_externally" ? doc.externalInvoice : null;
      if (!external) return { doc, state, line: chargeDocumentLine(doc, state), uuid: null };
      return {
        doc,
        state: { ...state, label: opsExternalComplementCopy.externalCredit.state },
        line: opsExternalComplementCopy.captured.uuid,
        uuid: external.uuid,
      };
    });
  const current = rows.filter((r) => r.doc.status === "stamped" || r.uuid).length;
  const attention = rows.filter((r) => r.state.attention).length;
  const cancelling = rows.filter(
    (r) => r.doc.status === "cancel_requested" || r.doc.status === "cancel_pending",
  ).length;
  const settled = !isLoading && !isError;
  return (
    <ChargePanel
      title={copy.documents.title}
      meta={
        settled && rows.length > 0
          ? [
              copy.documents.meta({ current, attention, cancelling }),
              externalComplement
                ? opsExternalComplementCopy.document[externalComplement.status === "captured" ? "done" : "toDo"]
                : null,
            ]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
      testId="ops-charge-documents"
    >
      {isLoading ? (
        <PanelStatus text={copy.documents.loading} />
      ) : isError ? (
        <PanelStatus text={copy.documents.error} onRetry={onRetryLoad} />
      ) : rows.length === 0 && !externalComplement ? (
        <p className="ops-charge-note">{isVoid ? copy.documents.noneVoid : copy.documents.none}</p>
      ) : (
        <ul className="ops-charge-list">
          {rows.map(({ doc, state, line, uuid }) => {
            const name = chargeDocumentName(doc.kind);
            const folio = formatSaasCfdiSeriesFolio(doc.series, doc.folio);
            const label = [name, folio].filter(Boolean).join(" ");
            // El pendiente va en su propio renglón, junto a su botón.
            const complementNote = externalComplement ? null : externalComplementNote(doc, canMutate);
            return (
              <li key={doc.id} className="ops-charge-row">
                <div className="ops-charge-row-main">
                  <p className="ops-charge-doc m-0">
                    <span className="font-medium">{name}</span>
                    {folio ? <span className="ops-font-mono ops-charge-folio">{folio}</span> : null}
                    <StatusDot tone={state.tone} label={state.label} />
                  </p>
                  {line ? (
                    <p className="ops-charge-meta m-0" title={doc.uuid ?? undefined}>
                      {line}
                      {uuid ? <span className="ops-font-mono [overflow-wrap:anywhere]"> {uuid}</span> : null}
                    </p>
                  ) : null}
                  {complementNote ? (
                    <p className="ops-charge-meta m-0">{complementNote}</p>
                  ) : null}
                </div>
                <div className="ops-charge-row-actions">
                  <OpsButton
                    variant="ghost"
                    size="sm"
                    aria-label={`${copy.documents.view} · ${label}`}
                    onClick={onView}
                  >
                    {copy.documents.view}
                  </OpsButton>
                  <OpsSaasCfdiDocumentDownloads
                    documents={[
                      {
                        id: doc.id,
                        kind: parseSaasCfdiDocumentKind(doc.kind),
                        hasPdf: doc.hasPdf,
                        hasXml: doc.hasXml,
                      },
                    ]}
                    showKindLabel={false}
                  />
                  {canMutate && doc.status === "stamped" ? (
                    <OpsButton
                      variant="ghost"
                      size="sm"
                      loading={resendingId === doc.id}
                      aria-label={`${copy.documents.resend} · ${label}`}
                      onClick={() => onResend(doc.id)}
                    >
                      {copy.documents.resend}
                    </OpsButton>
                  ) : null}
                </div>
              </li>
            );
          })}
          {externalComplement ? (
            <ExternalComplementRow
              complement={externalComplement}
              closedInvoice={documents.find((doc) => doc.externalInvoice)?.externalInvoice ?? null}
              owner={canMutate}
              onView={() => onViewComplement(externalComplement.id)}
            />
          ) : awaitsPaymentComplement ? (
            <li className="ops-charge-row">
              <div className="ops-charge-row-main">
                <p className="ops-charge-doc m-0">
                  <span className="font-medium">{chargeDocumentName("P")}</span>
                  <StatusDot tone="muted" label={copy.documents.repPending} />
                </p>
                <p className="ops-charge-meta m-0">{copy.documents.repPendingDetail}</p>
              </div>
            </li>
          ) : null}
        </ul>
      )}
    </ChargePanel>
  );
}

export function ChargeActionsPanel({
  actions,
  locked,
  context,
  busy,
  accountRetrying,
  onRetryAccount,
  onAction,
}: {
  actions: readonly ChargeAction[];
  /** Por qué ya no se ofrece ninguna. */
  locked?: string;
  context: ChargeActionContext;
  busy: ChargeActionId | null;
  accountRetrying: boolean;
  /** Vuelve a consultar al cliente cuando no se sabe si tiene cuenta. */
  onRetryAccount: () => void;
  onAction: (id: ChargeActionId) => void;
}) {
  const uid = useId();
  if (locked) {
    return (
      <ChargePanel title={copy.actions.title} testId="ops-charge-actions">
        <p className="ops-charge-note">{locked}</p>
      </ChargePanel>
    );
  }
  if (actions.length === 0) return null;
  return (
    <ChargePanel title={copy.actions.title} testId="ops-charge-actions">
      <ul className="ops-charge-list">
        {actions.map(({ id, blockedBy }) => {
          const text = chargeActionText(id, context);
          const reasonId = `${uid}-${id}`;
          return (
            <li key={id} className="ops-charge-row" data-nowrap data-charge-action={id}>
              <div className="ops-charge-row-main">
                <p className="m-0 font-medium">{text.title}</p>
                {!blockedBy || blockedBy === "card_paused" ? (
                  <p className="ops-charge-meta m-0">{text.description}</p>
                ) : null}
                {blockedBy ? (
                  <p id={reasonId} className="ops-charge-blocked m-0">
                    <Info aria-hidden strokeWidth={2} />
                    <span>{chargeBlockText(id, blockedBy, context)}</span>
                  </p>
                ) : null}
              </div>
              {blockedBy === "account_unknown" ? (
                <OpsButton
                  variant="outline"
                  size="sm"
                  loading={accountRetrying}
                  aria-describedby={reasonId}
                  onClick={onRetryAccount}
                >
                  {copy.error.retry}
                </OpsButton>
              ) : (
                <OpsButton
                  variant="outline"
                  size="sm"
                  disabled={blockedBy != null}
                  loading={busy === id}
                  aria-describedby={blockedBy ? reasonId : undefined}
                  onClick={() => onAction(id)}
                >
                  {text.button}
                </OpsButton>
              )}
            </li>
          );
        })}
      </ul>
      {context.hasStampedInvoice && actions.some((a) => a.id === "void") ? (
        <p className="ops-charge-note ops-charge-meta">{copy.actions.footer}</p>
      ) : null}
    </ChargePanel>
  );
}

export function ChargeHistoryPanel({
  events,
  periodKey,
  isLoading,
  isError,
  onRetryLoad,
}: {
  events: PlatformSaasInvoiceEvent[];
  periodKey: string;
  isLoading: boolean;
  isError: boolean;
  onRetryLoad: () => void;
}) {
  return (
    <ChargePanel title={copy.history.title} testId="ops-charge-history">
      {isLoading ? (
        <PanelStatus text={copy.history.loading} />
      ) : isError ? (
        <PanelStatus text={copy.history.error} onRetry={onRetryLoad} />
      ) : events.length === 0 ? (
        <p className="ops-charge-note">{copy.history.empty}</p>
      ) : (
        <ol className="ops-charge-history">
          {events.map((e, i) => (
            <li key={`${e.type}-${e.at}-${i}`}>
              <time dateTime={e.at} className="ops-font-mono">
                {formatChargeMoment(e.at)}
              </time>
              <span>
                {chargeEventText(e, periodKey)}
                {e.actor ? ` · ${e.actor}` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </ChargePanel>
  );
}

/** Mismo acomodo que la pantalla cargada, para que nada salte al llegar los datos. */
export function ChargeDetailSkeleton() {
  return (
    <div className="space-y-4" data-testid="ops-charge-loading" aria-busy="true">
      <p role="status" className="sr-only">
        {copy.loading}
      </p>
      <div className="ops-charge-skeleton-head" aria-hidden>
        <span className="ops-charge-skeleton" data-size="title" />
        <span className="ops-charge-skeleton" data-size="line" />
      </div>
      <div className="ops-charge-kpis" aria-hidden>
        <div className="ops-kpi-strip">
          {["amount", "date", "how", "invoice"].map((id) => (
            <div key={id} className="ops-kpi-cell">
              <span className="ops-charge-skeleton" data-size="label" />
              <span className="ops-charge-skeleton" data-size="value" />
              <span className="ops-charge-skeleton" data-size="line" />
            </div>
          ))}
        </div>
      </div>
      <div className="ops-charge-columns" aria-hidden>
        <div className="ops-charge-main">
          <div className="ops-panel">
            <OpsTableSkeleton rows={6} />
          </div>
        </div>
        <div className="ops-charge-side">
          <div className="ops-panel">
            <OpsTableSkeleton rows={6} />
          </div>
        </div>
      </div>
    </div>
  );
}
