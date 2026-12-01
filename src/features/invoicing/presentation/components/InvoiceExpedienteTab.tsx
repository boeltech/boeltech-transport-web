import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatDateTime } from "@shared/utils/dateUtils";
import type { Invoice } from "@features/invoicing/domain";
import {
  useConsultSatStatus,
  useDownloadCancellationReceipt,
  downloadCancellationReceiptFile,
} from "@features/invoicing/application";
import { InvoiceDetailFiscalDossierBody } from "./InvoiceDetailFiscalLabels";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail;

export interface InvoiceExpedienteTabProps {
  invoice: Invoice;
  canConsultSat: boolean;
  isClientPortal?: boolean;
}

/**
 * FA6 tab Expediente + X9 acuse + X7 Consultar ahora (sat-status).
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

  const { mutate: consultSat, isPending: consulting } = useConsultSatStatus({
    onSuccess: (result) => {
      toast({
        title: copy.expediente.satStatusHeading,
        description: result.syncedToCancelled
          ? copy.expediente.satSyncedCancelled
          : result.message || copy.expediente.satStillPending,
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: copy.expediente.satStatusHeading,
        description: getErrorMessage(err),
      });
    },
  });

  const { mutate: downloadReceipt, isPending: downloading } =
    useDownloadCancellationReceipt({
      onSuccess: (receipt) => {
        downloadCancellationReceiptFile(receipt);
        toast({ title: copy.expediente.receiptDownload });
      },
      onError: (err) => {
        toast({
          variant: "destructive",
          title: copy.expediente.receiptError,
          description: getErrorMessage(err),
        });
      },
    });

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
              <span>{copy.expediente.satStatusHeading}</span>
              {canConsultSat ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={consulting}
                  onClick={() => consultSat(invoice.id)}
                >
                  {consulting
                    ? copy.expediente.satStatusConsulting
                    : copy.expediente.satStatusConsultNow}
                </Button>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">{copy.label.satStatus}: </span>
              {invoice.status === "cancelled"
                ? copy.section.cancellation
                : invoice.status === "cancellation_pending"
                  ? copy.section.cancellationPending
                  : "Vigente"}
            </p>
            {invoice.satCancellationMessage ? (
              <p className="text-muted-foreground">
                {invoice.satCancellationMessage}
              </p>
            ) : null}
            {invoice.satCancellationUpdatedAt ? (
              <p className="text-xs text-muted-foreground">
                Última consulta{" "}
                {formatDateTime(invoice.satCancellationUpdatedAt)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {copy.expediente.filesHeading}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span>{copy.expediente.receiptLabel}</span>
            {showCancellation && !isClientPortal ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={downloading}
                onClick={() => downloadReceipt(invoice.id)}
              >
                {downloading
                  ? copy.expediente.receiptDownloading
                  : copy.expediente.receiptDownload}
              </Button>
            ) : (
              <span className="text-muted-foreground">
                {copy.expediente.receiptNa}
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
