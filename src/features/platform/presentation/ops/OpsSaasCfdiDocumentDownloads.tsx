/**
 * PDF/XML por comprobante timbrado (consola · hoja Cobranza y ficha).
 * Conform DS Ops: OpsButton ghost sm. PRD D12 / D13 · TEC F4.
 */
import { useState } from "react";
import {
  saasCfdiDocumentLabel,
  type SaasCfdiDocument,
  type SaasCfdiDocumentKind,
} from "@shared/saas-cfdi";
import { useToast } from "@shared/hooks";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { opsFichasCopy } from "./opsFichasCopy";
import { OpsButton } from "./ui/OpsButton";

type BusyKey = `${string}:${"pdf" | "xml"}`;

export type OpsSaasCfdiDownloadItem = Pick<
  SaasCfdiDocument,
  "id" | "kind" | "hasPdf" | "hasXml"
>;

export interface OpsSaasCfdiDocumentDownloadsProps {
  documents: OpsSaasCfdiDownloadItem[];
  /** Mostrar etiqueta de kind cuando hay más de un comprobante. */
  showKindLabel?: boolean;
  align?: "start" | "end";
  className?: string;
}

export function OpsSaasCfdiDocumentDownloads({
  documents,
  showKindLabel,
  align = "end",
  className,
}: OpsSaasCfdiDocumentDownloadsProps) {
  const copy = opsFichasCopy.account.saasInvoices;
  const { toast } = useToast();
  const [busy, setBusy] = useState<BusyKey | null>(null);

  const visible = documents.filter((d) => d.hasPdf || d.hasXml);
  if (visible.length === 0) return null;

  const labelKinds = showKindLabel ?? visible.length > 1;

  const download = async (doc: OpsSaasCfdiDownloadItem, kind: "pdf" | "xml") => {
    const key: BusyKey = `${doc.id}:${kind}`;
    setBusy(key);
    try {
      if (kind === "pdf") {
        if (!doc.hasPdf) {
          toast({ title: copy.downloadUnavailable, variant: "error" });
          return;
        }
        await platformSaasCfdiApi.downloadPdf(doc.id);
      } else {
        if (!doc.hasXml) {
          toast({ title: copy.downloadUnavailable, variant: "error" });
          return;
        }
        await platformSaasCfdiApi.downloadXml(doc.id);
      }
      toast({ title: copy.downloadStarted, variant: "success" });
    } catch (error) {
      toast({
        title: copy.downloadError,
        description: error instanceof Error ? error.message : undefined,
        variant: "error",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={[
        "inline-flex flex-col gap-1",
        align === "end" ? "items-end" : "items-start",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="ops-saas-cfdi-document-downloads"
    >
      {visible.map((doc) => {
        const kind = doc.kind as SaasCfdiDocumentKind;
        const label = saasCfdiDocumentLabel(kind);
        return (
          <div
            key={doc.id}
            className={[
              "inline-flex flex-nowrap items-center gap-1",
              align === "end" ? "justify-end" : "justify-start",
            ].join(" ")}
          >
            {labelKinds ? (
              <span className="ops-type-caption ops-text-muted mr-0.5 whitespace-nowrap">
                {label}
              </span>
            ) : null}
            {doc.hasPdf ? (
              <OpsButton
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                aria-label={`${copy.downloadPdf} · ${label}`}
                onClick={() => void download(doc, "pdf")}
              >
                {busy === `${doc.id}:pdf` ? copy.downloading : copy.downloadPdf}
              </OpsButton>
            ) : null}
            {doc.hasXml ? (
              <OpsButton
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                aria-label={`${copy.downloadXml} · ${label}`}
                onClick={() => void download(doc, "xml")}
              >
                {busy === `${doc.id}:xml` ? copy.downloading : copy.downloadXml}
              </OpsButton>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
