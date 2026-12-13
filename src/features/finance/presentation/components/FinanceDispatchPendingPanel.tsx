/**
 * Cola Pendientes del workbench Envíos (tipado factura + REP).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Mail, Send } from "lucide-react";
import { usePermissions } from "@shared/permissions";
import { Button } from "@shared/ui/button";
import { Card, CardContent } from "@shared/ui/card";
import { DetailAlertCard } from "@shared/ui/data-display";
import { ListPageShell } from "@shared/ui/page-shells/ListPageShell";
import { useFinanceListingFilters } from "@features/finance/application";
import {
  useDispatchDocuments,
  type DispatchDocumentItem,
  type DispatchDocumentKindFilter,
  type DispatchHowItSends,
} from "@features/invoicing";
import {
  DISPATCH_DOCUMENT_KIND_PARAM,
  DISPATCH_PENDING_PAGE_SIZE,
  DISPATCH_TAB_PARAM,
  parseDispatchDocumentKindFilter,
} from "../config/dispatchWorkbenchConfig";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { dispatchDocumentSelectionKey } from "../utils/groupDispatchDocumentsForSend";
import { howItSendsLabel } from "../utils/howItSendsLabel";
import { FinanceDispatchListFilters } from "./FinanceDispatchListFilters";
import { FinanceDispatchPendingTable } from "./FinanceDispatchPendingTable";

const copy = dispatchRunsCopy.workbench.pending;
const typeCopy = dispatchRunsCopy.workbench.typeFilter;
const howCopy = dispatchRunsCopy.workbench.howItSends;
const HOW_IT_SENDS_PARAM = "how_it_sends";

function parseHowItSendsFilter(
  raw: string | null,
): DispatchHowItSends | "all" {
  if (raw === "auto" || raw === "confirm" || raw === "none") return raw;
  return "all";
}

function PendingSendBar({
  count,
  hasAutoSelected,
  onSend,
  onClear,
}: {
  count: number;
  hasAutoSelected: boolean;
  onSend: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="text-xs text-muted-foreground">{copy.selectedHint}</p>
        {hasAutoSelected ? (
          <p className="text-xs text-muted-foreground">{howCopy.autoOmitHint}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          {copy.clearSelection}
        </Button>
        <Button type="button" onClick={onSend}>
          <Send className="mr-2 h-4 w-4" aria-hidden />
          {copy.sendCta(count)}
        </Button>
      </div>
    </div>
  );
}

export interface FinanceDispatchPendingPanelProps {
  requestSend: (selected: DispatchDocumentItem[]) => void;
  onPendingTotalChange?: (total: number) => void;
  /** P2-14 — fallidos visibles (solo si caben en una página). */
  onPendingFailedChange?: (failed: number) => void;
  selectionResetKey?: number;
}

