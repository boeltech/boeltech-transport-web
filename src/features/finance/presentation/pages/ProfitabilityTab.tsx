import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ChevronDown,
  Download,
  Loader2,
  TrendingUp,
} from "lucide-react";
import {
  ANALYSIS_PERIOD_URL_PARAMS,
  DEFAULT_MARGIN_DIMENSION,
  DEFAULT_PROFITABILITY_SCOPE,
  PROFITABILITY_LOSS_FILTER,
  WIDEST_ANALYSIS_PERIOD_PRESET,
  analysisPeriodUrlRange,
  buildFinanceAnalysisHref,
  parseProfitabilityDimension,
  parseProfitabilityLossFilter,
  parseProfitabilityScope,
  previousMonthDateRange,
  useAnalysisPeriod,
  useFetchProfitabilityTrips,
  useFinanceListingFilters,
  useProfitabilityAggregate,
  useProfitabilityTrips,
  type MarginAnalysisDimension,
  type ResolvedAnalysisPeriod,
} from "@features/finance/application";
import type {
  ProfitabilityScope,
  ProfitabilityTripsResponse,
} from "@features/finance/domain";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { EmptyState } from "@shared/ui/feedback-states";
import { ActiveFilterChips } from "@shared/ui/listing";
import { useToast } from "@shared/hooks";
import { formatDate, formatDateTime } from "@shared/utils/dateUtils";
import {
  ProfitabilityKpiCards,
  ProfitabilityMasterDetailTable,
  ProfitabilityScopeToolbar,
} from "../components";
import { financeCopy } from "../copy";
import {
  exportProfitabilityAggregateCsv,
  exportProfitabilityTripsCsv,
} from "../utils/financeExportHelpers";
import {
  aggregateUsesOperationalBasis,
  tripsUseOperationalBasis,
} from "../utils/operationalMarginDisplay";
import { DETAIL_TRIPS_LIMIT } from "../utils/profitabilityExpandTripsFilters";
import { showsMarginForScope } from "../utils/profitabilityScopeHelpers";

const copy = financeCopy.profitability;

