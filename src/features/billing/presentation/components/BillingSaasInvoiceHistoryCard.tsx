import { Fragment, useState } from "react";
import { History } from "lucide-react";
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  saasCfdiColumnCell,
  saasCfdiStatusTone,
} from "@shared/saas-cfdi";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import { EmptyState } from "@shared/ui/feedback-states";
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
import type { BillingSaasInvoice } from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";
import { useBillingPlanNarrow } from "../hooks/useBillingPlanNarrow";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";

interface BillingSaasInvoiceHistoryCardProps {
  invoices: BillingSaasInvoice[];
  isLoading?: boolean;
  isError?: boolean;
}

const HEAD_CLASS =
  "h-9 whitespace-nowrap bg-muted px-2 text-xs first:pl-2";
const CELL_CLASS = "px-2 py-2.5 text-[13px] align-top first:pl-2";

function paymentMethodLabel(invoice: BillingSaasInvoice): string {
  const copy = billingCopy.saasInvoiceHistory;
  const last4 = invoice.lastPayment?.cardLast4?.trim();
  if (last4) return copy.cardLast4(last4);
  const method = invoice.lastPayment?.method;
  if (!method) return copy.methodUnknown;
  return copy.methods[method] ?? copy.methodUnknown;
}

interface ReversalLine {
  text: string;
  amount: string | null;
  date: string | null;
}

function reversalLines(invoice: BillingSaasInvoice): ReversalLine[] {
  const copy = billingCopy.saasInvoiceHistory;
  const lines: ReversalLine[] = [];
  for (const reversal of invoice.reversals ?? []) {
    const amount = formatBillingPriceCents(reversal.amountCents);
    if (reversal.kind === "refund") {
      if (reversal.status !== "open" && reversal.status !== "done") continue;
      if (reversal.status === "done" && reversal.coveredByCreditNote) continue;
      const dateLabel = formatDate(reversal.at);
      if (reversal.status === "open") {
        lines.push({
          text: reversal.duplicate
            ? copy.duplicateRefundOpen(amount, dateLabel)
            : copy.refundOpen(amount, dateLabel),
          amount,
          date: dateLabel,
        });
        continue;
      }
      lines.push({
        text: reversal.duplicate
          ? copy.duplicateRefunded(amount, dateLabel)
          : copy.refunded(amount, dateLabel),
        amount,
        date: dateLabel,
      });
      continue;
    }
    if (reversal.status === "open") {
      const dateLabel = formatDate(reversal.at);
      lines.push({
        text: copy.disputeOpen(dateLabel),
        amount: null,
        date: dateLabel,
      });
      continue;
    }
    const closed = formatDate(reversal.closedAt ?? reversal.at);
    if (reversal.status === "won") {
      lines.push({
        text: copy.disputeWon(closed),
        amount: null,
        date: closed,
      });
    } else if (reversal.status === "lost") {
      lines.push({
        text: copy.disputeLost(amount, closed),
        amount,
        date: closed,
      });
    }
  }
  return lines;
}

function ReversalText({
  line,
  nowrap,
}: {
  line: ReversalLine;
  nowrap: boolean;
}) {
  if (nowrap) {
    return (
      <p className="whitespace-nowrap text-xs leading-4 text-muted-foreground">
        {line.text}
      </p>
    );
  }

  const tokens = [line.amount, line.date].filter(
    (token): token is string => Boolean(token),
  );
  if (tokens.length === 0) {
    return (
      <p className="text-xs leading-4 text-muted-foreground">{line.text}</p>
    );
  }

  const parts: { value: string; nowrap: boolean }[] = [];
  let rest = line.text;
  while (rest.length > 0) {
    let nextIndex = -1;
    let nextToken = "";
    for (const token of tokens) {
      const index = rest.indexOf(token);
      if (index >= 0 && (nextIndex < 0 || index < nextIndex)) {
        nextIndex = index;
        nextToken = token;
      }
    }
    if (nextIndex < 0) {
      parts.push({ value: rest, nowrap: false });
      break;
    }
    if (nextIndex > 0) {
      parts.push({ value: rest.slice(0, nextIndex), nowrap: false });
    }
    parts.push({ value: nextToken, nowrap: true });
    rest = rest.slice(nextIndex + nextToken.length);
  }

  return (
    <p className="text-xs leading-4 text-muted-foreground">
      {parts.map((part, index) =>
        part.nowrap ? (
          <span key={`${part.value}-${index}`} className="whitespace-nowrap">
            {part.value}
          </span>
        ) : (
          <span key={`${part.value}-${index}`}>{part.value}</span>
        ),
      )}
    </p>
  );
}

function collectedAtLabel(invoice: BillingSaasInvoice): string {
  return formatDate(invoice.lastPayment?.paidAt ?? invoice.paidAt);
}