export function FinanceDispatchPendingPanel({
  requestSend,
  onPendingTotalChange,
  onPendingFailedChange,
  selectionResetKey = 0,
}: FinanceDispatchPendingPanelProps) {
  const { hasPermission } = usePermissions();
  const canSend = hasPermission("invoices", "execute");
  const [searchParams, setSearchParams] = useSearchParams();

  const documentKind = parseDispatchDocumentKindFilter(
    searchParams.get(DISPATCH_DOCUMENT_KIND_PARAM),
  );
  const howItSends = parseHowItSendsFilter(
    searchParams.get(HOW_IT_SENDS_PARAM),
  );

  const filters = useFinanceListingFilters({
    filters: {},
    searchParamName: "search",
  });

  const selectionScope = `${filters.search}\0${filters.page}\0${documentKind}\0${howItSends}\0${selectionResetKey}`;
  const [selectionEpoch, setSelectionEpoch] = useState(selectionScope);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  if (selectionEpoch !== selectionScope) {
    setSelectionEpoch(selectionScope);
    setSelected({});
  }

  const { data, isLoading, isError, refetch, isFetching } = useDispatchDocuments(
    {
      bucket: "pending",
      documentKind,
      howItSends: howItSends === "all" ? undefined : howItSends,
      search: filters.search || undefined,
      page: filters.page,
      limit: DISPATCH_PENDING_PAGE_SIZE,
    },
  );

  const documents = useMemo(() => data?.data ?? [], [data?.data]);
  const pagination = data?.pagination;
  const pendingTotal = pagination?.total ?? 0;

  useEffect(() => {
    onPendingTotalChange?.(pendingTotal);
  }, [onPendingTotalChange, pendingTotal]);

  useEffect(() => {
    if (!onPendingFailedChange) return;
    const totalPages = pagination?.totalPages ?? 1;
    if (totalPages > 1) {
      onPendingFailedChange(0);
      return;
    }
    onPendingFailedChange(
      documents.filter((doc) => Boolean(doc.lastDispatchError)).length,
    );
  }, [documents, onPendingFailedChange, pagination?.totalPages]);

  const selectedDocuments = useMemo(
    () =>
      documents.filter((doc) => selected[dispatchDocumentSelectionKey(doc)]),
    [documents, selected],
  );

  const showSendBar = canSend && selectedDocuments.length > 0;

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

  const handleHowItSendsChange = useCallback(
    (next: DispatchHowItSends | "all") => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === "all") {
            params.delete(HOW_IT_SENDS_PARAM);
          } else {
            params.set(HOW_IT_SENDS_PARAM, next);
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

  const handleGoToSent = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(DISPATCH_TAB_PARAM, "sent");
        next.delete("search");
        next.delete("page");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleSendClick = useCallback(() => {
    requestSend(selectedDocuments);
  }, [requestSend, selectedDocuments]);

  const handleClearSelection = useCallback(() => {
    setSelected({});
  }, []);

  const hasSearch = Boolean(filters.search.trim());
  const hasTypeFilter = documentKind !== "all";
  const hasHowFilter = howItSends !== "all";
  const hasActiveFilters = hasSearch || hasTypeFilter || hasHowFilter;
  const activePanelFilterCount =
    (hasTypeFilter ? 1 : 0) + (hasHowFilter ? 1 : 0);

  const typeChipLabel =
    documentKind === "invoice"
      ? typeCopy.invoice
      : documentKind === "rep"
        ? typeCopy.rep
        : typeCopy.all;
  const howChipLabel =
    howItSends === "all" ? howCopy.filterAll : howItSendsLabel(howItSends);
  const hasAutoSelected = selectedDocuments.some((d) => d.howItSends === "auto");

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
    <ListPageShell<DispatchDocumentItem>
      showHeader={false}
      title={dispatchRunsCopy.workbench.buckets.pending}
      toolbar={{
        search: {
          ...filters.searchProps,
          placeholder: copy.searchPlaceholder,
          ariaLabel: copy.searchAriaLabel,
          className: "sm:w-auto sm:min-w-[20rem] sm:max-w-xl sm:flex-1",
        },
        filters: (
          <FinanceDispatchListFilters
            key={
              activePanelFilterCount > 0 ? "filters-active" : "filters-idle"
            }
            documentKind={documentKind}
            howItSends={howItSends}
            activePanelFilterCount={activePanelFilterCount}
            onDocumentKindChange={handleDocumentKindChange}
            onHowItSendsChange={handleHowItSendsChange}
          />
        ),
        onRefresh: handleRefresh,
        isRefreshing: isFetching,
        hasFilters: hasActiveFilters,
        onClearFilters: hasActiveFilters
          ? () => {
              filters.clearAll();
              if (hasTypeFilter) handleDocumentKindChange("all");
              if (hasHowFilter) handleHowItSendsChange("all");
            }
          : undefined,
        activeFilterChips: [
          ...(hasTypeFilter
            ? [
                {
                  id: "document_kind",
                  label: typeCopy.chip(typeChipLabel),
                  onRemove: () => handleDocumentKindChange("all"),
                },
              ]
            : []),
          ...(hasHowFilter
            ? [
                {
                  id: "how_it_sends",
                  label: howCopy.chip(howChipLabel),
                  onRemove: () => handleHowItSendsChange("all"),
                },
              ]
            : []),
        ],
      }}
      isLoading={isLoading}
      items={documents}
      pagination={
        pagination
          ? {
              page: filters.page,
              totalPages: pagination.totalPages,
              total: pagination.total,
              limit: pagination.limit ?? DISPATCH_PENDING_PAGE_SIZE,
            }
          : undefined
      }
      onPageChange={handlePageChange}
      entityLabelPlural={copy.entityLabelPlural}
      renderTable={() => (
        <div className="space-y-4">
          {/* EN1 / C1: lote above the table (not sticky). Group CTA stays on the header row. */}
          {showSendBar ? (
            <Card className="border-primary/30 bg-primary/5 shadow-md">
              <CardContent className="p-4">
                <PendingSendBar
                  count={selectedDocuments.length}
                  hasAutoSelected={hasAutoSelected}
                  onSend={handleSendClick}
                  onClear={handleClearSelection}
                />
              </CardContent>
            </Card>
          ) : null}
          <FinanceDispatchPendingTable
            documents={documents}
            selected={selected}
            selectable={canSend}
            isLoading={isLoading}
            onToggle={toggleDocument}
            onTogglePage={togglePage}
            onSendGroup={canSend ? requestSend : undefined}
          />
          {documents.length > 0 ? (
            <p className="text-xs text-muted-foreground">{howCopy.footerHint}</p>
          ) : null}
        </div>
      )}
      emptyState={{
        icon: <Mail className="h-10 w-10 text-muted-foreground" />,
        title: hasActiveFilters
          ? copy.empty.noResultsTitle
          : copy.empty.title,
        description: hasActiveFilters
          ? copy.empty.withFilters
          : copy.empty.description,
        cta: hasActiveFilters
          ? {
              label: copy.empty.clearFilters,
              onClick: () => {
                filters.clearAll();
                if (hasTypeFilter) handleDocumentKindChange("all");
                if (hasHowFilter) handleHowItSendsChange("all");
              },
              variant: "outline",
            }
          : {
              label: copy.empty.ctaSent,
              onClick: handleGoToSent,
            },
      }}
    />
  );
}
