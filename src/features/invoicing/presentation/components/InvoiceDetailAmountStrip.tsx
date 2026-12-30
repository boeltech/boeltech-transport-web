/**
 * Franja de montos del detalle (FA6 / CP4 · `Operate-Facturacion-Detalle`,
 * `Operate-Portal-Factura`): celdas sin iconos, montos en mono.
 *
 * Staff: Total + «Emitida» · Cobrado + barra · Por cobrar + «Vence» · Envío.
 * Portal: Total + «Emitida» · Pagado + barra · Por pagar · Vence.
 * W8: cancelada sin saldo por cobrar; borrador solo Total (sin cobro ni envío).
 * D9 (pulido H-1): factura global sin destinatarios → «Sin envío por correo».
 */

import { cn } from "@shared/lib/utils/cn";
import { Progress } from "@shared/ui/progress";
import {
  formatDate,
  formatDayMonth,
  getDaysUntilDateString,
} from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { resolvePortalDueYmd } from "@shared/utils/portalInvoiceDue";
import {
  closedPueDeadline,
  getInvoiceDisplayAmounts,
  isCorrectedPueToCollect,
  type Invoice,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.strip;

export interface InvoiceStripCell {
  key: string;
  label: string;
  value: string;
  /** Valor no monetario (fecha / estado): sans, más chico. */
  textValue?: boolean;
  detail?: string;
  /** Color del detalle; sin valor, gris. */
  detailTone?: "critical" | "warning";
  /** 0–100: barra de avance de cobro. */
  progress?: number;
}

function dueDetail(dueDate: string, portal: boolean): string | undefined {
  const days = getDaysUntilDateString(dueDate);
  if (days == null || days < 0) return undefined;
  return portal
    ? copy.dueInDays(days)
    : copy.dueOn(formatDayMonth(dueDate), days);
}

/** HS-51 — límite vencido de una PUE sin cobros; ámbar si es la corregida. */
function closedPueDetail(
  invoice: Invoice,
): Pick<InvoiceStripCell, "detail" | "detailTone"> | null {
  const deadline = closedPueDeadline(invoice);
  const days = getDaysUntilDateString(deadline);
  if (!deadline || days == null || days >= 0) return null;
  return {
    detail: copy.pueDeadlineOverdue(formatDayMonth(deadline), -days),
    detailTone: isCorrectedPueToCollect(invoice) ? "warning" : "critical",
  };
}

function dispatchCell(
  invoice: Invoice,
  dispatchNotRequired: boolean,
): InvoiceStripCell {
  if (invoice.dispatchSentAt) {
    return {
      key: "dispatch",
      label: copy.dispatch,
      value: copy.sentOn(formatDayMonth(invoice.dispatchSentAt)),
      textValue: true,
    };
  }
  // D9: gana sobre «Envío falló» (un fallo viejo de una global sin
  // destinatarios fue justamente por no tener a quién mandarla).
  if (dispatchNotRequired) {
    return {
      key: "dispatch",
      label: copy.dispatch,
      value: copy.notRequired,
      textValue: true,
      detail: copy.notRequiredDetail,
    };
  }
  const failed = invoice.autoDispatch?.lastItemStatus === "failed";
  return {
    key: "dispatch",
    label: copy.dispatch,
    value: failed ? copy.dispatchFailed : copy.unsent,
    textValue: true,
  };
}

export function buildInvoiceStripCells(
  invoice: Invoice,
  options?: {
    isClientPortal?: boolean;
    /** D9: factura global sin destinatarios (dato de `send-recipients`). */
    dispatchNotRequired?: boolean;
  },
): InvoiceStripCell[] {
  const portal = options?.isClientPortal === true;
  const dispatchNotRequired = options?.dispatchNotRequired === true;
  const { totalPaid, balanceDue } = getInvoiceDisplayAmounts(invoice);
  const isDraft = invoice.status === "draft" || invoice.status === "stamping";
  // A8 / W8: sin «Por cobrar» si está cancelada o con cancelación pedida al receptor.
  const isCancelled =
    invoice.status === "cancelled" ||
    invoice.satCancellationStatus === "pending_receiver";

  const total: InvoiceStripCell = {
    key: "total",
    label: copy.total,
    value: formatMxCurrency(invoice.total),
    detail:
      !isDraft && invoice.issuedAt
        ? copy.issuedOn(formatDate(invoice.issuedAt))
        : undefined,
  };

  if (isDraft) return [total];

  const paid: InvoiceStripCell = {
    key: "paid",
    label: portal ? copy.portalPaid : copy.paid,
    value: formatMxCurrency(totalPaid),
    progress:
      invoice.total > 0
        ? Math.min(100, Math.max(0, (totalPaid / invoice.total) * 100))
        : 0,
  };

  const balance: InvoiceStripCell = {
    key: "balance",
    label: portal ? copy.portalBalance : copy.balance,
    value: formatMxCurrency(balanceDue),
    detail:
      !portal && balanceDue > 0 && invoice.dueDate
        ? dueDetail(invoice.dueDate, false)
        : undefined,
    ...(portal ? null : closedPueDetail(invoice)),
  };

  if (portal) {
    const dueYmd = resolvePortalDueYmd(invoice);
    const due: InvoiceStripCell = {
      key: "due",
      label: copy.due,
      value: dueYmd ? formatDate(dueYmd) : copy.noValue,
      textValue: true,
      detail:
        dueYmd && balanceDue > 0 && !isCancelled
          ? dueDetail(dueYmd, true)
          : undefined,
    };
    return isCancelled ? [total, paid, due] : [total, paid, balance, due];
  }

  const dispatch = dispatchCell(invoice, dispatchNotRequired);
  return isCancelled ? [total, paid, dispatch] : [total, paid, balance, dispatch];
}

export function InvoiceDetailAmountStrip({
  invoice,
  isClientPortal = false,
  dispatchNotRequired = false,
}: {
  invoice: Invoice;
  isClientPortal?: boolean;
  dispatchNotRequired?: boolean;
}) {
  const cells = buildInvoiceStripCells(invoice, {
    isClientPortal,
    dispatchNotRequired,
  });

  return (
    <div
      role="group"
      aria-label={copy.ariaLabel}
      className={
        cells.length === 1
          ? "grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-card md:max-w-xs"
          : cells.length === 3
            ? "grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-3"
            : "grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4"
      }
      data-testid="invoice-amount-strip"
    >
      {cells.map((cell) => (
        <div
          key={cell.key}
          className="border-b border-r border-border px-4 py-3 last:border-r-0 md:border-b-0"
          data-testid={`invoice-strip-${cell.key}`}
        >
          <p className="text-xs font-medium text-muted-foreground">
            {cell.label}
          </p>
          <p
            className={
              cell.textValue
                ? "mt-1 text-sm font-medium"
                : "mt-1 font-mono text-lg font-semibold tabular-nums"
            }
          >
            {cell.value}
          </p>
          {cell.progress != null ? (
            <Progress
              value={cell.progress}
              aria-label={cell.label}
              className="mt-1.5 h-1.5 bg-muted"
              indicatorClassName="bg-success"
            />
          ) : null}
          {cell.detail ? (
            <p
              className={cn(
                "mt-0.5 text-xs text-muted-foreground",
                cell.detailTone === "critical" && "font-medium text-destructive",
                cell.detailTone === "warning" &&
                  "font-medium text-warning-soft-foreground",
              )}
            >
              {cell.detail}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
