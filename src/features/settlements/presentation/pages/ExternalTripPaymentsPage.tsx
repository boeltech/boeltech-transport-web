/** QA-43 · Viajes pagados fuera de Tlamx: lista y «Deshacer». */

import { useState } from "react";
import { AlertCircle, Route } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells";
import { Badge } from "@shared/ui/badge";
import { Breadcrumbs } from "@shared/ui/breadcrumbs";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { EntityListTable, type EntityListColumnDef } from "@shared/ui/table";
import { useListingFilters, useToast } from "@shared/hooks";
import { formatDateTime, getTodayString } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { MODULE_LIST_PATH_LABELS } from "@shared/utils/masterWayfinding";
import type { ExternalTripPayment } from "../../domain/externalPayments";
import {
  useExternalPaymentAccess,
  useExternalTripPayments,
  useSettlementSettings,
  useVoidExternalTripPayment,
} from "../../application/hooks";
import { SETTLEMENTS_LIST_PATH } from "../../application/settlementsRoutes";
import { UndoPaidOutsideDialog } from "../components/external-payments/UndoPaidOutsideDialog";
import { externalPaymentsCopy, type PeriodNoun } from "../copy/externalPaymentsCopy";
import {
  formatPaidOn,
  formatRoute,
  isPaidDateFilter,
  PAID_DATE_FILTERS,
  paidDateRange,
} from "../utils/externalPaymentsFormat";
import { formatPayDay, formatPeriodShort } from "../utils/payRunFormat";
import { inferBacklogRhythm } from "../utils/groupSettlementBacklog";

const copy = externalPaymentsCopy.list;
const undoCopy = externalPaymentsCopy.undoTrip;
const PAGE_SIZE = 25;
const emptyIcon = <Route className="h-8 w-8 text-muted-foreground" aria-hidden />;

function operatorDetail(row: ExternalTripPayment): string | undefined {
  if (row.isContractor) return copy.contractor;
  if (!row.periodStart || !row.periodEnd) return undefined;
  const period = { periodStart: row.periodStart, periodEnd: row.periodEnd };
  const noun: PeriodNoun =
    inferBacklogRhythm(period) === "weekly"
      ? "week"
      : row.periodStart.slice(8) === "01" && Number(row.periodEnd.slice(8)) > 16
        ? "month"
        : "biweek";
  return copy.period(noun, formatPeriodShort(row.periodStart, row.periodEnd));
}