function invoiceStatusBadgeVariant(
  tone: ReturnType<typeof saasCfdiStatusTone>,
  statusView?: string,
): "success" | "warning" | "destructive" | "neutral" | "info" {
  if (statusView === "with_credit_note") return "info";
  switch (tone) {
    case "ok":
      return "success";
    case "warn":
      return "warning";
    case "danger":
      return "destructive";
    default:
      return "neutral";
  }
}

function InvoiceNote({ note }: { note: string }) {
  const splitAt = note.lastIndexOf(" · ");
  if (splitAt < 0) {
    return <p className="text-xs text-muted-foreground">{note}</p>;
  }
  return (
    <p className="text-xs text-muted-foreground">
      <span className="whitespace-nowrap">{note.slice(0, splitAt)}</span>
      <span className="whitespace-nowrap">{` · ${note.slice(splitAt + 3)}`}</span>
    </p>
  );
}

function InvoiceFacturaCell({ invoice }: { invoice: BillingSaasInvoice }) {
  const copy = billingCopy.saasInvoiceHistory;
  const { success: toastSuccess } = useToast();
  if (invoice.status === "void") {
    return (
      <div className="space-y-0.5">
        <Badge tone="soft" variant="neutral" className="whitespace-nowrap">
          {copy.status.void}
        </Badge>
      </div>
    );
  }
  const cell = saasCfdiColumnCell(invoice.cfdi ?? null, "tenant");
  const statusView = invoice.cfdi?.statusView;
  const seriesFolio = formatSaasCfdiSeriesFolio(
    invoice.cfdi?.series,
    invoice.cfdi?.folio,
  );
  // Q1=A / PRD D1: Serie·Folio solo en familia stamped (defense aunque API filtre).
  const showSeriesFolio =
    Boolean(statusView && isSaasCfdiStampedStatusView(statusView) && seriesFolio);
  const uuid = invoice.cfdi?.uuid?.trim() || null;

  const copyUuid = async () => {
    if (!uuid || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(uuid);
      toastSuccess(copy.uuidCopied);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-0.5">
      <Badge
        tone="soft"
        variant={invoiceStatusBadgeVariant(cell.tone, statusView)}
        className="whitespace-nowrap"
      >
        {cell.label}
      </Badge>
      {showSeriesFolio ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">{copy.seriesFolioLabel}: </span>
          <span className="font-mono">{seriesFolio}</span>
        </p>
      ) : null}
      {uuid ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">{copy.uuidLabel}: </span>
          <button
            type="button"
            className="font-mono underline-offset-2 hover:underline"
            onClick={() => void copyUuid()}
            aria-label={copy.copyUuid}
            title={copy.copyUuid}
          >
            <span className="break-all">{uuid}</span>
          </button>
        </p>
      ) : null}
      {cell.note ? <InvoiceNote note={cell.note} /> : null}
    </div>
  );
}

function InvoiceDownloadActions({
  invoice,
  stacked = false,
}: {
  invoice: BillingSaasInvoice;
  stacked?: boolean;
}) {
  const copy = billingCopy.saasInvoiceHistory;
  const { error: toastError, success: toastSuccess } = useToast();
  const [busy, setBusy] = useState<"pdf" | "xml" | null>(null);
  const cfdi = invoice.cfdi;
  if (!cfdi || invoice.status === "void") return null;

  const cfdiId = cfdi.id?.trim() || null;
  const canPdf = Boolean(cfdi.hasPdf && cfdiId);
  const canXml = Boolean(cfdi.hasXml && cfdiId);
  if (!cfdi.hasPdf && !cfdi.hasXml) return null;

  // PRD D2: has_* sin id → mensaje terciario; nunca botón disabled que parezca texto.
  if (!cfdiId) {
    return (
      <p
        className={cn(
          "text-xs text-muted-foreground",
          stacked ? "text-left" : "text-right",
        )}
      >
        {copy.downloadAvailableSoon}
      </p>
    );
  }

  if (!canPdf && !canXml) return null;

  const download = async (kind: "pdf" | "xml") => {
    setBusy(kind);
    try {
      if (kind === "pdf") {
        await billingApi.downloadSaasCfdiPdf(invoice.id, cfdiId);
      } else {
        await billingApi.downloadSaasCfdiXml(invoice.id, cfdiId);
      }
      toastSuccess(copy.downloadStarted);
    } catch (error) {
      toastError(getErrorMessage(error) || copy.downloadError);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-nowrap gap-1",
        stacked ? "justify-start" : "justify-end",
      )}
    >
      {canPdf ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-11 px-2 sm:min-h-8"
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
          className="min-h-11 px-2 sm:min-h-8"
          disabled={busy !== null}
          onClick={() => void download("xml")}
        >
          {busy === "xml" ? copy.downloading : copy.downloadXml}
        </Button>
      ) : null}
    </div>
  );
}

