/**
 * PDF/XML por comprobante timbrado del cargo (Tu plan · historial y adeudo).
 * Conform: Button ghost sm; sin chrome nuevo. PRD D12 / D13 · TEC F4.
 */
import { useState } from "react";
import {
  resolveTenantSaasCfdiDocuments,
  saasCfdiDocumentLabel,
  type SaasCfdiDocument,
  type SaasCfdiTenantAddon,
} from "@shared/saas-cfdi";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { billingApi } from "../../infrastructure/billingApi";
import { billingCopy } from "../copy/billingCopy";

type BusyKey = `${string}:${"pdf" | "xml"}`;

export interface SaasCfdiDocumentDownloadsProps {
  invoiceId: string;
  /** Aditivo tenant: usa `documents[]` o fallback al ingreso primario. */
  cfdi: SaasCfdiTenantAddon | null | undefined;
  /** Lista explícita (p. ej. tests). Si se pasa, ignora `cfdi`. */
  documents?: SaasCfdiDocument[];
  stacked?: boolean;
  className?: string;
}

export function SaasCfdiDocumentDownloads({
  invoiceId,
  cfdi,
  documents: documentsProp,
  stacked = false,
  className,
}: SaasCfdiDocumentDownloadsProps) {
  const copy = billingCopy.saasInvoiceHistory;
  const { error: toastError, success: toastSuccess } = useToast();
  const [busy, setBusy] = useState<BusyKey | null>(null);

  const documents =
    documentsProp !== undefined
      ? documentsProp
      : resolveTenantSaasCfdiDocuments(cfdi);

  if (documents.length === 0) {
    if (cfdi && (cfdi.hasPdf || cfdi.hasXml) && !cfdi.id?.trim()) {
      return (
        <p
          className={cn(
            "text-xs text-muted-foreground",
            stacked ? "text-left" : "text-right",
            className,
          )}
        >
          {copy.downloadAvailableSoon}
        </p>
      );
    }
    return null;
  }

  const download = async (doc: SaasCfdiDocument, kind: "pdf" | "xml") => {
    const key: BusyKey = `${doc.id}:${kind}`;
    setBusy(key);
    try {
      if (kind === "pdf") {
        await billingApi.downloadSaasCfdiPdf(invoiceId, doc.id);
      } else {
        await billingApi.downloadSaasCfdiXml(invoiceId, doc.id);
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
        "flex flex-col gap-1",
        stacked ? "items-start" : "items-end",
        className,
      )}
      data-testid="saas-cfdi-document-downloads"
    >
      {documents.map((doc) => {
        const label = saasCfdiDocumentLabel(doc.kind);
        const canPdf = doc.hasPdf;
        const canXml = doc.hasXml;
        if (!canPdf && !canXml) return null;
        return (
          <div
            key={doc.id}
            className={cn(
              "flex flex-nowrap items-center gap-1",
              stacked ? "justify-start" : "justify-end",
            )}
          >
            {documents.length > 1 ? (
              <span className="mr-0.5 whitespace-nowrap text-xs text-muted-foreground">
                {label}
              </span>
            ) : null}
            {canPdf ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11 px-2 sm:min-h-8"
                disabled={busy !== null}
                aria-label={`${copy.downloadPdf} · ${label}`}
                onClick={() => void download(doc, "pdf")}
              >
                {busy === `${doc.id}:pdf` ? copy.downloading : copy.downloadPdf}
              </Button>
            ) : null}
            {canXml ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11 px-2 sm:min-h-8"
                disabled={busy !== null}
                aria-label={`${copy.downloadXml} · ${label}`}
                onClick={() => void download(doc, "xml")}
              >
                {busy === `${doc.id}:xml` ? copy.downloading : copy.downloadXml}
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
