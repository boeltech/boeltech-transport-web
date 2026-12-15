import { useState } from "react";
import { Link } from "react-router-dom";
import {
  formatSaasCfdiSeriesFolio,
  saasCfdiColumnCell,
  saasCfdiStatusLabel,
} from "@shared/saas-cfdi";
import { useToast } from "@shared/hooks";
import { usePlatformCollectionsList } from "../../application/hooks/usePlatformCollections";
import type { PlatformCollectionRow } from "../../domain/collections";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import {
  formatCollectionsCents,
  formatPeriodLong,
} from "./opsCollectionsCopy";
import { opsFichasCopy } from "./opsFichasCopy";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsButton } from "./ui/OpsButton";
import { OpsPanel } from "./ui/OpsPanel";

const PAGE_SIZE = 10;
const TONE_COLOR = {
  muted: "var(--ops-fg-muted)",
  warn: "var(--ops-warn)",
  danger: "var(--ops-danger)",
  ok: "var(--ops-ok)",
} as const;

const STAMPED = new Set([
  "invoiced_cash",
  "invoiced_credit",
  "credit_open",
  "with_credit_note",
  "cancelled",
  "cancelling",
]);

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function resolvePrimaryCfdi(row: PlatformCollectionRow) {
  const detail = await platformSaasCfdiApi.getInvoiceCfdis(row.tenantId, row.id);
  return detail.cfdis.find((c) => c.kind === "I") ?? detail.cfdis[0] ?? null;
}

/**
 * Sección Facturas SaaS en ficha de cuenta (B2): lista reciente + PDF/XML platform + Cobranza.
 * Sin retry/resend — Cobranza dueña de mutaciones CFDI.
 */
export function OpsAccountSaasInvoicesPanel({ accountId }: { accountId: string }) {
  const copy = opsFichasCopy.account.saasInvoices;
  const { toast } = useToast();
  const [busy, setBusy] = useState<{ id: string; kind: "pdf" | "xml" } | null>(null);
  const list = usePlatformCollectionsList({
    view: "all",
    accountId,
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const rows = list.data?.data ?? [];
  const cobranzaHref = `/platform/billing/ar?view=all&account_id=${encodeURIComponent(accountId)}`;

  const download = async (row: PlatformCollectionRow, kind: "pdf" | "xml") => {
    setBusy({ id: row.id, kind });
    try {
      const primary = await resolvePrimaryCfdi(row);
      if (!primary) {
        toast({ title: copy.downloadUnavailable, variant: "error" });
        return;
      }
      if (kind === "pdf") {
        if (!primary.hasPdf) {
          toast({ title: copy.downloadUnavailable, variant: "error" });
          return;
        }
        await platformSaasCfdiApi.downloadPdf(primary.id);
      } else {
        if (!primary.hasXml) {
          toast({ title: copy.downloadUnavailable, variant: "error" });
          return;
        }
        await platformSaasCfdiApi.downloadXml(primary.id);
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
    <OpsPanel
      id="facturas-saas"
      aria-labelledby="ops-account-saas-invoices-title"
      data-testid="ops-account-saas-invoices"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b ops-border px-3.5 py-3">
        <h2 id="ops-account-saas-invoices-title" className="ops-type-h3 ops-text m-0">
          {copy.title}
        </h2>
        <OpsButton variant="ghost" size="sm" asChild>
          <Link to={cobranzaHref}>{copy.viewAll}</Link>
        </OpsButton>
      </div>

      {list.isLoading ? (
        <p className="ops-type-caption ops-text-muted m-0 px-3.5 py-3">{copy.loading}</p>
      ) : list.isError ? (
        <div className="px-3.5 py-3">
          <OpsEmptyState
            variant="error"
            panel={false}
            title={copy.error}
            action={
              <OpsButton variant="outline" size="sm" onClick={() => void list.refetch()}>
                {copy.retry}
              </OpsButton>
            }
          />
        </div>
      ) : rows.length === 0 ? (
        <div className="px-3.5 py-3">
          <OpsEmptyState
            panel={false}
            title={copy.empty}
            description={copy.emptyHint}
            action={
              <OpsButton variant="outline" size="sm" asChild>
                <Link to={cobranzaHref}>{copy.openCollections}</Link>
              </OpsButton>
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="ops-table w-full" data-testid="ops-account-saas-invoices-table">
            <thead>
              <tr>
                <th className="text-left">{copy.columns.period}</th>
                <th className="text-left">{copy.columns.chargeFolio}</th>
                <th className="text-left">{copy.columns.status}</th>
                <th className="text-left">{copy.columns.seriesFolio}</th>
                <th className="text-right">{copy.columns.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const cell = saasCfdiColumnCell(row.cfdi, "console");
                const seriesFolio = formatSaasCfdiSeriesFolio(row.cfdi?.series, row.cfdi?.folio);
                const canTryDownload = Boolean(row.cfdi && STAMPED.has(row.cfdi.statusView));
                const rowBusy = busy?.id === row.id ? busy.kind : null;
                return (
                  <tr key={row.id} data-testid="ops-account-saas-invoice-row">
                    <td>
                      <div className="ops-table-primary">
                        <span className="ops-table-primary-title">
                          {capitalize(formatPeriodLong(row.concept.periodKey))}
                        </span>
                        <span className="ops-table-primary-meta ops-font-mono">
                          {formatCollectionsCents(row.totalCents)}
                        </span>
                      </div>
                    </td>
                    <td className="ops-font-mono">{row.folio ?? "—"}</td>
                    <td>
                      <span style={{ color: TONE_COLOR[cell.tone] }}>
                        {saasCfdiStatusLabel(row.cfdi?.statusView ?? "no_invoice")}
                      </span>
                      {cell.note ? (
                        <span className="block ops-type-caption ops-text-muted">{cell.note}</span>
                      ) : null}
                    </td>
                    <td className="ops-font-mono">{seriesFolio ?? copy.noSeries}</td>
                    <td className="text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        <OpsButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!canTryDownload || rowBusy !== null}
                          title={!canTryDownload ? copy.downloadUnavailable : undefined}
                          onClick={() => void download(row, "pdf")}
                        >
                          {rowBusy === "pdf" ? copy.downloading : copy.downloadPdf}
                        </OpsButton>
                        <OpsButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!canTryDownload || rowBusy !== null}
                          title={!canTryDownload ? copy.downloadUnavailable : undefined}
                          onClick={() => void download(row, "xml")}
                        >
                          {rowBusy === "xml" ? copy.downloading : copy.downloadXml}
                        </OpsButton>
                        <OpsButton variant="ghost" size="sm" asChild>
                          <Link
                            to={`/platform/billing/ar?view=all&account_id=${encodeURIComponent(accountId)}&tenant_id=${encodeURIComponent(row.tenantId)}`}
                          >
                            {copy.openCollections}
                          </Link>
                        </OpsButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </OpsPanel>
  );
}
