/**
 * FinanceInvoiceListTable — Facturas F1 (FA3).
 *
 * Columnas: Factura (folio+tipo) · Cliente+RFC · Viajes · Emisión · Total ·
 * Cobro (PUE/PPD+saldo) · Envío · Estado. Selección opt-in en Sin enviar.
 */

import { useMemo, type ReactNode } from "react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import { formatDate, formatDayMonth } from "@shared/utils/dateUtils";
import type {
  FinanceAttentionReason,
  FinanceInvoiceListItem,
  FinancePortalPaymentStatus,
} from "@features/finance/domain";
import {
  isCorrectedPueToCollect,
  pueDeadlineMonth,
} from "@features/invoicing/domain";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { FinanceInvoiceStatusBadge } from "../config/financeInvoiceStatusConfig";
import { financeCopy } from "../copy";
import { formatInvoiceCobroCell } from "../utils/formatInvoiceCobroCell";
import { invoiceListTipoLabel } from "../utils/invoiceListTipoLabel";
import { useInvoiceQueueFromState } from "../utils/invoiceQueueFrom";
import { resolvePortalPaymentStatus } from "../utils/portalInvoicePaymentBuckets";

const copy = financeCopy.invoices;
const portalCopy = financeCopy.page.portal;

/**
 * W15 / W16 (P1-1 · P1-N1): la tabla cabe en el contenedor a 1440 px.
 * `renderStacked` trunca en una línea; estas clases dejan que Factura, Cliente
 * y Cobro bajen a 2 líneas (como el artboard FA3) en vez de empujar Estado y la
 * acción fuera del card.
 */
const WRAP_STACKED = "[&_.truncate]:whitespace-normal [&_.truncate]:break-words";
const FOLIO_CELL_CLASS = `max-w-[10rem] ${WRAP_STACKED}`;
const CLIENT_CELL_CLASS = `max-w-[12rem] ${WRAP_STACKED}`;
/** Q-1: Cliente más angosto en Requieren atención para que quepa la acción. */
const CLIENT_CELL_ATTENTION_CLASS = `max-w-[9rem] ${WRAP_STACKED}`;
/** P2-27: Cobro ≤2 líneas; monto puede partir, etiqueta no. */
const COBRO_CELL_CLASS = `max-w-[11rem] text-right ${WRAP_STACKED}`;
const COBRO_CELL_ATTENTION_CLASS = `max-w-[9rem] text-right ${WRAP_STACKED}`;
/** P2-27: Emisión en una línea («19 nov 2026»). Q-1 atención: sin año. */
const ISSUED_CELL_CLASS = "whitespace-nowrap";
/** Q-1: columna de acción fija a la derecha a 1440. */
const ACTIONS_STICKY_CLASS =
  "sticky right-0 z-[1] w-auto whitespace-nowrap bg-card pl-2 pr-4 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]";

