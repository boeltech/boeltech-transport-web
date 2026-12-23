import { Fragment, useState } from "react";
import { ChevronDown, History } from "lucide-react";
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  resolveTenantSaasCfdiDocuments,
  saasCfdiColumnCell,
  saasCfdiStatusTone,
  type SaasCfdiDocument,
} from "@shared/saas-cfdi";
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
import { useBillingPlanNarrow } from "../hooks/useBillingPlanNarrow";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import { SaasCfdiDocumentDownloads } from "./SaasCfdiDocumentDownloads";
import { SaasInvoiceDocumentsDetail } from "./SaasInvoiceDocumentsDetail";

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

function invoiceDocuments(invoice: BillingSaasInvoice): SaasCfdiDocument[] {
  if (invoice.status === "void") return [];
  return resolveTenantSaasCfdiDocuments(invoice.cfdi);
}

function incomeDocuments(documents: SaasCfdiDocument[]): SaasCfdiDocument[] {
  return documents.filter((doc) => doc.kind === "I");
}

function monthAriaLabel(periodKey: string): string {
  return formatBillingPeriodKeyLong(periodKey).toLocaleLowerCase("es-MX");
}

function InvoiceFacturaCell({ invoice }: { invoice: BillingSaasInvoice }) {
  const copy = billingCopy.saasInvoiceHistory;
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

  return (
    <div className="space-y-0.5">
      <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-0.5">
        <Badge
          tone="soft"
          variant={invoiceStatusBadgeVariant(cell.tone, statusView)}
          className="whitespace-nowrap"
        >
          {cell.label}
        </Badge>
        {showSeriesFolio ? (
          <span className="font-mono text-[13px]">{seriesFolio}</span>
        ) : null}
      </div>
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
  if (invoice.status === "void") return null;
  const documents = incomeDocuments(invoiceDocuments(invoice));
  return (
    <SaasCfdiDocumentDownloads
      invoiceId={invoice.id}
      cfdi={invoice.cfdi}
      documents={documents}
      stacked={stacked}
    />
  );
}

function DetailToggle({
  invoice,
  open,
  stacked,
  detailId,
  onToggle,
}: {
  invoice: BillingSaasInvoice;
  open: boolean;
  stacked: boolean;
  detailId: string;
  onToggle: () => void;
}) {
  const copy = billingCopy.saasInvoiceHistory;
  const month = monthAriaLabel(invoice.periodKey);
  const name = open ? copy.hideDetail(month) : copy.viewDetail(month);

  if (stacked) {
    return (
      <button
        type="button"
        className="ml-auto inline-flex h-11 items-center gap-1 text-[13px] font-medium"
        aria-expanded={open}
        aria-controls={detailId}
        aria-label={name}
        onClick={onToggle}
      >
        {open ? copy.hideDetailShort : copy.viewDetailShort}
        <ChevronDown
          className={cn("h-4 w-4", open && "rotate-180")}
          aria-hidden
        />
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-8 w-8 shrink-0 text-muted-foreground"
      aria-expanded={open}
      aria-controls={detailId}
      aria-label={name}
      onClick={onToggle}
    >
      <ChevronDown
        className={cn("h-4 w-4", open && "rotate-180")}
        aria-hidden
      />
    </Button>
  );
}

function HistoryPeriod({ invoice }: { invoice: BillingSaasInvoice }) {
  return (
    <div className="space-y-0.5">
      <span className="whitespace-nowrap">
        {formatBillingPeriodKeyLong(invoice.periodKey)}
      </span>
      {invoice.folio ? (
        <p className="whitespace-nowrap font-mono text-xs text-muted-foreground">
          {invoice.folio}
        </p>
      ) : null}
    </div>
  );
}

function HistoryPayment({ invoice }: { invoice: BillingSaasInvoice }) {
  const method = paymentMethodLabel(invoice);
  const dateIso = invoice.lastPayment?.paidAt ?? invoice.paidAt;
  const missingPayment =
    method === billingCopy.saasInvoiceHistory.methodUnknown && !dateIso;

  if (missingPayment) {
    return <span className="whitespace-nowrap">{method}</span>;
  }

  return (
    <div className="space-y-0.5">
      <span className="whitespace-nowrap">{method}</span>
      <p className="whitespace-nowrap text-xs text-muted-foreground">
        {collectedAtLabel(invoice)}
      </p>
    </div>
  );
}

function HistoryRowActions({
  invoice,
  documents,
  open,
  stacked,
  detailId,
  onToggle,
}: {
  invoice: BillingSaasInvoice;
  documents: SaasCfdiDocument[];
  open: boolean;
  stacked: boolean;
  detailId: string;
  onToggle: () => void;
}) {
  const hasDocuments = documents.length > 0;
  return (
    <div
      className={cn(
        "flex items-center",
        stacked ? "justify-start gap-1" : "justify-end",
      )}
    >
      <InvoiceDownloadActions invoice={invoice} stacked={stacked} />
      {hasDocuments ? (
        <DetailToggle
          invoice={invoice}
          open={open}
          stacked={stacked}
          detailId={detailId}
          onToggle={onToggle}
        />
      ) : null}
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
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
  const rows = invoices.filter(
    (invoice) => invoice.status === "paid" || invoice.status === "void",
  );

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
                  <col className="w-[90px]" />
                  <col className="w-[100px]" />
                  <col className="w-[191px]" />
                  <col className="w-[113px]" />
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
                    <TableHead className={cn(HEAD_CLASS, "w-[113px]")} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((invoice) => {
                    const lines = reversalLines(invoice);
                    const documents = invoiceDocuments(invoice);
                    const open = openIds.has(invoice.id);
                    const detailId = `billing-history-detail-${invoice.id}`;
                    const monthLabel = formatBillingPeriodKeyLong(
                      invoice.periodKey,
                    );
                    return (
                      <Fragment key={invoice.id}>
                        <TableRow
                          className={cn(
                            (lines.length > 0 || open) && "border-b-0",
                          )}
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
                          <TableCell className={cn(CELL_CLASS, "pr-1")}>
                            <InvoiceFacturaCell invoice={invoice} />
                          </TableCell>
                          <TableCell className={cn(CELL_CLASS, "px-0 text-right")}>
                            <HistoryRowActions
                              invoice={invoice}
                              documents={documents}
                              open={open}
                              stacked={false}
                              detailId={detailId}
                              onToggle={() => toggleOpen(invoice.id)}
                            />
                          </TableCell>
                        </TableRow>
                        {lines.length > 0 ? (
                          <TableRow
                            data-testid="billing-history-reversal"
                            className={cn(open && "border-b-0")}
                          >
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
                        {open && documents.length > 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="px-2 pb-3 pt-0">
                              <SaasInvoiceDocumentsDetail
                                id={detailId}
                                invoiceId={invoice.id}
                                documents={documents}
                                pendingComplement={
                                  invoice.cfdi?.statusView === "credit_open"
                                }
                                monthLabel={monthLabel}
                              />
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
                const documents = invoiceDocuments(invoice);
                const open = openIds.has(invoice.id);
                const detailId = `billing-history-detail-${invoice.id}`;
                const monthLabel = formatBillingPeriodKeyLong(invoice.periodKey);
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
                      <HistoryRowActions
                        invoice={invoice}
                        documents={documents}
                        open={open}
                        stacked
                        detailId={detailId}
                        onToggle={() => toggleOpen(invoice.id)}
                      />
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
                    {open && documents.length > 0 ? (
                      <SaasInvoiceDocumentsDetail
                        id={detailId}
                        invoiceId={invoice.id}
                        documents={documents}
                        pendingComplement={
                          invoice.cfdi?.statusView === "credit_open"
                        }
                        monthLabel={monthLabel}
                        stacked
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
            ) : null}
          </div>
        )}
        </div>
      </CardContent>
    </Card>
  );
}
