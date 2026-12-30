/**
 * Facturas que una empresa sin plan ya envió y quedaron sin respuesta (HS-47).
 * Solo consulta: nunca ofrece timbrar ni enlaza a la factura, que sin plan no abre.
 */
import { useEffect, useState } from "react";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useMediaQuery, useToast } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import { AlertTitle, AlertWithIcon } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@shared/ui/table";
import {
  formatDayMonth,
  formatTime24h,
  toMexicoDayKey,
} from "@shared/utils/dateUtils";
import { usePendingStamps } from "../../application/hooks/usePendingStamps";
import {
  resolvePendingStampView,
  type PendingStampRow,
  type PendingStampView,
} from "../../domain/pendingStamps";
import { billingApi } from "../../infrastructure/billingApi";
import { billingCopy } from "../copy/billingCopy";

const HEAD_CLASS = "h-9 whitespace-nowrap px-2.5 text-xs first:pl-2.5";
const CELL_CLASS = "px-2.5 py-3 align-top text-[13px] leading-5 first:pl-2.5";
const WAIT_TICK_MS = 5_000;

function folioLabel(invoice: { serie: string; folio: number }): string {
  return [invoice.serie, invoice.folio].filter(Boolean).join("-");
}

function sentAtLabel(sentAt: string | null): string | null {
  const day = toMexicoDayKey(sentAt);
  if (!day) return null;
  return `${formatDayMonth(sentAt)} ${day.slice(0, 4)}, ${formatTime24h(sentAt).slice(0, 5)}`;
}

function StatusBadge({ row }: { row: PendingStampRow }) {
  const copy = billingCopy.pendingStamps.status;
  const variant = {
    unconfirmed: "warning",
    stamped: "success",
    draft: "neutral",
  } as const;
  return (
    <Badge
      tone="soft"
      variant={variant[row.state]}
      className="whitespace-nowrap"
    >
      {copy[row.state]}
    </Badge>
  );
}

function ResultText({ view }: { view: PendingStampView }) {
  const copy = billingCopy.pendingStamps.result;
  if (view.kind === "waiting") return copy.waiting(view.minutes);
  if (view.kind === "original_open") {
    return (
      <>
        {copy.originalOpenBefore}{" "}
        <span className="whitespace-nowrap font-mono font-medium">
          {folioLabel(view.original)}
        </span>
        {copy.originalOpenAfter}
      </>
    );
  }
  return copy[view.kind];
}