function TripExpenses({ row }: { row: ExternalTripPayment }) {
  const lines = [
    { label: copy.expenses.pending, amount: row.pendingExpensesAmount, variant: "warning" },
    {
      label: copy.expenses.paidOutside,
      amount: row.externallyPaidExpensesAmount,
      variant: "neutral",
    },
    { label: copy.expenses.paidInTlamx, amount: row.inPaymentExpensesAmount, variant: "success" },
  ] as const;
  const visible = lines.filter((line) => line.amount > 0);
  if (visible.length === 0) {
    return <span className="text-muted-foreground">{copy.expenses.none}</span>;
  }
  return (
    <ul className="space-y-1">
      {visible.map((line) => (
        <li key={line.label}>
          <Badge variant={line.variant} tone="soft" className="whitespace-nowrap text-xs">
            {line.label}
          </Badge>
          <span className="block font-mono text-xs tabular-nums">
            {formatMxCurrency(line.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function UndoTripEffect({ row }: { row: ExternalTripPayment }) {
  const lines = [
    { label: undoCopy.expensesPending, amount: row.pendingExpensesAmount },
    { label: undoCopy.expensesReturn, amount: row.externallyPaidExpensesAmount },
    { label: undoCopy.expensesInPayment, amount: row.inPaymentExpensesAmount },
  ].filter((line) => line.amount > 0);
  if (lines.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {lines.map((line) => (
        <li key={line.label} className="flex justify-between gap-2">
          <span className="text-muted-foreground">{line.label}</span>
          <span className="font-mono tabular-nums">{formatMxCurrency(line.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ExternalTripPaymentsPage() {
  const { toast } = useToast();
  const { isSupported, canDeclare } = useExternalPaymentAccess();
  const settingsQuery = useSettlementSettings();
  const voidMutation = useVoidExternalTripPayment();
  const [undoing, setUndoing] = useState<ExternalTripPayment | null>(null);
  const filters = useListingFilters<"paid">({ filters: { paid: {} } });
  const paidFilter = isPaidDateFilter(filters.filters.paid) ? filters.filters.paid : "any";
  const search = filters.search.trim();

  const listQuery = useExternalTripPayments({
    search: search || undefined,
    ...paidDateRange(paidFilter, getTodayString()),
    page: filters.page,
    pageSize: PAGE_SIZE,
    enabled: isSupported,
  });
  const rows = listQuery.data?.data ?? [];
  const pagination = listQuery.data?.pagination;
  const hasFilters = Boolean(search) || paidFilter !== "any";

  const columns: EntityListColumnDef<ExternalTripPayment>[] = [
    {
      id: "trip",
      header: copy.columns.trip,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[180px]",
      accessor: (row) => ({
        primary: <span className="font-mono">{row.tripCode}</span>,
        secondary: (
          <>
            <span className="block">{formatRoute(row.originCity, row.destinationCity)}</span>
            {row.departureDay ? (
              <span className="block">
                {externalPaymentsCopy.dialog.departed(formatPayDay(row.departureDay).toLowerCase())}
              </span>
            ) : null}
          </>
        ),
      }),
    },
    {
      id: "operator",
      header: copy.columns.operator,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[160px]",
      accessor: (row) => ({ primary: row.employeeFullName, secondary: operatorDetail(row) }),
    },
    {
      id: "paidOn",
      header: copy.columns.paidOn,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[200px]",
      accessor: (row) => ({
        primary: formatPaidOn(row.paidOn),
        secondary: <span className="whitespace-normal break-words">{row.reason}</span>,
      }),
    },
    {
      id: "expenses",
      header: copy.columns.expenses,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[140px]",
      accessor: (row) => <TripExpenses row={row} />,
    },
    {
      id: "markedBy",
      header: copy.columns.markedBy,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[160px]",
      accessor: (row) => ({
        primary: row.createdByName ?? "—",
        secondary: formatDateTime(row.createdAt),
      }),
    },
    {
      id: "actions",
      header: copy.columns.action,
      kind: "actions",
      accessor: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canDeclare}
          title={canDeclare ? undefined : externalPaymentsCopy.onlyAuthorizersUndo}
          aria-label={copy.undoAria(row.tripCode, row.employeeFullName)}
          onClick={() => {
            voidMutation.reset();
            setUndoing(row);
          }}
        >
          {copy.undo}
        </Button>
      ),
    },
  ];

  const handleUndo = async () => {
    if (!undoing) return;
    try {
      await voidMutation.mutateAsync(undoing.id);
      toast({ title: undoCopy.success(undoing.tripCode), variant: "success" });
      // Era el único de la última página: sin esto quedaría vacía.
      if (rows.length === 1 && filters.page > 1) filters.setPage(filters.page - 1);
      setUndoing(null);
    } catch {
      // El diálogo muestra `voidMutation.error`.
    }
  };

  const isUnsupported = settingsQuery.isSuccess && !isSupported;
  const isError = settingsQuery.isError || listQuery.isError;

  return (
    <div className="space-y-2">
      <Breadcrumbs
        crumbs={[
          { label: MODULE_LIST_PATH_LABELS[SETTLEMENTS_LIST_PATH] ?? "Pagos", to: SETTLEMENTS_LIST_PATH },
          { label: copy.title },
        ]}
      />
      {isUnsupported || isError ? (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold tracking-tight">{copy.title}</h1>
          {isUnsupported ? (
            <p className="text-sm text-muted-foreground">{copy.unsupported}</p>
          ) : (
            <DetailAlertCard
              severity="critical"
              icon={<AlertCircle className="h-5 w-5" aria-hidden />}
              title={copy.loadErrorTitle}
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void (settingsQuery.isError ? settingsQuery.refetch() : listQuery.refetch())
                  }
                >
                  {externalPaymentsCopy.retry}
                </Button>
              }
            >
              <p>{copy.loadError}</p>
            </DetailAlertCard>
          )}
        </div>
      ) : (
        <ListPageShell
          title={copy.title}
          description={copy.description}
          toolbar={{
            search: { ...filters.searchProps, placeholder: copy.searchPlaceholder },
            filters: (
              <Select
                value={paidFilter}
                onValueChange={(value) => filters.setFilter("paid", value === "any" ? "" : value)}
              >
                <SelectTrigger className="w-[13.5rem]" aria-label={copy.dateFilterLabel}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAID_DATE_FILTERS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {copy.dateFilters[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ),
            extraActions: (
              <p className="ml-auto text-xs text-muted-foreground">
                {canDeclare || !isSupported ? copy.order : externalPaymentsCopy.onlyAuthorizersUndo}
              </p>
            ),
            hasFilters,
            onClearFilters: filters.clearAll,
          }}
          isLoading={!listQuery.data}
          items={rows}
          pagination={pagination ? { ...pagination, page: filters.page } : undefined}
          onPageChange={filters.setPage}
          entityLabelPlural={copy.footer}
          renderTable={() => (
            <EntityListTable
              framed={false}
              aria-label={copy.title}
              columns={columns}
              rows={rows}
              getRowId={(row) => row.id}
              isLoading={!listQuery.data}
            />
          )}
          emptyState={
            hasFilters
              ? { icon: emptyIcon, title: copy.noResultsTitle, description: copy.noResults }
              : { icon: emptyIcon, title: copy.emptyTitle, description: copy.empty }
          }
        />
      )}
      <UndoPaidOutsideDialog
        open={undoing !== null}
        title={undoing ? undoCopy.title(undoing.tripCode) : ""}
        body={undoing ? undoCopy.body(undoing.employeeFullName) : ""}
        isPending={voidMutation.isPending}
        error={voidMutation.error}
        onConfirm={() => void handleUndo()}
        onClose={() => setUndoing(null)}
      >
        {undoing ? <UndoTripEffect row={undoing} /> : null}
      </UndoPaidOutsideDialog>
    </div>
  );
}
