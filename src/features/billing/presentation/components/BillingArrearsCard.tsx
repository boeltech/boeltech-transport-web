import { useRef, useState, type Ref } from "react";
import { Clock, AlertTriangle, CreditCard } from "lucide-react";
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  saasCfdiStatusLabel,
} from "@shared/saas-cfdi";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import { formatDate } from "@shared/utils/dateUtils";
import type {
  BillingArrears,
  BillingArrearsInvoice,
  BillingTransferNotice,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import { useBillingPlanNarrow } from "../hooks/useBillingPlanNarrow";
import type { TenantGraceStatus } from "../utils/billingGrace";
import {
  resolveChargeNotice,
  type ChargeNoticeOverlay,
  type ChargeRowView,
} from "../utils/chargeNotice";
import {
  resolveTransferReviewLines,
  transferNoticeAlertId,
} from "../utils/transferNotice";
import { PayNotFoundChargeDialog } from "./PayNotFoundChargeDialog";
import { SaasCfdiDocumentDownloads } from "./SaasCfdiDocumentDownloads";

interface BillingArrearsCardProps {
  data: BillingArrears;
  isLoading?: boolean;
  graceDeadlineLabel?: string;
  graceStatus?: TenantGraceStatus;
  canUpdate?: boolean;
  overlay?: ChargeNoticeOverlay;
  payingInvoiceId?: string | null;
  noticeRef?: Ref<HTMLDivElement>;
  onPayInvoice?: (invoiceId: string) => void | Promise<void>;
  onConfirmInvoice?: (invoiceId: string) => void | Promise<void>;
  onChangeCard?: () => void;
  /** Hay datos bancarios completos: el pie enlaza a «Cómo pagas». */
  transferDetailsReady?: boolean;
  /**
   * GET /billing/bank-transfer ya resolvió. Mientras carga no se pinta
   * el pie de hoy, para no parpadear «escríbenos» y luego el enlace.
   */
  transferDetailsSettled?: boolean;
  /** Falso con el plan cancelado, en pausa o sin plan: no se dice que puede facturar. */
  canOperate?: boolean;
  /** Detalle de los avisos. Sin él, el renglón sigue «En revisión». */
  transferNotices?: readonly BillingTransferNotice[];
}

const NO_NOTICES: readonly BillingTransferNotice[] = [];

const HEAD_CLASS =
  "h-9 whitespace-nowrap bg-muted px-2 text-xs first:pl-2";
const CELL_CLASS = "px-2 py-2.5 text-[13px] align-top first:pl-2";
const RAIL_CLASS = "shadow-[inset_3px_0_0_var(--warning)]";

/** Al aviso si está en pantalla; si no, a «Cómo pagas». */
function focusHowYouPay(noticeId?: string) {
  const target =
    (noticeId && document.getElementById(transferNoticeAlertId(noticeId))) ||
    document.getElementById(billingCopy.paymentMethods.howYouPayAnchor);
  target?.focus();
  target?.scrollIntoView({ block: "nearest" });
}

function HowYouPayLink({ children }: { children: string }) {
  return (
    <a
      className="font-medium underline underline-offset-4"
      href={`#${billingCopy.paymentMethods.howYouPayAnchor}`}
      onClick={(event) => {
        event.preventDefault();
        focusHowYouPay();
      }}
    >
      {children}
    </a>
  );
}

function RowAction({
  row,
  disabled,
  stacked = false,
  onPay,
  onConfirm,
  onChangeCard,
}: {
  row: ChargeRowView;
  disabled: boolean;
  stacked?: boolean;
  onPay?: () => void;
  onConfirm?: () => void;
  onChangeCard?: () => void;
}) {
  if (row.action === "none" || !row.actionLabel) return null;

  if (row.action === "confirming") {
    return (
      <div className={cn("flex", stacked ? "justify-start" : "justify-end")}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold leading-4 text-foreground">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          {row.actionLabel}
        </span>
      </div>
    );
  }

  const handleClick = () => {
    if (row.action === "pay") onPay?.();
    if (row.action === "confirm") onConfirm?.();
    if (row.action === "change_card") onChangeCard?.();
  };

  const opening = row.action === "opening_bank";

  return (
    <Button
      type="button"
      size="sm"
      variant={
        opening ? "secondary" : row.primary ? "default" : "outline"
      }
      disabled={disabled || opening}
      className={cn(
        stacked
          ? "min-h-11 w-full"
          : "min-h-11 w-full sm:min-h-8 sm:w-auto",
        opening &&
          "text-muted-foreground shadow-none disabled:opacity-100",
      )}
      onClick={handleClick}
    >
      {row.actionLabel}
    </Button>
  );
}

function invoiceFacts({
  invoice,
  row,
}: {
  invoice: BillingArrears["invoices"][number];
  row: ChargeRowView | undefined;
}) {
  const copy = billingCopy.arrears;
  const dateLabel = invoice.dueDate ? formatDate(invoice.dueDate) : null;
  const isOverdue = invoice.daysOverdue > 0;
  const duePrefix = dateLabel
    ? isOverdue
      ? copy.overdueOn(dateLabel).replace(` ${dateLabel}`, "")
      : copy.dueOn(dateLabel).replace(` ${dateLabel}`, "")
    : null;
  const statusLine = row?.omitDueStatus
    ? null
    : isOverdue
      ? copy.daysOverdue(invoice.daysOverdue)
      : copy.pendingPayment;
  const cfdi = invoice.cfdi ?? null;
  const statusView = cfdi?.statusView;
  const facturaLabel = cfdi
    ? saasCfdiStatusLabel(statusView ?? "no_invoice", "tenant")
    : null;
  const seriesFolio = formatSaasCfdiSeriesFolio(cfdi?.series, cfdi?.folio);
  const showSeries = Boolean(
    statusView && isSaasCfdiStampedStatusView(statusView) && seriesFolio,
  );

  return {
    dateLabel,
    duePrefix,
    statusLine,
    underReview: row?.underReview ?? false,
    facturaLabel,
    seriesFolio,
    showSeries,
    cfdi,
  };
}

function DueBlock({
  duePrefix,
  dateLabel,
  statusLine,
  underReview,
  stacked = false,
}: {
  duePrefix: string | null;
  dateLabel: string | null;
  statusLine: string | null;
  underReview: boolean;
  stacked?: boolean;
}) {
  const reviewBadge = underReview ? (
    <Badge tone="soft" variant="info" className="whitespace-nowrap">
      {billingCopy.transferNotice.badge}
    </Badge>
  ) : null;
  if (duePrefix && dateLabel) {
    return (
      <div className="space-y-0.5">
        {stacked ? (
          <span className="block whitespace-nowrap">
            {duePrefix} {dateLabel}
          </span>
        ) : (
          <>
            <span className="block">{duePrefix}</span>
            <span className="block whitespace-nowrap">{dateLabel}</span>
          </>
        )}
        {statusLine ? (
          <p className="text-xs text-muted-foreground">{statusLine}</p>
        ) : null}
        {reviewBadge ? <div className="pt-0.5">{reviewBadge}</div> : null}
      </div>
    );
  }
  return reviewBadge ?? statusLine;
}

function GraceLine({
  text,
  deadlineLabel,
  narrow,
  wrap,
}: {
  text: string;
  deadlineLabel: string;
  narrow: boolean;
  /** El texto de pago vencido es más largo que el ancho mínimo de la tabla. */
  wrap: boolean;
}) {
  if (!narrow) {
    return (
      <p className={cn("text-xs text-muted-foreground", !wrap && "whitespace-nowrap")}>
        {text}
      </p>
    );
  }

  const sentences = text.split(/(?<=\.)\s+/).filter(Boolean);

  return (
    <p className="min-w-0 text-xs text-muted-foreground">
      {sentences.map((sentence) => {
        if (!deadlineLabel || !sentence.includes(deadlineLabel)) {
          return (
            <span key={sentence} className="block">
              {sentence}
            </span>
          );
        }
        const at = sentence.indexOf(deadlineLabel);
        return (
          <span key={sentence} className="block">
            {sentence.slice(0, at)}
            <span className="whitespace-nowrap">{deadlineLabel}</span>
            {sentence.slice(at + deadlineLabel.length)}
          </span>
        );
      })}
    </p>
  );
}

function FacturaBlock({
  invoiceId,
  facturaLabel,
  seriesFolio,
  showSeries,
  cfdi,
}: {
  invoiceId: string;
  facturaLabel: string | null;
  seriesFolio: string | null;
  showSeries: boolean;
  cfdi: BillingArrears["invoices"][number]["cfdi"];
}) {
  if (!facturaLabel) return "—";
  return (
    <div className="space-y-0.5">
      <Badge tone="soft" variant="info" className="whitespace-nowrap">
        {facturaLabel}
      </Badge>
      {showSeries ? (
        <p className="font-mono text-xs text-muted-foreground">{seriesFolio}</p>
      ) : null}
      <SaasCfdiDocumentDownloads
        invoiceId={invoiceId}
        cfdi={cfdi}
        stacked
        className="mt-1"
      />
    </div>
  );
}

export function BillingArrearsCard({
  data,
  isLoading = false,
  graceDeadlineLabel = "",
  graceStatus = "upcoming",
  canUpdate = false,
  overlay,
  payingInvoiceId = null,
  noticeRef,
  onPayInvoice,
  onConfirmInvoice,
  onChangeCard,
  transferDetailsReady = false,
  transferDetailsSettled = true,
  canOperate = true,
  transferNotices = NO_NOTICES,
}: BillingArrearsCardProps) {
  const copy = billingCopy.arrears;
  const { ref: layoutRef, narrow } = useBillingPlanNarrow();
  const [localPayingId, setLocalPayingId] = useState<string | null>(null);
  const localNoticeRef = useRef<HTMLDivElement>(null);
  const [toConfirm, setToConfirm] = useState<{
    invoice: BillingArrearsInvoice;
    label: string;
  } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const activePayingId = payingInvoiceId ?? localPayingId;
  const resolved = resolveChargeNotice({
    arrears: data,
    canUpdate,
    overlay,
  });
  const review = resolveTransferReviewLines({
    invoices: data.invoices,
    notices: transferNotices,
    canPayRest:
      resolved.grace === "full" &&
      resolved.transferFooter &&
      transferDetailsReady,
  });
  const busy = Boolean(activePayingId) || overlay?.bankOpen === true;

  const run = async (
    invoiceId: string,
    handler?: (id: string) => void | Promise<void>,
  ) => {
    if (!handler) return;
    setLocalPayingId(invoiceId);
    try {
      await handler(invoiceId);
    } finally {
      setLocalPayingId(null);
    }
  };

  const pay = (
    invoice: BillingArrearsInvoice,
    row: ChargeRowView,
    handler?: (id: string) => void | Promise<void>,
  ) => {
    if (row.confirmBeforePay) {
      setToConfirm({
        invoice,
        label: row.actionLabel ?? billingCopy.arrears.payNow,
      });
      setConfirmOpen(true);
      return;
    }
    void run(invoice.id, handler);
  };
  /** Si el cargo cambió mientras se preguntaba, ya no se ofrece cobrarlo. */
  const rowToConfirm = resolved.rows.find(
    (row) => row.invoiceId === toConfirm?.invoice.id && row.confirmBeforePay,
  );

  if (confirmOpen && !rowToConfirm) setConfirmOpen(false);

  const graceText =
    !canOperate || resolved.grace === "none"
      ? null
      : resolved.grace === "short"
        ? copy.graceOperateShort
        : graceDeadlineLabel
          ? copy.graceOperate(graceDeadlineLabel, graceStatus)
          : null;

  const NoticeIcon =
    resolved.banner?.icon === "clock"
      ? Clock
      : resolved.banner?.icon === "card"
        ? CreditCard
        : AlertTriangle;

  return (
    <Card data-testid="billing-arrears-card">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 p-5">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-base">{copy.title}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {copy.openCount(data.openCount)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted-foreground">{copy.totalLabel}</p>
          <p className="text-lg font-semibold tabular-nums">
            {formatBillingPriceCents(data.totalOpenCents)}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-5 pt-0">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{copy.loading}</p>
        ) : (
          <>
            {resolved.banner ? (
              <Alert
                ref={noticeRef ?? localNoticeRef}
                variant="warning"
                role="status"
                tabIndex={-1}
                className={cn(
                  "[&>svg]:mt-0.5 [&>svg]:self-start [&>svg]:text-warning-soft-foreground",
                )}
                data-testid="billing-charge-notice"
              >
                <NoticeIcon className="h-4 w-4" aria-hidden />
                <div className="min-w-0">
                  <AlertTitle className="mb-0 text-sm font-semibold leading-5 tracking-normal text-foreground">
                    {resolved.banner.title}
                  </AlertTitle>
                  <AlertDescription className="text-[13px] leading-5">
                    {resolved.banner.body}
                  </AlertDescription>
                </div>
              </Alert>
            ) : null}

            <div ref={layoutRef} className="@container">
              {narrow ? null : (
              <div>
                <Table density="compact" className="table-fixed">
                  <colgroup>
                    <col className="w-[128px]" />
                    <col className="w-[94px]" />
                    <col className="w-[100px]" />
                    <col className="w-[136px]" />
                    <col className="w-[160px]" />
                  </colgroup>
                  <TableHeader>
                    <TableRow>
                      <TableHead className={HEAD_CLASS}>
                        {copy.columns.period}
                      </TableHead>
                      <TableHead className={cn(HEAD_CLASS, "text-right")}>
                        {copy.columns.amount}
                      </TableHead>
                      <TableHead className={HEAD_CLASS}>
                        {copy.columns.dueDate}
                      </TableHead>
                      <TableHead className={HEAD_CLASS}>
                        {copy.columns.invoice}
                      </TableHead>
                      <TableHead className={cn(HEAD_CLASS, "w-[160px]")}>
                        <span className="sr-only">{copy.columns.action}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.invoices.map((invoice) => {
                      const row = resolved.rows.find(
                        (item) => item.invoiceId === invoice.id,
                      );
                      const facts = invoiceFacts({ invoice, row });

                      return (
                        <TableRow key={invoice.id} className="align-top">
                          <TableCell
                            data-rail={row?.showRail ? "true" : undefined}
                            className={cn(
                              CELL_CLASS,
                              "whitespace-nowrap",
                              row?.showRail && RAIL_CLASS,
                            )}
                          >
                            <div className="space-y-0.5">
                              <span>
                                {formatBillingPeriodKeyLong(invoice.periodKey)}
                              </span>
                              {invoice.folio ? (
                                <p className="text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground/80">
                                    {billingCopy.saasInvoiceHistory.chargeFolioLabel}:{" "}
                                  </span>
                                  <span className="font-mono">{invoice.folio}</span>
                                </p>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              CELL_CLASS,
                              "whitespace-nowrap text-right tabular-nums",
                            )}
                          >
                            {formatBillingPriceCents(invoice.amountDueCents)}
                          </TableCell>
                          <TableCell className={CELL_CLASS}>
                            <DueBlock
                              duePrefix={facts.duePrefix}
                              dateLabel={facts.dateLabel}
                              statusLine={facts.statusLine}
                              underReview={facts.underReview}
                            />
                          </TableCell>
                          <TableCell className={CELL_CLASS}>
                            <FacturaBlock
                              invoiceId={invoice.id}
                              facturaLabel={facts.facturaLabel}
                              seriesFolio={facts.seriesFolio}
                              showSeries={facts.showSeries}
                              cfdi={facts.cfdi}
                            />
                          </TableCell>
                          <TableCell className={cn(CELL_CLASS, "text-right")}>
                            {row ? (
                              <RowAction
                                row={row}
                                disabled={busy}
                                onPay={() => pay(invoice, row, onPayInvoice)}
                                onConfirm={() =>
                                  pay(invoice, row, onConfirmInvoice)
                                }
                                onChangeCard={onChangeCard}
                              />
                            ) : null}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              )}

              {narrow ? (
              <div className="space-y-3 text-[13px] leading-5" data-testid="billing-arrears-stacked">
                {data.invoices.map((invoice) => {
                  const row = resolved.rows.find(
                    (item) => item.invoiceId === invoice.id,
                  );
                  const facts = invoiceFacts({ invoice, row });
                  return (
                    <div
                      key={invoice.id}
                      data-rail={row?.showRail ? "true" : undefined}
                      className={cn(
                        "space-y-2 rounded-md border border-border px-3 py-3",
                        row?.showRail && RAIL_CLASS,
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="whitespace-nowrap text-[13px]">
                            {formatBillingPeriodKeyLong(invoice.periodKey)}
                          </p>
                          {invoice.folio ? (
                            <p className="text-xs text-muted-foreground">
                              <span className="font-medium text-foreground/80">
                                {billingCopy.saasInvoiceHistory.chargeFolioLabel}:{" "}
                              </span>
                              <span className="font-mono">{invoice.folio}</span>
                            </p>
                          ) : null}
                        </div>
                        <p className="whitespace-nowrap text-[13px] tabular-nums">
                          {formatBillingPriceCents(invoice.amountDueCents)}
                        </p>
                      </div>
                      <DueBlock
                        duePrefix={facts.duePrefix}
                        dateLabel={facts.dateLabel}
                        statusLine={facts.statusLine}
                        underReview={facts.underReview}
                        stacked
                      />
                      <FacturaBlock
                        invoiceId={invoice.id}
                        facturaLabel={facts.facturaLabel}
                        seriesFolio={facts.seriesFolio}
                        showSeries={facts.showSeries}
                        cfdi={facts.cfdi}
                      />
                      {row ? (
                        <RowAction
                          row={row}
                          disabled={busy}
                          stacked
                          onPay={() => pay(invoice, row, onPayInvoice)}
                          onConfirm={() => pay(invoice, row, onConfirmInvoice)}
                          onChangeCard={onChangeCard}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
              ) : null}
            </div>

            {review.lines.length > 0 ? (
              <div
                ref={resolved.banner ? undefined : noticeRef}
                tabIndex={-1}
                className="space-y-1.5 text-sm outline-none"
                data-testid="billing-transfer-review"
              >
                {review.lines.map((line) => (
                  <p key={line.key}>
                    {line.before}
                    {line.amount ? (
                      <span className="font-mono">{line.amount}</span>
                    ) : null}
                    {line.between}
                    <strong className="font-semibold">
                      {line.strong}
                      {line.strongLink ? (
                        <>
                          <HowYouPayLink>{line.strongLink}</HowYouPayLink>.
                        </>
                      ) : null}
                    </strong>
                    {line.after}
                    {line.contact ? (
                      <>
                        <a
                          className="font-medium underline underline-offset-4"
                          href={`mailto:${billingCopy.contact.email}`}
                        >
                          {billingCopy.transferNotice.line.contact}
                        </a>
                        .
                      </>
                    ) : null}
                  </p>
                ))}
              </div>
            ) : null}

            {resolved.transferFooter &&
            transferDetailsReady &&
            !review.payRest &&
            !review.checkFirst ? (
              <p className="text-sm">
                {copy.transferWithDataBefore}
                <HowYouPayLink>{copy.transferWithDataLink}</HowYouPayLink>
                {copy.transferWithDataAfter}
              </p>
            ) : null}

            {resolved.transferFooter &&
            transferDetailsSettled &&
            !transferDetailsReady &&
            !review.checkFirst ? (
              <p className="text-sm">
                {copy.transferHint}{" "}
                <a
                  className="font-medium underline underline-offset-4"
                  href={`mailto:${billingCopy.contact.email}`}
                >
                  {copy.contactCta}
                </a>
              </p>
            ) : null}

            {graceText ? (
              <GraceLine
                text={graceText}
                deadlineLabel={
                  resolved.grace === "short" ? "" : graceDeadlineLabel
                }
                narrow={narrow}
                wrap={graceStatus === "overdue" && resolved.grace !== "short"}
              />
            ) : null}
          </>
        )}
      </CardContent>
      {toConfirm ? (
        <PayNotFoundChargeDialog
          open={confirmOpen && Boolean(rowToConfirm)}
          invoice={toConfirm.invoice}
          confirmLabel={toConfirm.label}
          onClose={() => setConfirmOpen(false)}
          onPay={() =>
            void run(
              toConfirm.invoice.id,
              rowToConfirm?.action === "confirm"
                ? onConfirmInvoice
                : onPayInvoice,
            )
          }
          onReview={() => focusHowYouPay(toConfirm.invoice.transferNotice?.id)}
        />
      ) : null}
    </Card>
  );
}