function RowActions({
  row,
  view,
  stacked,
  onConsult,
}: {
  row: PendingStampRow;
  view: PendingStampView;
  stacked: boolean;
  onConsult: () => void;
}) {
  const copy = billingCopy.pendingStamps;
  const downloadCopy = billingCopy.saasInvoiceHistory;
  const { success: toastSuccess, error: toastError } = useToast();
  const [downloading, setDownloading] = useState(false);
  const folio = folioLabel(row);
  const canDownload = row.state === "stamped";
  const canConsult = view.kind !== "stamped" && view.kind !== "draft";
  if (!canDownload && !canConsult) return null;

  const download = async (kind: "pdf" | "xml") => {
    setDownloading(true);
    try {
      await billingApi.downloadPendingStamp(row.id, kind);
      toastSuccess(downloadCopy.downloadStarted);
    } catch (error) {
      toastError(getErrorMessage(error) || downloadCopy.downloadError);
    } finally {
      setDownloading(false);
    }
  };

  const consultLabel =
    view.kind === "consulting" ? copy.consulting : copy.consult;

  return (
    <div
      className={cn(
        "flex gap-1",
        stacked ? "mt-2 flex-wrap gap-2" : "items-center justify-end",
      )}
    >
      {canDownload
        ? (["pdf", "xml"] as const).map((kind) => {
            const label =
              kind === "pdf"
                ? downloadCopy.downloadPdf
                : downloadCopy.downloadXml;
            return (
              <Button
                key={kind}
                type="button"
                size="sm"
                variant="ghost"
                className={
                  stacked ? "h-11 flex-1 border border-border" : "px-2"
                }
                disabled={downloading}
                aria-label={copy.downloadAria(label, folio)}
                onClick={() => void download(kind)}
              >
                {label}
              </Button>
            );
          })
        : null}
      {canConsult ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={stacked ? "h-11 basis-full" : undefined}
          disabled={view.kind === "consulting" || view.kind === "waiting"}
          aria-label={copy.consultAria(consultLabel, folio)}
          onClick={onConsult}
        >
          {consultLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function BillingPendingStampsCard() {
  const copy = billingCopy.pendingStamps;
  const { rows, listFailed, updatedAt, isRetrying, retry, consult } =
    usePendingStamps();
  const stacked = useMediaQuery("(max-width: 1279px)");
  const [tick, setTick] = useState(0);
  const now = Math.max(tick, updatedAt);
  const hasWait = rows.some((row) => row.retryAt != null);

  useEffect(() => {
    if (!hasWait) return;
    const timer = window.setInterval(() => setTick(Date.now()), WAIT_TICK_MS);
    return () => window.clearInterval(timer);
  }, [hasWait]);

  if (listFailed) {
    return (
      <AlertWithIcon
        variant="warning"
        className="[&>svg]:mt-0.5 [&>svg]:self-start"
        data-testid="billing-pending-stamps-error"
      >
        <AlertTitle className="mb-0 font-semibold leading-5 tracking-normal text-foreground">
          {copy.listFailed.title}
        </AlertTitle>
        <p>{copy.listFailed.description}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2 h-11 text-foreground sm:h-8"
          disabled={isRetrying}
          onClick={retry}
        >
          {copy.listFailed.retry}
        </Button>
      </AlertWithIcon>
    );
  }

  if (rows.length === 0) return null;

  const items = rows.map((row) => ({
    row,
    view: resolvePendingStampView(row, now),
    folio: folioLabel(row),
    sentAt: sentAtLabel(row.sentAt),
  }));

  return (
    <Card data-testid="billing-pending-stamps">
      <CardHeader className="space-y-0.5 px-5 pb-4 pt-4">
        <CardTitle className="text-base leading-6 tracking-normal">
          {copy.title}
        </CardTitle>
        <CardDescription className="text-[13px] leading-5">
          {copy.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5 pb-5">
        {stacked ? (
          <ul className="divide-y divide-border text-sm leading-5">
            {items.map(({ row, view, folio, sentAt }) => (
              <li
                key={row.id}
                className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="whitespace-nowrap font-mono font-medium">
                    {folio}
                  </span>
                  <StatusBadge row={row} />
                </div>
                <div className="break-words">{row.receiverName}</div>
                <div className="text-[13px] text-muted-foreground">
                  {sentAt ? copy.sentAt(sentAt) : copy.noSentAt}
                </div>
                <p role="status" className="mt-1 text-[13px]">
                  <ResultText view={view} />
                </p>
                <RowActions
                  row={row}
                  view={view}
                  stacked
                  onConsult={() => consult(row.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Table density="compact" className="table-fixed">
            <colgroup>
              <col className="w-[84px]" />
              <col className="w-[270px]" />
              <col className="w-[136px]" />
              <col />
              <col className="w-[242px]" />
            </colgroup>
            <TableHeader className="[&_tr]:border-b-0">
              <TableRow>
                <TableHead className={cn(HEAD_CLASS, "rounded-l-md")}>
                  {copy.columns.invoice}
                </TableHead>
                <TableHead className={HEAD_CLASS}>
                  {copy.columns.receiver}
                </TableHead>
                <TableHead className={HEAD_CLASS}>{copy.columns.sent}</TableHead>
                <TableHead className={HEAD_CLASS}>
                  {copy.columns.result}
                </TableHead>
                <TableHead className={cn(HEAD_CLASS, "rounded-r-md")}>
                  <span className="sr-only">{copy.columns.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="[&_tr:last-child>td]:pb-0">
              {items.map(({ row, view, folio, sentAt }) => (
                <TableRow key={row.id} className="hover:bg-transparent">
                  <TableCell
                    className={cn(CELL_CLASS, "break-words font-mono font-medium")}
                  >
                    {folio}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "break-words")}>
                    {row.receiverName}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "whitespace-nowrap")}>
                    {sentAt ?? copy.noSentAt}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "pr-0")}>
                    <div role="status">
                      <StatusBadge row={row} />
                      <p className="mt-1">
                        <ResultText view={view} />
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "pl-0")}>
                    <RowActions
                      row={row}
                      view={view}
                      stacked={false}
                      onConsult={() => consult(row.id)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
