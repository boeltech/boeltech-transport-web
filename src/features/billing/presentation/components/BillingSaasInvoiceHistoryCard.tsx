import { useState } from "react";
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
import { formatDate } from "@shared/utils/dateUtils";
import type { BillingSaasInvoice } from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKey,
  formatBillingPriceCents,
} from "../utils/billingFormatters";

interface BillingSaasInvoiceHistoryCardProps {
  invoices: BillingSaasInvoice[];
  isLoading?: boolean;
  isError?: boolean;
}

function paymentMethodLabel(invoice: BillingSaasInvoice): string {
  const copy = billingCopy.saasInvoiceHistory;
  const last4 = invoice.lastPayment?.cardLast4?.trim();
  if (last4) return copy.cardLast4(last4);
  const method = invoice.lastPayment?.method;
  if (!method) return copy.methodUnknown;
  return copy.methods[method] ?? copy.methodUnknown;
}

function reversalLines(invoice: BillingSaasInvoice): string[] {
  const copy = billingCopy.saasInvoiceHistory;
  const lines: string[] = [];
  for (const reversal of invoice.reversals ?? []) {
    const amount = formatBillingPriceCents(reversal.amountCents);
    if (reversal.kind === "refund") {
      if (reversal.coveredByCreditNote) continue;
      const dateLabel = formatDate(reversal.at);
      lines.push(
        reversal.duplicate
          ? copy.duplicateRefunded(amount, dateLabel)
          : copy.refunded(amount, dateLabel),
      );
      continue;
    }
    if (reversal.status === "open") {
      lines.push(copy.disputeOpen(formatDate(reversal.at)));
      continue;
    }
    const closed = formatDate(reversal.closedAt ?? reversal.at);
    if (reversal.status === "won") {
      lines.push(copy.disputeWon(closed));
    } else if (reversal.status === "lost") {
      lines.push(copy.disputeLost(amount, closed));
    }
  }
  return lines;
}

function collectedAtLabel(invoice: BillingSaasInvoice): string {
  return formatDate(invoice.lastPayment?.paidAt ?? invoice.paidAt);
}

function invoiceStatusBadgeVariant(
  tone: ReturnType<typeof saasCfdiStatusTone>,
): "success" | "warning" | "destructive" | "neutral" | "info" {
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

function InvoiceFacturaCell({ invoice }: { invoice: BillingSaasInvoice }) {
  const copy = billingCopy.saasInvoiceHistory;
  const { success: toastSuccess } = useToast();
  if (invoice.status === "void") {
    return (
      <div className="space-y-0.5">
        <Badge tone="soft" variant="neutral">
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
      <Badge tone="soft" variant={invoiceStatusBadgeVariant(cell.tone)}>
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
            {uuid}
          </button>
        </p>
      ) : null}
      {cell.note ? (
        <p className="text-xs text-muted-foreground">{cell.note}</p>
      ) : null}
    </div>
  );
}

function InvoiceDownloadActions({ invoice }: { invoice: BillingSaasInvoice }) {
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
      <p className="text-right text-xs text-muted-foreground">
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
    <div className="flex flex-wrap justify-end gap-1">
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
    </div>
  );
}

export function BillingSaasInvoiceHistoryCard({
  invoices,
  isLoading = false,
  isError = false,
}: BillingSaasInvoiceHistoryCardProps) {
  const copy = billingCopy.saasInvoiceHistory;
  const rows = invoices.filter(
    (invoice) => invoice.status === "paid" || invoice.status === "void",
  );

  return (
    <Card data-testid="billing-saas-invoice-history">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4" />
          {copy.title}
        </CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{copy.columns.period}</TableHead>
                  <TableHead className="text-right">{copy.columns.amount}</TableHead>
                  <TableHead>{copy.columns.payment}</TableHead>
                  <TableHead>{copy.columns.invoice}</TableHead>
                  <TableHead className="w-[150px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <span>{formatBillingPeriodKey(invoice.periodKey)}</span>
                        {invoice.folio ? (
                          <p className="font-mono text-xs text-muted-foreground">
                            <span className="font-sans font-medium text-foreground/80">
                              {copy.chargeFolioLabel}:{" "}
                            </span>
                            {invoice.folio}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBillingPriceCents(invoice.totalCents)}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <span className="whitespace-nowrap">
                          {paymentMethodLabel(invoice)}
                        </span>
                        <p className="whitespace-nowrap text-xs text-muted-foreground">
                          {collectedAtLabel(invoice)}
                        </p>
                        {reversalLines(invoice).map((line) => (
                          <p
                            key={line}
                            className="text-xs text-muted-foreground"
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <InvoiceFacturaCell invoice={invoice} />
                    </TableCell>
                    <TableCell className="text-right">
                      <InvoiceDownloadActions invoice={invoice} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{copy.footer}</p>
      </CardContent>
    </Card>
  );
}
