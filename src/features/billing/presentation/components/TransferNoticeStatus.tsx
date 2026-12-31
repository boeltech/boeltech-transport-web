import type { ReactNode } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { useToast } from "@shared/hooks";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { formatDate } from "@shared/utils/dateUtils";
import { useDownloadTransferReceipt } from "../../application/hooks/useTransferNotices";
import type { BillingTransferNotice } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { formatBillingPriceCents } from "../utils/billingFormatters";
import {
  transferNoticeAlertId,
  type TransferNoticeView,
} from "../utils/transferNotice";

interface TransferNoticeStatusProps {
  views: TransferNoticeView[];
  /** Sin esta función no se muestra «Corregir aviso». */
  onCorrect?: (notice: BillingTransferNotice) => void;
  /** Acción de la tarjeta guardada; va junto a las del último aviso. */
  cardAction?: ReactNode;
}

const ACTION_CLASS = "min-h-11 sm:min-h-8";

function Fact({
  label,
  mono = false,
  touch = false,
  children,
}: {
  label: string;
  mono?: boolean;
  /** Trae un botón: el renglón mide lo que se toca y todo va al centro. */
  touch?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <dt
        className={cn("text-muted-foreground", touch && "flex items-center")}
      >
        {label}
      </dt>
      <dd
        className={cn(
          "min-w-0 text-foreground",
          mono ? "break-all font-mono" : "[overflow-wrap:anywhere]",
          touch && "flex items-center",
        )}
      >
        {children}
      </dd>
    </>
  );
}

function ReceiptButton({
  noticeId,
  fileName,
}: {
  noticeId: string;
  fileName: string;
}) {
  const { error: toastError } = useToast();
  const download = useDownloadTransferReceipt();
  return (
    <button
      type="button"
      className="min-h-11 cursor-pointer rounded-sm text-left underline underline-offset-4 [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:min-h-0"
      disabled={download.isPending}
      aria-busy={download.isPending}
      onClick={() =>
        download.mutate(noticeId, {
          onError: () =>
            toastError(billingCopy.saasInvoiceHistory.downloadError),
        })
      }
    >
      {fileName}
    </button>
  );
}

/** Transferencias que la cuenta ya avisó, con la respuesta de Boeltech. */
export function TransferNoticeStatus({
  views,
  onCorrect,
  cardAction = null,
}: TransferNoticeStatusProps) {
  const copy = billingCopy.transferNotice;
  if (views.length === 0) return null;

  /** Una sola acción sólida en la tarjeta: la del primer aviso que la pide. */
  const solidId = views.find(({ notice }) => notice.status !== "in_review")
    ?.notice.id;

  return (
    <div className="space-y-4">
      {views.map(({ notice, title, paragraphs }, index) => {
        const { status } = notice;
        const alertId = transferNoticeAlertId(notice.id);
        const Icon = status === "in_review" ? Info : AlertTriangle;
        const action = notice.id === solidId ? "default" : "outline";
        const lastAction = index === views.length - 1 ? cardAction : null;
        return (
          <div
            key={notice.id}
            className="space-y-3"
            data-testid="billing-transfer-notice"
          >
            <Alert
              id={alertId}
              tabIndex={-1}
              variant={status === "in_review" ? "info" : "warning"}
              role="status"
              aria-labelledby={`${alertId}-title`}
              aria-describedby={`${alertId}-body`}
              className="scroll-mt-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>svg]:mt-0.5 [&>svg]:self-start"
            >
              <Icon className="h-4 w-4" aria-hidden />
              <div className="min-w-0">
                <AlertTitle
                  id={`${alertId}-title`}
                  className="mb-0 text-sm font-semibold leading-5 tracking-normal text-foreground"
                >
                  {title}
                </AlertTitle>
                <AlertDescription
                  id={`${alertId}-body`}
                  className="space-y-1 text-[13px] leading-5"
                >
                  {paragraphs.map(({ before, strong, after }) => (
                    <p key={before} className="[overflow-wrap:anywhere]">
                      {before}
                      {strong ? (
                        <strong className="font-semibold">{strong}</strong>
                      ) : null}
                      {after}
                    </p>
                  ))}
                </AlertDescription>
              </div>
            </Alert>
            <dl
              className={
                status === "other_amount"
                  ? "grid grid-cols-[6.25rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-5"
                  : "grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-5"
              }
            >
              <Fact
                label={
                  status === "other_amount"
                    ? copy.otherAmount.amountLabel
                    : copy.amountLabel
                }
                mono
              >
                {formatBillingPriceCents(notice.totalCents)}
              </Fact>
              <Fact label={copy.dateLabel}>{formatDate(notice.paidOn)}</Fact>
              {notice.trackingKey ? (
                <Fact label={copy.keyLabel} mono>
                  {notice.trackingKey}
                </Fact>
              ) : null}
              {notice.fileName ? (
                <Fact label={copy.fileLabel} touch>
                  <ReceiptButton
                    noticeId={notice.id}
                    fileName={notice.fileName}
                  />
                </Fact>
              ) : null}
              {status === "not_found" ? null : (
                <Fact label={copy.reportedLabel}>
                  {copy.reportedBy(
                    notice.reportedByName,
                    formatDate(notice.reportedAt),
                  )}
                </Fact>
              )}
            </dl>
            {onCorrect || status === "other_amount" || lastAction ? (
              <div className="flex flex-wrap gap-2">
                {status === "other_amount" ? (
                  <Button
                    asChild
                    size="sm"
                    variant={action}
                    className={ACTION_CLASS}
                  >
                    <a href={`mailto:${billingCopy.contact.email}`}>
                      {billingCopy.contact.cta}
                    </a>
                  </Button>
                ) : null}
                {onCorrect ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={status === "not_found" ? action : "outline"}
                    className={ACTION_CLASS}
                    onClick={() => onCorrect(notice)}
                  >
                    {copy.correct}
                  </Button>
                ) : null}
                {lastAction}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
