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
import { formatDate } from "@shared/utils/dateUtils";
import type {
  FinanceAttentionReason,
  FinanceInvoiceListItem,
  FinancePortalPaymentStatus,
} from "@features/finance/domain";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { FinanceInvoiceStatusBadge } from "../config/financeInvoiceStatusConfig";
import { financeCopy } from "../copy";
import { formatInvoiceCobroCell } from "../utils/formatInvoiceCobroCell";
import { invoiceListTipoLabel } from "../utils/invoiceListTipoLabel";
import { useInvoiceQueueFromState } from "../utils/invoiceQueueFrom";
import { resolvePortalPaymentStatus } from "../utils/portalInvoicePaymentBuckets";

const copy = financeCopy.invoices;
const portalCopy = financeCopy.page.portal;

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

  const sent = Boolean(invoice.dispatchSentAt);
  const autoFailed =
    !sent && invoice.autoDispatch?.lastItemStatus === "failed";

  if (autoFailed) {
    return (
      <span className="text-destructive" title="Envío automático falló">
        Envío falló
      </span>
    );
  }

  if (sent) {
    const on = invoice.dispatchSentAt
      ? formatDate(invoice.dispatchSentAt)
      : null;
    return (
      <span title={on ? `Enviada · ${on}` : undefined}>
        {on ? `Enviada · ${on}` : "Enviada"}
      </span>
    );
  }

  return <span className="text-muted-foreground">Sin enviar</span>;
}

function TripCodes({ codes }: { codes: string[] }) {
  if (codes.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {codes.slice(0, 2).map((code) => (
        <Badge key={code} variant="secondary" className="text-xs">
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
}

function buildColumns(opts: {
  isClientPortal: boolean;
  showAmounts: boolean;
  selectionEnabled: boolean;
  selectedIds: ReadonlySet<string>;
  onToggleSelect?: (invoice: FinanceInvoiceListItem, checked: boolean) => void;
  renderRowAction?: (invoice: FinanceInvoiceListItem) => ReactNode;
}): EntityListColumnDef<FinanceInvoiceListItem>[] {
  const {
    isClientPortal,
    showAmounts,
    selectionEnabled,
    selectedIds,
    onToggleSelect,
    renderRowAction,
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
    accessor: (invoice): EntityListStackedValue => {
      const tipo = invoiceListTipoLabel(invoice);
      return {
        primary: (
          <span className="font-mono tabular-nums">
            {`${invoice.serie}-${invoice.folio}`}
          </span>
        ),
        secondary: tipo ? (
          <span className="font-sans text-xs text-muted-foreground">{tipo}</span>
        ) : undefined,
      };
    },
  });

  if (!isClientPortal) {
    columns.push({
      id: "client",
      header: copy.table.client,
      kind: "stacked",
      accessor: (invoice): EntityListStackedValue => ({
        primary: invoice.receiverName,
        secondary: invoice.receiverRfc,
      }),
    });
  }

  columns.push(
    {
      id: "trips",
      header: isClientPortal ? copy.table.tripsClient : copy.table.trips,
      kind: "status",
      accessor: (invoice) => <TripCodes codes={invoice.tripCodes} />,
    },
    {
      id: "issued",
      header: copy.table.date,
      kind: "text",
      accessor: (invoice) =>
        invoice.status === "draft" || invoice.status === "stamping"
          ? invoice.status === "stamping"
            ? formatDate(invoice.issuedAt)
            : "—"
          : formatDate(invoice.issuedAt),
    },
  );

  if (isClientPortal) {
    columns.push({
      id: "due",
      header: copy.table.due,
      kind: "stacked",
      accessor: (invoice): EntityListStackedValue => {
        if (!invoice.dueDate) {
          return { primary: "—" };
        }
        const portalStatus = resolvePortalPaymentStatus(invoice);
        const overdueDays =
          portalStatus === "vencida"
            ? daysOverdueFromDueDate(invoice.dueDate)
            : null;
        return {
          primary: formatDate(`${invoice.dueDate}T12:00:00`),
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
        className: "text-right",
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
          return {
            primary: (
              <span className="text-muted-foreground text-xs">
                {cell.method}
              </span>
            ),
            secondary: (
              <span
                className={
                  cell.isPueOverdue
                    ? "font-medium text-destructive"
                    : "font-medium tabular-nums"
                }
              >
                {cell.primary}
              </span>
            ),
          };
        },
      });
    }
  }

  if (!isClientPortal && showAmounts) {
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
    accessor: (invoice): EntityListStackedValue => {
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
        secondary = (
          <span className="text-destructive">{copy.attention.pueSinCobro}</span>
        );
      } else if (reason === "fiscal_attention") {
        secondary = (
          <span className="text-warning-foreground">
            {copy.attention.fiscalAttention}
          </span>
        );
      }

      return {
        primary:
          reason === "stamp_failed" ? (
            <Badge variant="destructive" tone="soft" className="text-xs font-normal">
              {copy.attention.stampFailed}
            </Badge>
          ) : reason === "stamp_no_response" ? (
            <Badge variant="warning" tone="soft" className="text-xs font-normal">
              {copy.attention.stampingNoResponse}
            </Badge>
          ) : (
            <FinanceInvoiceStatusBadge status={invoice.status} />
          ),
        secondary,
      };
    },
  });

  if (renderRowAction) {
    columns.push({
      id: "actions",
      header: "",
      kind: "actions",
      className: "w-auto",
      headerClassName: "w-0",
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
      }),
    [
      isClientPortal,
      showAmounts,
      selectionEnabled,
      selected,
      onToggleSelect,
      renderRowAction,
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

/** Acciones del bucket Requieren atención (FA2 / R12). */
export function AttentionRowActions({
  invoice,
  onCorrect,
  onConsultPac,
  onResumeCancel,
  onSubstitutePpd,
  onSubstitute,
  canResumeCancel,
  busy = false,
}: {
  invoice: FinanceInvoiceListItem;
  onCorrect: (id: string) => void;
  onConsultPac: (id: string) => void;
  onResumeCancel: (id: string) => void;
  onSubstitutePpd: (id: string) => void;
  onSubstitute: (id: string) => void;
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
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onConsultPac(invoice.id)}
      >
        {copy.attention.consultPac}
      </Button>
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
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onSubstitutePpd(invoice.id)}
      >
        {copy.attention.substitutePpd}
      </Button>
    );
  }
  if (reason === "fiscal_attention") {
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