function daysOverdueFromDueDate(dueDateYmd: string, now = new Date()): number {
  const due = new Date(`${dueDateYmd}T12:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const startToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffMs = startToday.getTime() - startDue.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

/**
 * W22 (E12 · `Operate-Portal-MisFacturas`): toda factura vencida lleva Vence.
 * PPD → `due_date`; PUE (el API no da `due_date`) → fecha límite de cobro
 * (`pue_collection.deadline`) cuando el API la proyecta.
 */
export function resolvePortalDueYmd(
  invoice: Pick<FinanceInvoiceListItem, "dueDate" | "pueCollection">,
): string | null {
  if (invoice.dueDate) return invoice.dueDate;
  const pue = invoice.pueCollection;
  if (pue && "deadline" in pue && pue.deadline) return pue.deadline;
  return null;
}

function portalStatusLabel(status: FinancePortalPaymentStatus | null): string {
  if (!status) return "—";
  return copy.portalPaymentStatusLabels[status];
}

function portalStatusBadgeVariant(
  status: FinancePortalPaymentStatus | null,
): "info" | "warning" | "success" | "destructive" | "secondary" {
  switch (status) {
    case "por_pagar":
      return "info";
    case "vencida":
      return "warning";
    case "pagada":
      return "success";
    case "cancelada":
      return "destructive";
    default:
      return "secondary";
  }
}

function dispatchCell(invoice: FinanceInvoiceListItem): ReactNode {
  if (invoice.status !== "stamped") {
    return <span className="text-muted-foreground">—</span>;
  }

  const autoFailed =
    !invoice.dispatchSentAt &&
    invoice.autoDispatch?.lastItemStatus === "failed";

  if (autoFailed) {
    return (
      <span
        className="whitespace-nowrap text-destructive"
        title={copy.dispatchCell.failedTitle}
      >
        {copy.dispatchCell.failed}
      </span>
    );
  }

  if (invoice.dispatchSentAt) {
    // P1-1: una línea («Enviada · 23 nov»); la fecha completa queda en el title.
    return (
      <span
        className="whitespace-nowrap"
        title={copy.dispatchCell.sentOn(formatDate(invoice.dispatchSentAt))}
      >
        {copy.dispatchCell.sentOn(formatDayMonth(invoice.dispatchSentAt))}
      </span>
    );
  }

  return (
    <span className="whitespace-nowrap text-muted-foreground">
      {copy.dispatchCell.unsent}
    </span>
  );
}

function TripCodes({ codes }: { codes: string[] }) {
  if (codes.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {codes.slice(0, 2).map((code) => (
        <Badge
          key={code}
          variant="secondary"
          className="whitespace-nowrap text-xs"
        >
          {code}
        </Badge>
      ))}
      {codes.length > 2 ? (
        <Badge variant="secondary" className="text-xs">
          +{codes.length - 2}
        </Badge>
      ) : null}
    </div>
  );
}

export interface FinanceInvoiceListTableProps {
  invoices: FinanceInvoiceListItem[];
  isLoading: boolean;
  /** Host legacy; navegación = link primario. */
  onView: (id: string) => void;
  /** Portal client: oculta Cliente/RFC y Envío; labels de estado entendibles. */
  isClientPortal?: boolean;
  /**
   * F6 / X19 · L9: sin `finance.read` (despachador) oculta Total · Cobro · Envío.
   * Default true.
   */
  showAmounts?: boolean;
  /** Bucket Sin enviar: casillas + barra de lote. */
  selectionEnabled?: boolean;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (invoice: FinanceInvoiceListItem, checked: boolean) => void;
  /** Acciones por fila en Requieren atención (opcionales). */
  renderRowAction?: (invoice: FinanceInvoiceListItem) => ReactNode;
  /**
   * FA2 · R12 (P1-1) / A1-14: bucket Requieren atención. Borde de atención a
   * la izquierda, acción por fila a la derecha; Viajes igual que los demás.
   */
  attentionLayout?: boolean;
}

function buildColumns(opts: {
  isClientPortal: boolean;
  showAmounts: boolean;
  selectionEnabled: boolean;
  selectedIds: ReadonlySet<string>;
  onToggleSelect?: (invoice: FinanceInvoiceListItem, checked: boolean) => void;
  renderRowAction?: (invoice: FinanceInvoiceListItem) => ReactNode;
  attentionLayout: boolean;
}): EntityListColumnDef<FinanceInvoiceListItem>[] {
  const {
    isClientPortal,
    showAmounts,
    selectionEnabled,
    selectedIds,
    onToggleSelect,
    renderRowAction,
    attentionLayout,
  } = opts;

  const columns: EntityListColumnDef<FinanceInvoiceListItem>[] = [];

  if (selectionEnabled && onToggleSelect) {
    columns.push({
      id: "select",
      header: "",
      kind: "text",
      className: "w-10",
      headerClassName: "w-10",
      accessor: (invoice) => {
        const folio = `${invoice.serie}-${invoice.folio}`;
        return (
          <span data-no-row-nav="" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={selectedIds.has(invoice.id)}
              onCheckedChange={(checked) =>
                onToggleSelect(invoice, checked === true)
              }
              aria-label={copy.batchSend.selectInvoice(folio)}
            />
          </span>
        );
      },
    });
  }

  columns.push({
    id: "folio",
    header: copy.table.folio,
    kind: "primary",
    className: FOLIO_CELL_CLASS,
    accessor: (invoice): EntityListStackedValue => {
      const tipo = invoiceListTipoLabel(invoice);
      return {
        primary: (
          <span className="font-mono tabular-nums">
            {`${invoice.serie}-${invoice.folio}`}
          </span>
        ),
        secondary: tipo ? (
          <span className="whitespace-nowrap font-sans text-xs text-muted-foreground">
            {tipo}
          </span>
        ) : undefined,
      };
    },
  });

  if (!isClientPortal) {
    columns.push({
      id: "client",
      header: copy.table.client,
      kind: "stacked",
      className: attentionLayout
        ? CLIENT_CELL_ATTENTION_CLASS
        : CLIENT_CELL_CLASS,
      accessor: (invoice): EntityListStackedValue => ({
        primary: invoice.receiverName,
        secondary: invoice.receiverRfc,
      }),
    });
  }

  // A1-14: Viajes también en Requieren atención (paridad con los otros buckets).
  columns.push({
    id: "trips",
    header: isClientPortal ? copy.table.tripsClient : copy.table.trips,
    kind: "status",
    // W16: la columna se ajusta al chip (una línea); el sobrante va a Cliente.
    className: "w-px",
    accessor: (invoice) => <TripCodes codes={invoice.tripCodes} />,
  });

  columns.push(
    {
      id: "issued",
      header: copy.table.date,
      kind: "text",
      className: ISSUED_CELL_CLASS,
      accessor: (invoice) => {
        if (invoice.status === "draft") return "—";
        // Q-1: en atención, sin año para ganar espacio a la acción.
        if (attentionLayout) return formatDayMonth(invoice.issuedAt);
        return formatDate(invoice.issuedAt);
      },
    },
  );

  if (isClientPortal) {
    columns.push({
      id: "due",
      header: copy.table.due,
      kind: "stacked",
      accessor: (invoice): EntityListStackedValue => {
        const dueYmd = resolvePortalDueYmd(invoice);
        if (!dueYmd) {
          return { primary: "—" };
        }
        const portalStatus = resolvePortalPaymentStatus(invoice);
        const overdueDays =
          portalStatus === "vencida" ? daysOverdueFromDueDate(dueYmd) : null;
        return {
          primary: formatDate(`${dueYmd}T12:00:00`),
          secondary:
            overdueDays != null && overdueDays > 0 ? (
              <span className="text-warning-foreground">
                {portalCopy.table.overdueHint(overdueDays)}
              </span>
            ) : undefined,
        };
      },
    });
  }

  if (showAmounts) {
    columns.push({
      id: "total",
      header: isClientPortal ? portalCopy.table.total : copy.table.total,
      kind: "money",
      accessor: (invoice) => invoice.total,
    });

    if (isClientPortal) {
      columns.push({
        id: "portalBalance",
        header: copy.table.portalBalance,
        kind: "stacked",
        headerClassName: "text-right",
        className: "text-right",
        accessor: (invoice): EntityListStackedValue => {
          const status = resolvePortalPaymentStatus(invoice);
          const paidHint =
            invoice.totalPaid > 0.009 && status !== "pagada"
              ? portalCopy.table.paidHint(formatMxCurrency(invoice.totalPaid))
              : undefined;
          return {
            primary: (
              <span className="font-medium tabular-nums">
                {formatMxCurrency(Math.max(0, invoice.balanceDue))}
              </span>
            ),
            secondary: paidHint ? (
              <span className="text-xs text-muted-foreground">{paidHint}</span>
            ) : undefined,
          };
        },
      });
    } else {
      columns.push({
        id: "cobro",
        header: copy.table.balance,
        kind: "stacked",
        headerClassName: "text-right",
        className: attentionLayout
          ? COBRO_CELL_ATTENTION_CLASS
          : COBRO_CELL_CLASS,
        accessor: (invoice): EntityListStackedValue => {
          if (invoice.status === "draft" || invoice.status === "stamping") {
            return {
              primary: (
                <span className="text-muted-foreground">
                  {invoice.paymentMethod === "PPD"
                    ? copy.cobro.methodPpd
                    : copy.cobro.methodPue}
                </span>
              ),
              secondary: <span className="text-muted-foreground">—</span>,
            };
          }
          const cell = formatInvoiceCobroCell(invoice);
          // P2-27: «PPD · Por cobrar» arriba, monto abajo (máx. 2 líneas).
          const head =
            cell.label != null
              ? `${cell.method} · ${cell.label}`
              : cell.method;
          return {
            primary: (
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {head}
              </span>
            ),
            // Q-15: si la etiqueta ya va en head («Cobrada»), no repetirla.
            secondary: cell.amount ? (
              <span
                className={
                  cell.isPueOverdue
                    ? "font-medium text-destructive"
                    : "font-medium tabular-nums"
                }
              >
                {cell.amount}
              </span>
            ) : cell.label != null ? undefined : (
              <span className="text-muted-foreground">{cell.primary}</span>
            ),
          };
        },
      });
    }
  }

  // Q-1: Envío se omite en Requieren atención (la acción es prioritaria).
  if (!isClientPortal && showAmounts && !attentionLayout) {
    columns.push({
      id: "dispatch",
      header: copy.table.dispatch,
      kind: "status",
      accessor: (invoice) => dispatchCell(invoice),
    });
  }

  columns.push({
    id: "status",
    header: copy.table.status,
    kind: "stacked",
    accessor: (invoice): EntityListStackedValue | ReactNode => {
      if (isClientPortal) {
        const portalStatus = resolvePortalPaymentStatus(invoice);
        return {
          primary: (
            <Badge
              variant={portalStatusBadgeVariant(portalStatus)}
              tone="soft"
              className="text-xs font-normal"
            >
              {portalStatusLabel(portalStatus)}
            </Badge>
          ),
        };
      }

      const reason = invoice.attentionReason;
      let secondary: ReactNode | undefined;
      if (reason === "stamp_failed" || invoice.lastStampError?.message) {
        secondary = (
          <span className="text-destructive">
            {invoice.lastStampError?.hint?.trim() ||
              invoice.lastStampError?.message?.trim() ||
              copy.attention.stampFailed}
          </span>
        );
      } else if (reason === "stamp_no_response" || invoice.status === "stamping") {
        secondary = (
          <span className="text-warning-foreground">
            {copy.attention.stampingNoResponse}
          </span>
        );
      } else if (reason === "substitution_cancel_pending") {
        secondary = (
          <span className="text-warning-foreground">
            {copy.attention.substitutionCancelPending}
          </span>
        );
      } else if (
        reason === "pue_sin_cobro" ||
        invoice.pueCollection?.phase === "overdue_unpaid"
      ) {
        secondary = pueRowText(invoice);
      }

      // P2-26: «Atención fiscal» es chip ámbar (como los otros motivos), no
      // badge Vigente + texto secundario.
      const badge =
        reason === "stamp_failed" ? (
          <Badge variant="destructive" tone="soft" className="text-xs font-normal">
            {copy.attention.stampFailed}
          </Badge>
        ) : reason === "stamp_no_response" ? (
          <Badge variant="warning" tone="soft" className="text-xs font-normal">
            {copy.attention.stampingNoResponse}
          </Badge>
        ) : reason === "fiscal_attention" ? (
          <Badge variant="warning" tone="soft" className="text-xs font-normal">
            {copy.attention.fiscalAttention}
          </Badge>
        ) : (
          <FinanceInvoiceStatusBadge status={invoice.status} />
        );

      if (!secondary) return { primary: badge };

      // P1-1: el motivo no se recorta; máx. 2 líneas.
      // W16: ancho acotado para que Estado (y la acción) quepan a 1440 px.
      return (
        <div className="min-w-[7rem] max-w-[8.5rem] space-y-0.5">
          <div>{badge}</div>
          <div className="line-clamp-2 whitespace-normal text-xs font-normal">
            {secondary}
          </div>
        </div>
      );
    },
  });

  if (renderRowAction) {
    columns.push({
      id: "actions",
      header: "",
      kind: "actions",
      className: attentionLayout ? ACTIONS_STICKY_CLASS : "w-auto",
      headerClassName: attentionLayout
        ? "sticky right-0 z-[1] w-0 bg-muted"
        : "w-0",
      accessor: (invoice) => (
        <span data-no-row-nav="" onClick={(e) => e.stopPropagation()}>
          {renderRowAction(invoice) ?? null}
        </span>
      ),
    });
  }

  return columns;
}

export function FinanceInvoiceListTable({
  invoices,
  isLoading,
  onView: _onView,
  isClientPortal = false,
  showAmounts = true,
  selectionEnabled = false,
  selectedIds,
  onToggleSelect,
  renderRowAction,
  attentionLayout = false,
}: FinanceInvoiceListTableProps) {
  const fromState = useInvoiceQueueFromState();
  const selected = selectedIds ?? new Set<string>();
  const columns = useMemo(
    () =>
      buildColumns({
        isClientPortal,
        showAmounts,
        selectionEnabled,
        selectedIds: selected,
        onToggleSelect,
        renderRowAction,
        attentionLayout,
      }),
    [
      isClientPortal,
      showAmounts,
      selectionEnabled,
      selected,
      onToggleSelect,
      renderRowAction,
      attentionLayout,
    ],
  );

  return (
    <EntityListTable
      density="list"
      aria-label={copy.entityLabelPlural}
      columns={columns}
      rows={invoices}
      getRowId={(row) => row.id}
      isLoading={isLoading}
      primaryTo={(invoice) => `/invoices/${invoice.id}`}
      primaryState={() => fromState}
      getRowClassName={
        attentionLayout
          ? () =>
              "[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-destructive"
          : undefined
      }
    />
  );
}

function resolveAttentionReason(
  invoice: FinanceInvoiceListItem,
): FinanceAttentionReason | null {
  if (invoice.attentionReason) return invoice.attentionReason;
  if (invoice.lastStampError) return "stamp_failed";
  if (invoice.status === "stamping") return "stamp_no_response";
  if (invoice.pueCollection?.phase === "overdue_unpaid") return "pue_sin_cobro";
  return null;
}

type PueRowKind = "partial" | "collect" | "corrected" | "overdue" | "unknown";

/**
 * HS-51 — `pue_sin_cobro` llega en los dos plazos: la fase decide el texto y el botón. Sin fase
 * (API anterior) no se afirma un plazo ni se ofrece sustituir.
 */
function resolvePueRow(invoice: FinanceInvoiceListItem): PueRowKind {
  if (invoice.totalPaid > 0.009) return "partial";
  if (isCorrectedPueToCollect(invoice)) return "corrected";
  if (invoice.pueCollection?.phase === "approaching") return "collect";
  if (invoice.pueCollection?.phase === "overdue_unpaid") return "overdue";
  return "unknown";
}

function pueRowText(invoice: FinanceInvoiceListItem): ReactNode {
  const pue = invoice.pueCollection;
  const text = copy.attention;
  switch (resolvePueRow(invoice)) {
    case "partial":
      return (
        <span
          className={
            pue?.phase === "overdue_unpaid"
              ? "text-destructive"
              : "text-warning-soft-foreground"
          }
        >
          {text.puePartial}
        </span>
      );
    case "collect":
    case "corrected": {
      const deadline = pue && "deadline" in pue ? (pue.deadline ?? "") : "";
      return (
        <span className="text-warning-soft-foreground">
          {pue?.phase === "approaching"
            ? text.pueCollectBy(formatDayMonth(deadline))
            : text.pueCollectMonth(pueDeadlineMonth(deadline))}
        </span>
      );
    }
    case "overdue":
      return <span className="text-destructive">{text.pueSinCobro}</span>;
    default:
      return (
        <span className="text-warning-soft-foreground">{text.pueSinCobro}</span>
      );
  }
}

/** Acciones del bucket Requieren atención (FA2 / R12). */
export function AttentionRowActions({
  invoice,
  onCorrect,
  onConsultPac,
  onResumeCancel,
  onSubstitutePpd,
  onSubstitute,
  onViewPayments,
  onRegisterPayment,
  onViewInvoice,
  canResumeCancel,
  canRegisterPayment,
  canSubstitute,
  busy = false,
  offerRetryStamp = false,
  onRetryStamp,
}: {
  invoice: FinanceInvoiceListItem;
  onCorrect: (id: string) => void;
  onConsultPac: (id: string) => void;
  /**
   * M2-0 — la página ya decidió (consulta del PAC + `invoices.execute`) que esta
   * fila puede «Reintentar timbrado».
   */
  offerRetryStamp?: boolean;
  onRetryStamp?: (id: string) => void;
  onResumeCancel: (id: string) => void;
  onSubstitutePpd: (id: string) => void;
  onSubstitute: (id: string) => void;
  /** Q-5 — atención fiscal con cobros → detalle Cobros. */
  onViewPayments?: (id: string) => void;
  /** HS-51 — abre «Registrar cobro» de una PUE. */
  onRegisterPayment: (invoice: FinanceInvoiceListItem) => void;
  onViewInvoice: (id: string) => void;
  /** `finance.create`. */
  canRegisterPayment: boolean;
  /** Solo admin/gerente sustituyen. */
  canSubstitute: boolean;
  /** RL2 — solo admin/gerente ejecutan reintento de cancelación. */
  canResumeCancel: boolean;
  busy?: boolean;
}) {
  const reason = resolveAttentionReason(invoice);
  if (reason === "stamp_failed") {
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onCorrect(invoice.id)}
      >
        {copy.attention.correct}
      </Button>
    );
  }
  if (reason === "stamp_no_response") {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => onConsultPac(invoice.id)}
        >
          {copy.attention.consultPac}
        </Button>
        {offerRetryStamp && onRetryStamp ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onRetryStamp(invoice.id)}
          >
            {copy.attention.retryStamp}
          </Button>
        ) : null}
      </div>
    );
  }
  if (reason === "substitution_cancel_pending") {
    if (!canResumeCancel) {
      return (
        <span className="text-xs text-muted-foreground">
          {copy.attention.resumeCancelOwned}
        </span>
      );
    }
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onResumeCancel(invoice.id)}
      >
        {copy.attention.resumeCancel}
      </Button>
    );
  }
  if (reason === "pue_sin_cobro") {
    const kind = resolvePueRow(invoice);
    const [label, onClick] =
      kind === "partial"
        ? [copy.attention.viewPayments, () => onViewPayments?.(invoice.id)]
        : (kind === "collect" || kind === "corrected") && canRegisterPayment
          ? [copy.attention.registerPayment, () => onRegisterPayment(invoice)]
          : kind === "overdue" && canSubstitute
            ? [copy.attention.substitutePpd, () => onSubstitutePpd(invoice.id)]
            : [copy.attention.viewInvoice, () => onViewInvoice(invoice.id)];
    return (
      <Button size="sm" variant="outline" disabled={busy} onClick={onClick}>
        {label}
      </Button>
    );
  }
  if (reason === "fiscal_attention") {
    // Q-5: con cobros no ofrecer Sustituir (mismo gate que canSubstituteInvoice).
    if (invoice.totalPaid > 0.009) {
      return (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => onViewPayments?.(invoice.id)}
        >
          {copy.attention.viewPayments}
        </Button>
      );
    }
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onSubstitute(invoice.id)}
      >
        {copy.attention.substitute}
      </Button>
    );
  }
  return null;
}
