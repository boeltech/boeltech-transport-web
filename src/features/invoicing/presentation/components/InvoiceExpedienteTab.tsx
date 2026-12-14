import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { InfoRow } from "@shared/ui/data-display";
import { Badge } from "@shared/ui/badge";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatDateTime } from "@shared/utils/dateUtils";
import type { Invoice } from "@features/invoicing/domain";
import {
  useConsultSatStatus,
  useDownloadCancellationReceipt,
  downloadCancellationReceiptFile,
  useOpenInvoicePdf,
  useDownloadInvoiceXml,
} from "@features/invoicing/application";
import { InvoiceDetailFiscalDossierBody } from "./InvoiceDetailFiscalLabels";
import { InvoiceStatusLabels } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail;
const expedienteCopy = copy.expediente;

export interface InvoiceExpedienteTabProps {
  invoice: Invoice;
  canConsultSat: boolean;
  isClientPortal?: boolean;
}

function canCancelLabel(invoice: Invoice): string {
  if (typeof invoice.canCancelInvoice === "boolean") {
    return invoice.canCancelInvoice
      ? expedienteCopy.canCancelYes
      : expedienteCopy.canCancelNo;
  }
  return expedienteCopy.canCancelUnknown;
}

/**
 * FA6 tab Expediente + A1-15 (IdCCP / certificados / relaciones) + X9 acuse + X7 Consultar.
 */
