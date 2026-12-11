/**
 * Cola Enviadas del workbench Envíos (tipado factura + REP).
 * A1-17: selector de mes + columnas A quién / Cómo salió / Resultado.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Mail, Send } from "lucide-react";
import { usePermissions } from "@shared/permissions";
import { Button } from "@shared/ui/button";
import { Card, CardContent } from "@shared/ui/card";
import { DetailAlertCard } from "@shared/ui/data-display";
import { Label } from "@shared/ui/label";
import { ListPageShell } from "@shared/ui/page-shells/ListPageShell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { useFinanceListingFilters } from "@features/finance/application";
import {
  useDispatchDocuments,
  type DispatchDocumentItem,
  type DispatchDocumentKindFilter,
} from "@features/invoicing";
import {
  DISPATCH_DOCUMENT_KIND_PARAM,
  DISPATCH_SENT_MONTH_PARAM,
  DISPATCH_SENT_PAGE_SIZE,
  DISPATCH_TAB_PARAM,
  parseDispatchDocumentKindFilter,
  parseDispatchSentMonth,
} from "../config/dispatchWorkbenchConfig";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { dispatchDocumentSelectionKey } from "../utils/groupDispatchDocumentsForSend";
import {
  currentMonthKey,
  formatMonthLabel,
  recentMonthKeys,
} from "../utils/invoiceListPeriod";
import { FinanceDispatchListFilters } from "./FinanceDispatchListFilters";
import { FinanceDispatchSentTable } from "./FinanceDispatchSentTable";

const copy = dispatchRunsCopy.workbench.sent;
const typeCopy = dispatchRunsCopy.workbench.typeFilter;
const ALL_MONTHS = "__all__";

function SentResendBar({
  count,
  onResend,
}: {
  count: number;
  onResend: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">{copy.selectedHint}</p>
      <Button type="button" onClick={onResend}>
        <Send className="mr-2 h-4 w-4" aria-hidden />
        {copy.resendCta(count)}
      </Button>
    </div>
  );
}

export interface FinanceDispatchSentPanelProps {
  requestResend: (selected: DispatchDocumentItem[]) => void;
  onSentTotalChange?: (total: number) => void;
  onSentMonthLabelChange?: (label: string | null) => void;
  selectionResetKey?: number;
}

export function FinanceDispatchSentPanel({
  requestResend,
  onSentTotalChange,
  onSentMonthLabelChange,
  selectionResetKey = 0,
}: FinanceDispatchSentPanelProps) {
  const { hasPermission } = usePermissions();
  const canResend = hasPermission("invoices", "execute");
  const [searchParams, setSearchParams] = useSearchParams();

  const documentKind = parseDispatchDocumentKindFilter(
    searchParams.get(DISPATCH_DOCUMENT_KIND_PARAM),
  );
  const monthFilter = parseDispatchSentMonth(
    searchParams.get(DISPATCH_SENT_MONTH_PARAM),
  );
  const currentMonth = currentMonthKey();
  const monthOptions = useMemo(
    () => recentMonthKeys(11, currentMonth),
    [currentMonth],
  );

  const filters = useFinanceListingFilters({
    filters: {},
    searchParamName: "search",
  });

  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const selectionScope = [
    filters.search,
    filters.page,
    documentKind,
    monthFilter,
    selectionResetKey,
  ].join("\0");
  const [selectionEpoch, setSelectionEpoch] = useState(selectionScope);
  if (selectionEpoch !== selectionScope) {
    setSelectionEpoch(selectionScope);
    setSelected({});
  }

  const { data, isLoading, isError, refetch, isFetching } = useDispatchDocuments(
    {
      bucket: "sent",
      documentKind,
      search: filters.search || undefined,
      month: monthFilter || undefined,
      page: filters.page,
      limit: DISPATCH_SENT_PAGE_SIZE,
    },
  );

  const documents = useMemo(() => data?.data ?? [], [data?.data]);
  const pagination = data?.pagination;
  const sentTotal = pagination?.total ?? 0;

  useEffect(() => {
    onSentTotalChange?.(sentTotal);
  }, [onSentTotalChange, sentTotal]);

  useEffect(() => {
    onSentMonthLabelChange?.(
      monthFilter ? formatMonthLabel(monthFilter) : null,
    );
  }, [monthFilter, onSentMonthLabelChange]);

  const selectedDocuments = useMemo(
    () =>
      documents.filter((doc) => selected[dispatchDocumentSelectionKey(doc)]),
    [documents, selected],
  );

  const showResendBar = canResend && selectedDocuments.length > 0;

  const handleDocumentKindChange = useCallback(
    (next: DispatchDocumentKindFilter) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === "all") {
            params.delete(DISPATCH_DOCUMENT_KIND_PARAM);
          } else {
            params.set(DISPATCH_DOCUMENT_KIND_PARAM, next);
          }
          params.delete("page");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleMonthChange = useCallback(
    (next: string) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (!next || next === ALL_MONTHS) {
            params.delete(DISPATCH_SENT_MONTH_PARAM);
          } else {
            params.set(DISPATCH_SENT_MONTH_PARAM, next);
          }
          params.delete("page");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const toggleDocument = useCallback(
    (doc: DispatchDocumentItem, checked: boolean) => {
      setSelected((prev) => ({
        ...prev,
        [dispatchDocumentSelectionKey(doc)]: checked,
      }));
    },
    [],
  );

  const togglePage = useCallback(
    (checked: boolean) => {
      setSelected((prev) => {
        const next = { ...prev };
        for (const doc of documents) {
          next[dispatchDocumentSelectionKey(doc)] = checked;
        }
        return next;
      });
    },
    [documents],
  );

  const handleRefresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const handlePageChange = useCallback(
    (page: number) => {
      setSelected({});
      filters.setPage(page);
    },
    [filters],
  );

  const handleGoToPending = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(DISPATCH_TAB_PARAM);
        next.delete("search");
        next.delete("page");
        next.delete(DISPATCH_SENT_MONTH_PARAM);
        next.delete(DISPATCH_DOCUMENT_KIND_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleResendClick = useCallback(() => {
    requestResend(selectedDocuments);
  }, [requestResend, selectedDocuments]);

  const handleRowResend = useCallback(
    (doc: DispatchDocumentItem) => {
      requestResend([doc]);
    },
    [requestResend],
  );

  const hasSearch = Boolean(filters.search.trim());
  const hasTypeFilter = documentKind !== "all";
  const hasMonthFilter = Boolean(monthFilter);
  const hasActiveFilters = hasSearch || hasTypeFilter || hasMonthFilter;
  const activePanelFilterCount =
    (hasTypeFilter ? 1 : 0) + (hasMonthFilter ? 1 : 0);

  const typeChipLabel =
    documentKind === "invoice"
      ? typeCopy.invoice
      : documentKind === "rep"
        ? typeCopy.rep
        : typeCopy.all;

  const activeChips = [
    ...filters.activeChips,
    ...(hasTypeFilter
      ? [
          {
            id: "document_kind",
            label: typeCopy.chip(typeChipLabel),
            onRemove: () => handleDocumentKindChange("all"),
          },
        ]
      : []),
    ...(hasMonthFilter
      ? [
          {
            id: "month",
            label: copy.filters.monthChip(formatMonthLabel(monthFilter)),
            onRemove: () => handleMonthChange(ALL_MONTHS),
          },
        ]
      : []),
  ];

  if (isError) {
    return (
      <DetailAlertCard
        severity="critical"
        icon={<AlertCircle className="h-5 w-5" aria-hidden />}
        title={copy.loadErrorTitle}
        items={[{ text: copy.loadError }]}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
            }}
          >
            {copy.retry}
          </Button>
        }
      />
    );
  }

  return (
    <>
      <ListPageShell<DispatchDocumentItem>
        showHeader={false}
        title={dispatchRunsCopy.workbench.buckets.sent}
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
            ariaLabel: copy.searchAriaLabel,
            className: "sm:w-auto sm:min-w-[20rem] sm:max-w-xl sm:flex-1",
          },
          filters: (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="dispatch-sent-month" className="sr-only">
                  {copy.filters.monthLabel}
                </Label>
                <Select
                  value={monthFilter || ALL_MONTHS}
                  onValueChange={handleMonthChange}
                >
                  <SelectTrigger
                    id="dispatch-sent-month"
                    className="w-[11.5rem]"
                    aria-label={copy.filters.monthLabel}
                  >
                    <SelectValue placeholder={copy.filters.monthLabel} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_MONTHS}>
                      {copy.filters.monthAll}
                    </SelectItem>
                    {monthOptions.map((key) => (
                      <SelectItem key={key} value={key}>
                        {formatMonthLabel(key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FinanceDispatchListFilters
                key={
                  activePanelFilterCount > 0 ? "filters-active" : "filters-idle"
                }
                documentKind={documentKind}
                activePanelFilterCount={activePanelFilterCount}
                onDocumentKindChange={handleDocumentKindChange}
              />
            </>
          ),
          onRefresh: handleRefresh,
          isRefreshing: isFetching,
          hasFilters: hasActiveFilters,
          onClearFilters: hasActiveFilters
            ? () => {
                filters.clearAll();
                if (hasTypeFilter) handleDocumentKindChange("all");
                if (hasMonthFilter) handleMonthChange(ALL_MONTHS);
              }
            : undefined,
          activeFilterChips: activeChips,
        }}
        isLoading={isLoading}
        items={documents}
        pagination={
          pagination
            ? {
                page: filters.page,
                totalPages: pagination.totalPages,
                total: pagination.total,
                limit: pagination.limit ?? DISPATCH_SENT_PAGE_SIZE,
              }
            : undefined
        }
        onPageChange={handlePageChange}
        entityLabelPlural={copy.entityLabelPlural}
        renderTable={() => (
          <div className="space-y-4">
            <FinanceDispatchSentTable
              documents={documents}
              selected={selected}
              selectable={canResend}
              isLoading={isLoading}
              onToggle={toggleDocument}
              onTogglePage={togglePage}
              onResend={canResend ? handleRowResend : undefined}
            />
            {showResendBar ? (
              <Card className="sticky bottom-4 border-primary/30 bg-primary/5 shadow-md">
                <CardContent className="p-4">
                  <SentResendBar
                    count={selectedDocuments.length}
                    onResend={handleResendClick}
                  />
                </CardContent>
              </Card>
            ) : null}
          </div>
        )}
        emptyState={{
          icon: <Mail className="h-10 w-10 text-muted-foreground" />,
          title: hasActiveFilters ? copy.empty.noResultsTitle : copy.empty.title,
          description: hasActiveFilters
            ? copy.empty.withFilters
            : copy.empty.description,
          cta: hasActiveFilters
            ? {
                label: copy.empty.clearFilters,
                onClick: () => {
                  filters.clearAll();
                  if (hasTypeFilter) handleDocumentKindChange("all");
                  if (hasMonthFilter) handleMonthChange(ALL_MONTHS);
                },
                variant: "outline",
              }
            : {
                label: copy.empty.ctaPending,
                onClick: handleGoToPending,
              },
        }}
      />
    </>
  );
}
