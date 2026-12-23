/**
 * Detalle de comprobantes de un cargo SaaS (Tu plan · Cargos y facturas).
 * UUID, copiar y PDF/XML por comprobante (CF4). En celular la factura no los
 * repite: ya están en su tarjeta.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  formatSaasCfdiSeriesFolio,
  type SaasCfdiDocument,
} from "@shared/saas-cfdi";
import { Button } from "@shared/ui/button";
import { copyToClipboard } from "@shared/utils/copyToClipboard";
import { formatDate } from "@shared/utils/dateUtils";
import { cn } from "@shared/lib/utils/cn";
import { billingCopy } from "../copy/billingCopy";
import { SaasCfdiDocumentDownloads } from "./SaasCfdiDocumentDownloads";

const COPIED_MS = 2_000;

export interface SaasInvoiceDocumentsDetailProps {
  invoiceId: string;
  documents: SaasCfdiDocument[];
  /** `credit_open` sin comprobante P: renglón de espera. */
  pendingComplement: boolean;
  monthLabel: string;
  stacked?: boolean;
  id?: string;
}

function documentTitle(kind: SaasCfdiDocument["kind"]): string {
  return billingCopy.saasInvoiceHistory.documentNames[kind];
}

function CopyUuidButton({
  uuid,
  seriesFolio,
  stacked,
}: {
  uuid: string;
  seriesFolio: string | null;
  stacked: boolean;
}) {
  const copy = billingCopy.saasInvoiceHistory;
  const copyLabel = seriesFolio ? copy.copyUuidOf(seriesFolio) : copy.copyUuid;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const onCopy = async () => {
    const ok = await copyToClipboard(uuid);
    if (!ok) {
      setCopied(false);
      setFailed(true);
      return;
    }
    setFailed(false);
    setCopied(true);
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPIED_MS);
  };

  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="min-w-0 flex-1">
        <span className="block text-xs leading-4 text-muted-foreground">
          {copy.uuidLabel}
        </span>
        <span
          className={cn(
            "block select-text font-mono leading-4",
            stacked
              ? "whitespace-nowrap text-[11px]"
              : "whitespace-nowrap text-xs",
          )}
        >
          {uuid}
        </span>
        {failed ? (
          <p className="text-xs text-muted-foreground">{copy.copyFailed}</p>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={
          copied
            ? stacked
              ? "h-11 w-11 shrink-0 bg-success-soft text-success-soft-foreground"
              : "h-8 w-8 shrink-0 bg-success-soft text-success-soft-foreground"
            : stacked
              ? "h-11 w-11 shrink-0"
              : "h-8 w-8 shrink-0"
        }
        aria-label={copied ? copy.copied : copyLabel}
        onClick={() => void onCopy()}
      >
        {copied ? (
          <Check className="h-4 w-4" aria-hidden />
        ) : (
          <Copy className="h-4 w-4" aria-hidden />
        )}
      </Button>
      <span className="sr-only" aria-live="polite">
        {failed ? copy.copyFailed : copied ? `${copyLabel}: ${copy.copied}` : ""}
      </span>
    </div>
  );
}

function DocumentRow({
  invoiceId,
  doc,
  stacked,
}: {
  invoiceId: string;
  doc: SaasCfdiDocument;
  stacked: boolean;
}) {
  const seriesFolio = formatSaasCfdiSeriesFolio(doc.series, doc.folio);
  const stamped = doc.stampedAt?.trim() ? formatDate(doc.stampedAt) : null;
  const uuid = doc.uuid?.trim() || null;
  const showDownloads = doc.kind !== "I" || !stacked;
  const meta = [seriesFolio, stamped && stamped !== "—" ? stamped : null]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  return (
    <li
      className={cn(
        "border-t border-border first:border-t-0",
        stacked
          ? "flex flex-col gap-0.5 py-2.5 pl-1.5 pr-0"
          : "grid min-h-[52px] grid-cols-[148px_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5",
      )}
    >
      <div className="min-w-0">
        <span className="block whitespace-nowrap text-[13px] font-medium leading-5">
          {documentTitle(doc.kind)}
        </span>
        {meta ? (
          <span className="block text-xs leading-4 text-muted-foreground">
            {seriesFolio ? (
              <span className="font-mono">{seriesFolio}</span>
            ) : null}
            {seriesFolio && stamped && stamped !== "—" ? " · " : null}
            {stamped && stamped !== "—" ? stamped : null}
          </span>
        ) : null}
      </div>
      {uuid ? (
        <CopyUuidButton
          uuid={uuid}
          seriesFolio={seriesFolio}
          stacked={stacked}
        />
      ) : stacked ? null : (
        <span />
      )}
      {showDownloads ? (
        <SaasCfdiDocumentDownloads
          invoiceId={invoiceId}
          cfdi={null}
          documents={[doc]}
          stacked={stacked}
        />
      ) : stacked ? null : (
        <span />
      )}
    </li>
  );
}

export function SaasInvoiceDocumentsDetail({
  invoiceId,
  documents,
  pendingComplement,
  monthLabel,
  stacked = false,
  id,
}: SaasInvoiceDocumentsDetailProps) {
  const copy = billingCopy.saasInvoiceHistory;
  const hasPaymentDoc = documents.some((doc) => doc.kind === "P");
  const showPending = pendingComplement && !hasPaymentDoc;

  return (
    <ul
      id={id}
      className="rounded-lg border border-border bg-background"
      aria-label={copy.documentsOf(monthLabel)}
    >
      {documents.map((doc) => (
        <DocumentRow
          key={doc.id}
          invoiceId={invoiceId}
          doc={doc}
          stacked={stacked}
        />
      ))}
      {showPending ? (
        <li
          className={cn(
            "border-t border-border first:border-t-0",
            stacked
              ? "flex flex-col gap-0.5 py-2.5 pl-1.5 pr-0"
              : "grid min-h-[52px] grid-cols-[148px_minmax(0,1fr)] items-center gap-2 px-3 py-1.5",
          )}
        >
          <span className="whitespace-nowrap text-[13px] font-medium leading-5">
            {copy.documentNames.P}
          </span>
          <span
            className={cn(
              "text-xs leading-4 text-muted-foreground",
              stacked ? null : "col-span-1",
            )}
          >
            {copy.complementPending}
          </span>
        </li>
      ) : null}
    </ul>
  );
}