export function InvoiceExpedienteTab({
  invoice,
  canConsultSat,
  isClientPortal = false,
}: InvoiceExpedienteTabProps) {
  const { toast } = useToast();
  const showCancellation =
    invoice.status === "cancelled" ||
    invoice.status === "cancellation_pending";
  /** PRD D1: acuse descargable solo con cancelación efectiva ante el SAT. */
  const canDownloadReceipt = invoice.status === "cancelled";
  const serieFolio = `${invoice.serie}-${invoice.folio}`;
  const hasStampedXml = invoice.hasStampedXml ?? Boolean(invoice.xmlContent);

  const { mutate: consultSat, isPending: consulting } = useConsultSatStatus({
    onSuccess: (result) => {
      toast({
        title: expedienteCopy.satStatusHeading,
        description: result.syncedToCancelled
          ? expedienteCopy.satSyncedCancelled
          : result.message || expedienteCopy.satStillPending,
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: expedienteCopy.satStatusHeading,
        description: getErrorMessage(err),
      });
    },
  });

  const { mutate: downloadReceipt, isPending: downloading } =
    useDownloadCancellationReceipt({
      onSuccess: (receipt) => {
        downloadCancellationReceiptFile(receipt);
        toast({ title: expedienteCopy.receiptDownload });
      },
      onError: (err) => {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: string }).code ?? "")
            : "";
        const title =
          code === "PAC_UNAVAILABLE"
            ? expedienteCopy.receiptErrorPacUnavailable
            : code === "RECEIPT_NOT_READY"
              ? expedienteCopy.receiptErrorNotReady
              : code === "RECEIPT_MALFORMED"
                ? expedienteCopy.receiptErrorMalformed
                : expedienteCopy.receiptError;
        toast({
          variant: "destructive",
          title,
          description: getErrorMessage(err),
        });
      },
    });

  const { mutate: openPdf, isPending: openingPdf } = useOpenInvoicePdf({
    onError: (err) => {
      toast({
        variant: "destructive",
        title: expedienteCopy.filePdf,
        description: getErrorMessage(err),
      });
    },
  });

  const { mutate: downloadXml, isPending: downloadingXml } =
    useDownloadInvoiceXml({
      onError: (err) => {
        toast({
          variant: "destructive",
          title: expedienteCopy.fileXml,
          description: getErrorMessage(err),
        });
      },
    });

  const stampedRepPayments = invoice.payments.filter(
    (payment) => payment.repStatus === "stamped",
  );

  const satStatusLabel =
    invoice.status === "cancelled"
      ? copy.section.cancellation
      : invoice.status === "cancellation_pending"
        ? copy.section.cancellationPending
        : invoice.cfdiUuid
          ? expedienteCopy.satStatusVigente
          : InvoiceStatusLabels[invoice.status];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {isClientPortal
              ? copy.section.fiscalDossierClient
              : copy.section.fiscalDossier}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {isClientPortal
              ? copy.section.fiscalDossierHintClient
              : copy.section.fiscalDossierHint}
          </p>
        </CardHeader>
        <CardContent>
          <InvoiceDetailFiscalDossierBody invoice={invoice} />
        </CardContent>
      </Card>

      {!isClientPortal && invoice.cfdiUuid ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span>{expedienteCopy.satStatusHeading}</span>
              {canConsultSat ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={consulting}
                  onClick={() => consultSat(invoice.id)}
                >
                  {consulting
                    ? expedienteCopy.satStatusConsulting
                    : expedienteCopy.satStatusConsultNow}
                </Button>
              ) : null}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {expedienteCopy.satStatusHint}
            </p>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <InfoRow
              variant="inline"
              label={copy.label.satStatus}
              value={
                <Badge
                  variant={
                    invoice.status === "cancelled"
                      ? "neutral"
                      : invoice.status === "cancellation_pending"
                        ? "warning"
                        : "success"
                  }
                  tone="soft"
                  className="text-xs font-normal"
                >
                  {satStatusLabel}
                </Badge>
              }
            />
            <InfoRow
              variant="inline"
              label={expedienteCopy.canCancelLabel}
              value={canCancelLabel(invoice)}
            />
            <InfoRow
              variant="inline"
              label={expedienteCopy.lastConsultLabel}
              value={
                invoice.satCancellationCheckedAt ||
                invoice.satCancellationUpdatedAt
                  ? formatDateTime(
                      invoice.satCancellationCheckedAt ??
                        invoice.satCancellationUpdatedAt,
                    )
                  : expedienteCopy.lastConsultNever
              }
            />
            {invoice.satCancellationMessage ? (
              <p className="pt-1 text-muted-foreground">
                {invoice.satCancellationMessage}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {expedienteCopy.filesHeading}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span>{expedienteCopy.fileXml}</span>
            {hasStampedXml ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={downloadingXml}
                onClick={() =>
                  downloadXml({ id: invoice.id, serieFolio })
                }
              >
                {downloadingXml
                  ? expedienteCopy.receiptDownloading
                  : expedienteCopy.fileDownload}
              </Button>
            ) : (
              <span className="text-muted-foreground">
                {expedienteCopy.receiptNa}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>{expedienteCopy.filePdf}</span>
            {invoice.status !== "draft" ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={openingPdf}
                onClick={() => openPdf({ id: invoice.id, serieFolio })}
              >
                {openingPdf
                  ? expedienteCopy.receiptDownloading
                  : expedienteCopy.fileOpen}
              </Button>
            ) : (
              <span className="text-muted-foreground">
                {expedienteCopy.receiptNa}
              </span>
            )}
          </div>
          {stampedRepPayments.map((payment) => {
            const repLabel =
              payment.repNumParcialidad != null
                ? `P-${String(payment.repNumParcialidad).padStart(4, "0")}`
                : payment.repCfdiUuid?.slice(0, 8) ?? "REP";
            return (
              <div
                key={payment.id}
                className="flex items-center justify-between gap-3"
              >
                <span>{expedienteCopy.fileRep(repLabel)}</span>
                <span className="text-muted-foreground">
                  {expedienteCopy.fileXmlPdf}
                </span>
              </div>
            );
          })}
          <div className="flex items-center justify-between gap-3">
            <span>{expedienteCopy.receiptLabel}</span>
            {canDownloadReceipt && !isClientPortal ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={downloading}
                aria-label={expedienteCopy.receiptDownloadAria(serieFolio)}
                aria-busy={downloading}
                onClick={() => downloadReceipt(invoice.id)}
              >
                {downloading
                  ? expedienteCopy.receiptDownloading
                  : expedienteCopy.receiptDownload}
              </Button>
            ) : (
              <span className="text-muted-foreground">
                {expedienteCopy.receiptNa}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {showCancellation ? (
        <Card className="border-destructive/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-destructive">
              {invoice.status === "cancellation_pending"
                ? copy.section.cancellationPending
                : copy.section.cancellation}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {invoice.cancellationCode ? (
              <p>
                <span className="text-muted-foreground">
                  {copy.label.satReason}:{" "}
                </span>
                {invoice.cancellationCode}
              </p>
            ) : null}
            {invoice.cancellationReason ? (
              <p>
                <span className="text-muted-foreground">
                  {copy.label.description}:{" "}
                </span>
                {invoice.cancellationReason}
              </p>
            ) : null}
            <p>
              <span className="text-muted-foreground">{copy.label.date}: </span>
              {formatDateTime(
                invoice.status === "cancellation_pending"
                  ? invoice.satCancellationUpdatedAt
                  : invoice.cancelledAt,
              )}
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
