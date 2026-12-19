import { useRef, useState, type Ref } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  saasCfdiStatusLabel,
} from "@shared/saas-cfdi";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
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
import type { BillingArrears } from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import {
  resolveChargeNotice,
  type ChargeNoticeOverlay,
  type ChargeRowView,
} from "../utils/chargeNotice";

interface BillingArrearsCardProps {
  data: BillingArrears;
  isLoading?: boolean;
  graceDeadlineLabel?: string;
  canUpdate?: boolean;
  overlay?: ChargeNoticeOverlay;
  payingInvoiceId?: string | null;
  noticeRef?: Ref<HTMLDivElement>;
  onPayInvoice?: (invoiceId: string) => void | Promise<void>;
  onConfirmInvoice?: (invoiceId: string) => void | Promise<void>;
  onChangeCard?: () => void;
}

function PendingInvoiceDocs({
  invoiceId,
  cfdi,
}: {
  invoiceId: string;
  cfdi: BillingArrears["invoices"][number]["cfdi"];
}) {
  const copy = billingCopy.saasInvoiceHistory;
  const { error: toastError, success: toastSuccess } = useToast();
  const [busy, setBusy] = useState<"pdf" | "xml" | null>(null);
  if (!cfdi) return null;
  const cfdiId = cfdi.id?.trim() || null;
  const canPdf = Boolean(cfdi.hasPdf && cfdiId);
  const canXml = Boolean(cfdi.hasXml && cfdiId);
  if (!canPdf && !canXml) return null;

  const download = async (kind: "pdf" | "xml") => {
    if (!cfdiId) return;
    setBusy(kind);
    try {
      if (kind === "pdf") {
        await billingApi.downloadSaasCfdiPdf(invoiceId, cfdiId);
      } else {
        await billingApi.downloadSaasCfdiXml(invoiceId, cfdiId);
      }
      toastSuccess(copy.downloadStarted);
    } catch (error) {
      toastError(getErrorMessage(error) || copy.downloadError);
    } finally {
      setBusy(null);
    }
  };

  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {canPdf ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => void download("pdf")}
        >
          {busy === "pdf" ? copy.downloading : copy.downloadPdf}
        </Button>
      ) : null}
      {canXml ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => void download("xml")}
        >
          {busy === "xml" ? copy.downloading : copy.downloadXml}
        </Button>
      ) : null}
    </span>
  );
}

function RowAction({
  row,
  disabled,
  onPay,
  onConfirm,
  onChangeCard,
}: {
  row: ChargeRowView;
  disabled: boolean;
  onPay?: () => void;
  onConfirm?: () => void;
  onChangeCard?: () => void;
}) {
  if (row.action === "none" || !row.actionLabel) return null;

  if (row.action === "confirming") {
    return (
      <p className="flex items-center justify-end gap-1.5 text-sm text-muted-foreground">
        <Clock className="h-4 w-4" aria-hidden />
        {row.actionLabel}
      </p>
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
      variant={row.primary && !opening ? "default" : "outline"}
      disabled={disabled || opening}
      className={cn(
        "min-h-11 w-full sm:min-h-8 sm:w-auto",
        opening && "shadow-none",
      )}
      onClick={handleClick}
    >
      {row.actionLabel}
    </Button>
  );
}

export function BillingArrearsCard({
  data,
  isLoading = false,
  graceDeadlineLabel = "",
  canUpdate = false,
  overlay,
  payingInvoiceId = null,
  noticeRef,
  onPayInvoice,
  onConfirmInvoice,
  onChangeCard,
}: BillingArrearsCardProps) {
  const copy = billingCopy.arrears;
  const [localPayingId, setLocalPayingId] = useState<string | null>(null);
  const localNoticeRef = useRef<HTMLDivElement>(null);
  const activePayingId = payingInvoiceId ?? localPayingId;
  const resolved = resolveChargeNotice({
    arrears: data,
    canUpdate,
    overlay,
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

  const graceText =
    resolved.grace === "none"
      ? null
      : resolved.grace === "short"
        ? copy.graceOperateShort
        : graceDeadlineLabel
          ? copy.graceOperate(graceDeadlineLabel)
          : null;

  const NoticeIcon =
    resolved.banner?.icon === "clock" ? Clock : AlertTriangle;

  return (
    <Card data-testid="billing-arrears-card">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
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
      <CardContent className="space-y-3">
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
                  "min-h-[66px] [&>svg]:mt-0.5 [&>svg]:self-start [&>svg]:text-warning-soft-foreground",
                )}
                data-testid="billing-charge-notice"
              >
                <NoticeIcon className="h-4 w-4" aria-hidden />
                <div className="min-w-0 space-y-1">
                  <AlertTitle className="mb-0 text-sm leading-none">
                    {resolved.banner.title}
                  </AlertTitle>
                  <AlertDescription className="text-[13px] leading-normal">
                    {resolved.banner.body}
                  </AlertDescription>
                </div>
              </Alert>
            ) : null}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {copy.columns.period}
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-right">
                      {copy.columns.amount}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {copy.columns.dueDate}
                    </TableHead>
                    <TableHead>{copy.columns.invoice}</TableHead>
                    <TableHead className="w-[160px]">
                      <span className="sr-only">{copy.columns.action}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.invoices.map((invoice) => {
                    const row = resolved.rows.find(
                      (item) => item.invoiceId === invoice.id,
                    );
                    const dateLabel = invoice.dueDate
                      ? formatDate(invoice.dueDate)
                      : null;
                    const isOverdue = invoice.daysOverdue > 0;
                    const dueLine = dateLabel
                      ? isOverdue
                        ? copy.overdueOn(dateLabel)
                        : copy.dueOn(dateLabel)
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
                    const seriesFolio = formatSaasCfdiSeriesFolio(
                      cfdi?.series,
                      cfdi?.folio,
                    );
                    const showSeries =
                      Boolean(
                        statusView &&
                          isSaasCfdiStampedStatusView(statusView) &&
                          seriesFolio,
                      );

                    return (
                      <TableRow
                        key={invoice.id}
                        className={cn(
                          "align-top",
                          row?.showRail &&
                            "border-l-[3px] border-l-warning",
                        )}
                      >
                        <TableCell className="whitespace-nowrap">
                          <div className="space-y-0.5">
                            <span>
                              {formatBillingPeriodKeyLong(invoice.periodKey)}
                            </span>
                            {invoice.folio ? (
                              <p className="font-mono text-xs text-muted-foreground">
                                {invoice.folio}
                              </p>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {formatBillingPriceCents(invoice.amountDueCents)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {dueLine ? (
                            <div className="space-y-0.5">
                              <span>{dueLine}</span>
                              {statusLine ? (
                                <p className="text-xs text-muted-foreground">
                                  {statusLine}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            statusLine
                          )}
                        </TableCell>
                        <TableCell>
                          {facturaLabel ? (
                            <div className="space-y-0.5">
                              <Badge tone="soft" variant="info">
                                {facturaLabel}
                              </Badge>
                              {showSeries ? (
                                <p className="font-mono text-xs text-muted-foreground">
                                  {seriesFolio}
                                </p>
                              ) : null}
                              <PendingInvoiceDocs
                                invoiceId={invoice.id}
                                cfdi={cfdi}
                              />
                            </div>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {row ? (
                            <RowAction
                              row={row}
                              disabled={busy}
                              onPay={() =>
                                void run(invoice.id, onPayInvoice)
                              }
                              onConfirm={() =>
                                void run(invoice.id, onConfirmInvoice)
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

            {resolved.transferFooter ? (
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
              <p className="text-sm text-muted-foreground">{graceText}</p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