function HistoryPeriod({ invoice }: { invoice: BillingSaasInvoice }) {
  return (
    <div className="space-y-0.5">
      <span className="whitespace-nowrap">
        {formatBillingPeriodKeyLong(invoice.periodKey)}
      </span>
      {invoice.folio ? (
        <p className="font-mono text-xs whitespace-nowrap text-muted-foreground">
          {invoice.folio}
        </p>
      ) : null}
    </div>
  );
}

function HistoryPayment({ invoice }: { invoice: BillingSaasInvoice }) {
  return (
    <div className="space-y-0.5">
      <span className="whitespace-nowrap">{paymentMethodLabel(invoice)}</span>
      <p className="whitespace-nowrap text-xs text-muted-foreground">
        {collectedAtLabel(invoice)}
      </p>
    </div>
  );
}

export function BillingSaasInvoiceHistoryCard({
  invoices,
  isLoading = false,
  isError = false,
}: BillingSaasInvoiceHistoryCardProps) {
  const copy = billingCopy.saasInvoiceHistory;
  const { ref: layoutRef, narrow } = useBillingPlanNarrow();
  const rows = invoices.filter(
    (invoice) => invoice.status === "paid" || invoice.status === "void",
  );

  return (
    <Card data-testid="billing-saas-invoice-history">
      <CardHeader className="p-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4" />
          {copy.title}
        </CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-5 pt-0">
        <div ref={layoutRef} className="@container min-w-0">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{copy.loading}</p>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">{copy.unavailable}</p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<History className="h-10 w-10" />}
            title={copy.emptyTitle}
            description={copy.empty}
            size="sm"
          />
        ) : (
          <div>
            {narrow ? null : (
            <div>
              <Table density="compact" className="table-fixed">
                <colgroup>
                  <col className="w-[124px]" />
                  <col className="w-[94px]" />
                  <col className="w-[114px]" />
                  <col className="w-[170px]" />
                  <col className="w-[116px]" />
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
                      {copy.columns.payment}
                    </TableHead>
                    <TableHead className={HEAD_CLASS}>
                      {copy.columns.invoice}
                    </TableHead>
                    <TableHead className={cn(HEAD_CLASS, "w-[116px]")} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((invoice) => {
                    const lines = reversalLines(invoice);
                    return (
                      <Fragment key={invoice.id}>
                        <TableRow
                          className={cn(lines.length > 0 && "border-b-0")}
                        >
                          <TableCell className={CELL_CLASS}>
                            <HistoryPeriod invoice={invoice} />
                          </TableCell>
                          <TableCell
                            className={cn(
                              CELL_CLASS,
                              "whitespace-nowrap text-right tabular-nums",
                            )}
                          >
                            {formatBillingPriceCents(invoice.totalCents)}
                          </TableCell>
                          <TableCell className={CELL_CLASS}>
                            <HistoryPayment invoice={invoice} />
                          </TableCell>
                          <TableCell className={CELL_CLASS}>
                            <InvoiceFacturaCell invoice={invoice} />
                          </TableCell>
                          <TableCell className={cn(CELL_CLASS, "text-right")}>
                            <InvoiceDownloadActions invoice={invoice} />
                          </TableCell>
                        </TableRow>
                        {lines.length > 0 ? (
                          <TableRow data-testid="billing-history-reversal">
                            <TableCell className={CELL_CLASS} />
                            <TableCell className={CELL_CLASS} />
                            <TableCell
                              colSpan={3}
                              className="px-2 pt-1 pb-3 text-xs leading-4 text-muted-foreground"
                            >
                              {lines.map((line) => (
                                <ReversalText
                                  key={line.text}
                                  line={line}
                                  nowrap
                                />
                              ))}
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            )}

            {narrow ? (
            <div className="min-w-0 space-y-3 text-[13px] leading-5" data-testid="billing-history-stacked">
              {rows.map((invoice) => {
                const lines = reversalLines(invoice);
                return (
                  <div
                    key={invoice.id}
                    className="min-w-0 space-y-2 rounded-md border border-border px-3 py-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <HistoryPeriod invoice={invoice} />
                      <p className="whitespace-nowrap text-[13px] tabular-nums">
                        {formatBillingPriceCents(invoice.totalCents)}
                      </p>
                    </div>
                    <HistoryPayment invoice={invoice} />
                    <div className="min-w-0 space-y-1">
                      <InvoiceFacturaCell invoice={invoice} />
                      <InvoiceDownloadActions invoice={invoice} stacked />
                    </div>
                    {lines.length > 0 ? (
                      <div data-testid="billing-history-reversal">
                        {lines.map((line) => (
                          <ReversalText
                            key={line.text}
                            line={line}
                            nowrap={false}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            ) : null}
          </div>
        )}
        </div>
        <p className="text-xs text-muted-foreground">{copy.footer}</p>
      </CardContent>
    </Card>
  );
}