function ProfitabilityEmptyState({
  scope,
  period,
  onWidenPeriod,
  onViewPreviousMonth,
}: {
  scope: ProfitabilityScope;
  period: ResolvedAnalysisPeriod;
  onWidenPeriod: () => void;
  onViewPreviousMonth: () => void;
}) {
  const [searchParams] = useSearchParams();
  const isWidestPeriod = period.choice === WIDEST_ANALYSIS_PERIOD_PRESET;
  const isCurrentMonth = period.choice === "this_month";
  const operational = scope === "operational" || scope === "with_in_progress";

  let title: string;
  let description: string;
  if (scope === "pipeline") {
    title = copy.empty.pipelineTitle;
    description = copy.empty.pipelineDescription;
  } else if (scope === "cancelled") {
    title = copy.empty.cancelledTitle;
    description = copy.empty.cancelledDescription;
  } else if (scope === "all") {
    title = copy.empty.allTitle;
    description = copy.empty.allDescription;
  } else if (isWidestPeriod) {
    title = copy.empty.absoluteTitle;
    description = copy.empty.absoluteDescription;
  } else if (isCurrentMonth) {
    title = copy.empty.currentMonthTitle;
    description = copy.empty.currentMonthDescription;
  } else {
    title = copy.empty.periodTitle(
      formatDate(period.from ?? ""),
      formatDate(period.to ?? ""),
    );
    description = copy.empty.periodDescription;
  }

  return (
    <div className="space-y-3">
      <EmptyState
        icon={<TrendingUp className="h-10 w-10 text-muted-foreground" />}
        title={title}
        description={description}
      />
      <div className="flex flex-wrap justify-center gap-2">
        {isCurrentMonth ? (
          <Button type="button" size="sm" variant="outline" onClick={onViewPreviousMonth}>
            {copy.empty.viewPreviousMonth}
          </Button>
        ) : null}
        {!isWidestPeriod ? (
          <Button type="button" size="sm" variant="outline" onClick={onWidenPeriod}>
            {copy.empty.widenPeriod}
          </Button>
        ) : null}
        {operational ? (
          <Button type="button" size="sm" variant="ghost" asChild>
            <Link
              to={buildFinanceAnalysisHref("performance", {
                preserveFrom: searchParams,
              })}
            >
              {copy.empty.viewPerformance}
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function ProfitabilityTab() {
  const { toast } = useToast();
  const { period, today, setRange } = useAnalysisPeriod();
  /** El grupo abierto se cierra al cambiar el periodo del hub. */
  const periodKey = `${period.from ?? ""}|${period.to ?? ""}`;
  const [expanded, setExpanded] = useState<{ key: string | null; periodKey: string }>(
    () => ({ key: null, periodKey }),
  );
  const expandedKey = expanded.periodKey === periodKey ? expanded.key : null;
  const setExpandedKey = useCallback(
    (key: string | null) => setExpanded({ key, periodKey }),
    [periodKey],
  );

  const filters = useFinanceListingFilters<"scope" | "dimension" | "status">({
    filters: {
      scope: {},
      dimension: {},
      status: {},
    },
    defaultFilterValues: {
      scope: "",
      dimension: "",
      status: "",
    },
    resetPageOnFilterChange: false,
    preserveParamsOnClear: [...ANALYSIS_PERIOD_URL_PARAMS],
    chipLabels: {
      scope: copy.filters.chipScope,
      dimension: copy.filters.chipDimension,
      status: copy.filters.chipLossFilter,
    },
  });

  const scope = parseProfitabilityScope(filters.filters.scope);
  const dimension = parseProfitabilityDimension(filters.filters.dimension);
  const lossOnly =
    showsMarginForScope(scope) && parseProfitabilityLossFilter(filters.filters.status);
  const { from, to } = period;

  const handleScopeChange = useCallback(
    (value: ProfitabilityScope) => {
      filters.setFilters({
        scope: value === DEFAULT_PROFITABILITY_SCOPE ? "" : value,
        ...(showsMarginForScope(value) ? {} : { status: "" }),
      });
      setExpandedKey(null);
    },
    [filters, setExpandedKey],
  );

  const handleDimensionChange = useCallback(
    (value: MarginAnalysisDimension) => {
      filters.setFilter("dimension", value === DEFAULT_MARGIN_DIMENSION ? "" : value);
      setExpandedKey(null);
    },
    [filters, setExpandedKey],
  );

  const handleWidenPeriod = useCallback(() => {
    setRange(analysisPeriodUrlRange(WIDEST_ANALYSIS_PERIOD_PRESET, today));
  }, [setRange, today]);

  const handleViewPreviousMonth = useCallback(() => {
    setRange(previousMonthDateRange(today));
  }, [setRange, today]);

  const handleLossOnlyChange = useCallback(
    (next: boolean) => {
      filters.setFilter("status", next ? PROFITABILITY_LOSS_FILTER : "");
    },
    [filters],
  );

  const handleClearFilters = useCallback(() => {
    filters.clearAll();
    setExpandedKey(null);
  }, [filters, setExpandedKey]);

  /** Las tarjetas solo usan totales: un renglón basta. */
  const tripFilters = useMemo(
    () => ({ limit: 1, page: 1, scope, from, to }),
    [from, scope, to],
  );

  const {
    data: trips,
    isLoading: tripsLoading,
    isError: tripsError,
    refetch: refetchTrips,
  } = useProfitabilityTrips(tripFilters);

  /** Muestra para CSV: se pide al pulsar, no al abrir la vista. */
  const fetchTrips = useFetchProfitabilityTrips();
  const [sampleLoading, setSampleLoading] = useState(false);

  /** Sin `sortBy`: el API ordena por el margen de la base activa. */
  const aggregateFilters = useMemo(
    () => ({ dimension, scope, from, to, sortOrder: "desc" as const }),
    [dimension, from, scope, to],
  );

  const {
    data: aggregate,
    isLoading: aggregateLoading,
    isError: aggregateError,
    refetch: refetchAggregate,
  } = useProfitabilityAggregate(aggregateFilters);

  const isLoadError = tripsError || aggregateError;
  const handleRetry = useCallback(() => {
    void refetchTrips();
    void refetchAggregate();
  }, [refetchAggregate, refetchTrips]);

  const dimensionLabel = copy.filters.dimensions[dimension];
  const aggregateItems = aggregate?.items;
  const hasTrips = (trips?.pagination.total ?? 0) > 0;

  const handleExportGrouped = () => {
    exportProfitabilityAggregateCsv(aggregateItems ?? [], {
      dimension,
      scope,
      from,
      to,
      operational: aggregateUsesOperationalBasis(
        aggregateItems,
        aggregate?.marginBasis,
      ),
    });
    toast({
      title: financeCopy.exports.toasts.exportedTitle,
      description: financeCopy.exports.toasts.profitabilityGrouped(dimensionLabel),
    });
  };

  const handleExportTrips = async () => {
    // Filtros y base del momento del clic, aunque la vista cambie mientras se prepara.
    const operational = tripsUseOperationalBasis(trips);
    let sample: ProfitabilityTripsResponse;
    setSampleLoading(true);
    try {
      sample = await fetchTrips({
        limit: DETAIL_TRIPS_LIMIT,
        page: 1,
        scope,
        from,
        to,
        sortBy: operational ? "operationalMarginPct" : "grossMarginPct",
        sortOrder: "desc",
      });
    } catch {
      toast({
        title: financeCopy.exports.toasts.failedTitle,
        description: financeCopy.exports.toasts.failedDescription,
        variant: "destructive",
      });
      return;
    } finally {
      setSampleLoading(false);
    }
    const rows = sample.data;
    exportProfitabilityTripsCsv(rows, { operational });
    const { total } = sample.pagination;
    toast({
      title: financeCopy.exports.toasts.exportedTitle,
      description:
        total > rows.length
          ? financeCopy.exports.toasts.profitabilityTruncated(rows.length, total)
          : financeCopy.exports.toasts.profitability,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-6">
          <ProfitabilityScopeToolbar scope={scope} onScopeChange={handleScopeChange} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start lg:self-auto"
              disabled={sampleLoading || (!aggregateItems?.length && !hasTrips)}
            >
              {sampleLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              {copy.exportMenu.trigger}
              <ChevronDown className="ml-1.5 h-3.5 w-3.5" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={!aggregateItems?.length}
              onSelect={handleExportGrouped}
            >
              {copy.exportMenu.grouped(dimensionLabel)}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!hasTrips}
              onSelect={() => void handleExportTrips()}
            >
              {copy.exportMenu.trips(DETAIL_TRIPS_LIMIT)}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {filters.hasFilters ? (
        <div className="flex flex-wrap items-center gap-2">
          <ActiveFilterChips chips={filters.activeChips} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClearFilters}
          >
            {financeCopy.page.clearFilters}
          </Button>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        {copy.dateBasis}
        {trips?.snapshotRefreshedAt ? (
          <> {copy.refreshedAt(formatDateTime(trips.snapshotRefreshedAt))}</>
        ) : null}
      </p>

      {isLoadError ? (
        <DetailAlertCard
          severity="critical"
          icon={<AlertCircle className="h-5 w-5" aria-hidden />}
          title={copy.error.title}
          items={[{ text: copy.error.description }]}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetry}
            >
              {copy.error.retry}
            </Button>
          }
        />
      ) : (
        <>
          <ProfitabilityKpiCards
            scope={scope}
            trips={trips}
            isLoading={tripsLoading}
            lossOnly={lossOnly}
            onLossOnlyChange={handleLossOnlyChange}
          />

          <ProfitabilityMasterDetailTable
            scope={scope}
            dimension={dimension}
            onDimensionChange={handleDimensionChange}
            from={from}
            to={to}
            lossOnly={lossOnly}
            aggregate={aggregateItems}
            marginBasis={aggregate?.marginBasis}
            aggregateLoading={aggregateLoading}
            emptyState={
              <ProfitabilityEmptyState
                scope={scope}
                period={period}
                onWidenPeriod={handleWidenPeriod}
                onViewPreviousMonth={handleViewPreviousMonth}
              />
            }
            expandedKey={expandedKey}
            onExpandedKeyChange={setExpandedKey}
          />
        </>
      )}
    </div>
  );
}
