/**
 * Pagados «por corte» — Operate-Pag-Pagados (TEC-B F4).
 * Filas de `usePayRunHistory` + menú Exportar (C8).
 */

import { useState } from "react";
import { AlertCircle, ChevronDown, History } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { EmptyState } from "@shared/ui/feedback-states";
import { DetailAlertCard } from "@shared/ui/data-display";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { payRunCopy } from "../copy/payRunCopy";
import { formatPayDay } from "../utils/payRunFormat";
import { formatPayRunHistoryCut } from "../utils/payRunHistoryCut";
import { payRunHistoryResult } from "../utils/payRunHistory";

const copy = payRunCopy.history;

function OnTimeBadge({ row }: { row: PayRunHistoryRow }) {
  const result = payRunHistoryResult(row);
  const variant =
    result.tone === "warning"
      ? "warning"
      : result.tone === "success"
        ? "success"
        : result.tone === "info"
          ? "info"
          : "neutral";
  return (
    <Badge variant={variant} tone="soft" className="text-xs font-normal">
      {result.label}
    </Badge>
  );
}

function ExportMenu({ row }: { row: PayRunHistoryRow }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast({
        title: copy.exportFailed,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={busy}
          data-testid={`pay-run-history-export-${row.salaryPeriod}-${row.payDate}`}
        >
          {busy ? copy.exportWorking : copy.export}
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuItem
          disabled={busy}
          onSelect={() => {
            void run(() =>
              settlementsApi.exportPayRun(row.salaryPeriod, row.payDate, "pdf"),
            );
          }}
        >
          <div className="flex flex-col gap-0.5">
            <span>{copy.exportPdf}</span>
            <span className="text-xs text-muted-foreground">{copy.exportPdfHint}</span>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={busy}
          onSelect={() => {
            void run(() =>
              settlementsApi.exportPayRun(row.salaryPeriod, row.payDate, "csv"),
            );
          }}
        >
          <div className="flex flex-col gap-0.5">
            <span>{copy.exportCsv}</span>
            <span className="text-xs text-muted-foreground">{copy.exportCsvHint}</span>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={busy}
          onSelect={() => {
            void run(() =>
              settlementsApi.exportPayRunReceipts(row.salaryPeriod, row.payDate),
            );
          }}
        >
          <div className="flex flex-col gap-0.5">
            <span>{copy.exportReceipts}</span>
            <span className="text-xs text-muted-foreground">
              {copy.exportReceiptsHint}
            </span>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const COLUMNS: EntityListColumnDef<PayRunHistoryRow>[] = [
  {
    id: "cut",
    header: copy.cut,
    kind: "text",
    accessor: (row) => (
      <span className="font-medium">{formatPayRunHistoryCut(row)}</span>
    ),
  },
  {
    id: "paidOn",
    header: copy.paidOnCol,
    kind: "text",
    accessor: (row) => (row.paidOn ? formatPayDay(row.paidOn) : "—"),
  },
  {
    id: "onTime",
    header: copy.onTimeCol,
    kind: "status",
    accessor: (row) => <OnTimeBadge row={row} />,
  },
  {
    id: "operators",
    header: copy.operators,
    kind: "text",
    accessor: (row) =>
      copy.operatorsCell(row.operatorsCount, row.settlementsCount),
  },
  {
    id: "paidTotal",
    header: copy.paidTotal,
    kind: "money",
    accessor: (row) => row.paidTotal,
  },
  {
    id: "action",
    header: copy.action,
    kind: "actions",
    accessor: (row) => <ExportMenu row={row} />,
  },
];

interface PayRunHistoryTableProps {
  rows: readonly PayRunHistoryRow[];
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

export function PayRunHistoryTable({
  rows,
  isLoading,
  isError = false,
  onRetry,
}: PayRunHistoryTableProps) {
  if (isError) {
    return (
      <DetailAlertCard
        severity="critical"
        icon={<AlertCircle className="h-5 w-5" aria-hidden />}
        title={copy.error}
        items={[{ text: copy.error }]}
        action={
          onRetry ? (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {copy.retry}
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (!isLoading && rows.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-10 w-10 text-muted-foreground" />}
        title={copy.empty}
      />
    );
  }

  return (
    <EntityListTable
      framed={false}
      density="compact"
      columns={COLUMNS}
      rows={[...rows]}
      getRowId={(row) => `${row.salaryPeriod}:${row.payDate}`}
      isLoading={isLoading}
      footer={
        <p className="text-xs text-muted-foreground">{copy.footerOnTime}</p>
      }
      aria-label={copy.title}
    />
  );
}

/** Expuesto para tests de wiring de export. */
export async function downloadPayRunHistoryExport(
  row: PayRunHistoryRow,
  kind: "pdf" | "csv" | "receipts",
): Promise<void> {
  if (kind === "receipts") {
    await settlementsApi.exportPayRunReceipts(row.salaryPeriod, row.payDate);
    return;
  }
  await settlementsApi.exportPayRun(row.salaryPeriod, row.payDate, kind);
}
