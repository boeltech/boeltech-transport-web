import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { formatDate } from "@shared/utils/dateUtils";
import { billingCopy } from "../copy/billingCopy";
import { formatBillingPriceCents } from "../utils/billingFormatters";
import type { TransferNoticeView } from "../utils/transferNotice";

interface TransferNoticeStatusProps {
  views: TransferNoticeView[];
  /** Sin esta función no se muestra «Corregir aviso». */
  onCorrect?: (noticeId: string) => void;
}

function Fact({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={
          mono
            ? "min-w-0 break-all font-mono text-foreground"
            : "min-w-0 text-foreground [overflow-wrap:anywhere]"
        }
      >
        {value}
      </dd>
    </>
  );
}

/** Transferencias que la cuenta ya avisó y Boeltech busca en el banco. */
export function TransferNoticeStatus({
  views,
  onCorrect,
}: TransferNoticeStatusProps) {
  const copy = billingCopy.transferNotice;
  if (views.length === 0) return null;

  return (
    <div className="space-y-4">
      {views.map(({ notice, title, paragraphs }) => (
        <div
          key={notice.id}
          className="space-y-3"
          data-testid="billing-transfer-notice"
        >
          <Alert
            variant="info"
            role="status"
            className="[&>svg]:mt-0.5 [&>svg]:self-start"
          >
            <Info className="h-4 w-4" aria-hidden />
            <div className="min-w-0">
              <AlertTitle className="mb-0 text-sm font-semibold leading-5 tracking-normal text-foreground">
                {title}
              </AlertTitle>
              <AlertDescription className="space-y-1 text-[13px] leading-5">
                {paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </AlertDescription>
            </div>
          </Alert>
          <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-5">
            <Fact
              label={copy.amountLabel}
              value={formatBillingPriceCents(notice.totalCents)}
              mono
            />
            <Fact label={copy.dateLabel} value={formatDate(notice.paidOn)} />
            {notice.trackingKey ? (
              <Fact label={copy.keyLabel} value={notice.trackingKey} mono />
            ) : null}
            {notice.fileName ? (
              <Fact label={copy.fileLabel} value={notice.fileName} />
            ) : null}
            <Fact
              label={copy.reportedLabel}
              value={copy.reportedBy(
                notice.reportedByName,
                formatDate(notice.reportedAt),
              )}
            />
          </dl>
          {onCorrect ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 sm:min-h-8"
              onClick={() => onCorrect(notice.id)}
            >
              {copy.correct}
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
