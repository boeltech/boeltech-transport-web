/**
 * Pagados «por corte» — Operate-Pag-Pagados (TEC-B F4).
 * Filas de `usePayRunHistory` + menú Exportar (PDF, Excel y recibos).
 */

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
import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import { formatPayDay } from "../utils/payRunFormat";
import { formatPayRunHistoryCut } from "../utils/payRunHistoryCut";
import { payRunHistoryResult } from "../utils/payRunHistory";
import { useDocumentDownload } from "../hooks/useDocumentDownload";
import {
  downloadPayRunHistoryExport,
  type PayRunDocumentKind,
} from "./downloadPayRunHistoryExport";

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

const EXPORT_KINDS: readonly PayRunDocumentKind[] = ["pdf", "xlsx", "receipts"];

function ExportMenu({ row }: { row: PayRunHistoryRow }) {
  const { pending, download } = useDocumentDownload<PayRunDocumentKind>();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-w-32 gap-1 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
          isLoading={pending !== null}
          data-testid={`pay-run-history-export-${row.salaryPeriod}-${row.payDate}`}
        >
          {pending ? copy.exportWorking : copy.export}
          {pending ? null : <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        {EXPORT_KINDS.map((kind) => {
          const option = copy.exportOptions[kind];
          return (
            <DropdownMenuItem
              key={kind}
              onSelect={() => {
                void download(
                  kind,
                  () => downloadPayRunHistoryExport(row, kind),
                  option.failed,
                );
              }}
            >
              <div className="flex flex-col gap-0.5">
                <span>{option.label}</span>
                <span className="text-xs text-muted-foreground">{option.hint}</span>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function operatorsText({
  operatorsCount,
  settlementsCount,
  paidCount,
  paidOperatorsCount,
}: PayRunHistoryRow): string {
  if (
    paidCount === undefined ||
    paidOperatorsCount === undefined ||
    paidCount === settlementsCount
  ) {
    return copy.operatorsCell(operatorsCount, settlementsCount);
  }
  return copy.operatorsPartialCell(paidOperatorsCount, paidCount, settlementsCount);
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
    accessor: operatorsText,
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
