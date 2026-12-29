import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  Download,
  Loader2,
  Route,
  TrendingUp,
} from "lucide-react";
import {
  ANALYSIS_PERIOD_URL_PARAMS,
  DEFAULT_MARGIN_DIMENSION,
  DEFAULT_PROFITABILITY_SCOPE,
  MARGIN_ANALYSIS_DIMENSIONS,
  PROFITABILITY_ALL_ROUTES,
  PROFITABILITY_LOSS_FILTER,
  PROFITABILITY_OPEN_PARAM,
  PROFITABILITY_ROUTES_PARAM,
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
  ProfitabilityAggregateItem,
  ProfitabilityScope,
  ProfitabilityTripsResponse,
} from "@features/finance/domain";
import { Button } from "@shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { EmptyState } from "@shared/ui/feedback-states";
import type { EntityListSortState } from "@shared/ui/table";
import { useToast } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import { formatDate, formatDateTime } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  AnalysisDimensionToggle,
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
import {
  DEFAULT_COST_SORT,
  hasRouteFrequency,
  nextCostSort,
  parseCostSort,
  resolveCostView,
  sortCostRows,
  splitFrequentRoutes,
} from "../utils/profitabilityCostView";
import { DETAIL_TRIPS_LIMIT } from "../utils/profitabilityExpandTripsFilters";
import {
  lossTripCount,
  showsMarginForScope,
  showsProfitabilityKpis,
} from "../utils/profitabilityScopeHelpers";

const copy = financeCopy.profitability;

/** El API lo informa; este valor solo se ve mientras carga. */
const DEFAULT_FREQUENT_MIN_TRIPS = 3;

const DIMENSION_OPTIONS = MARGIN_ANALYSIS_DIMENSIONS.map((value) => ({
  value,
  label: copy.filters.dimensions[value],
}));

/** Avisos bajo la tabla que antes iban en las tarjetas de costo y margen. */
function buildTableNotes(
  scope: ProfitabilityScope,
  trips: ProfitabilityTripsResponse | undefined,
) {
  const agg = trips?.aggregates;
  // Sin base operativa siguen las tarjetas y ellas lo dicen.
  if (!agg || showsProfitabilityKpis(scope, trips)) return {};
  const unrealizedCost =
    scope === "operational" ? 0 : (agg.unrealizedOperationalCost ?? 0);
  return {
    unrealizedCostNote:
      unrealizedCost > 0
        ? copy.metrics.unrealizedCostHint(formatMxCurrency(unrealizedCost))
        : undefined,
    missingCommissionNote:
      trips.pagination.total > 0 && (agg.totalTripCommission ?? 0) === 0
        ? copy.metrics.missingCommissionHint
        : undefined,
  };
}

/** «Solo frecuentes» sin ninguna ruta: el periodo no cambia solo, se ofrecen dos salidas. */
function NoFrequentRoutesState({
  items,
  minTrips,
  period,
  onWidenPeriod,
  onShowAll,
}: {
  items: readonly ProfitabilityAggregateItem[];
  minTrips: number;
  period: ResolvedAnalysisPeriod;
  onWidenPeriod: () => void;
  onShowAll: () => void;
}) {
  const emptyCopy = copy.routeTable.empty;
  const isWidestPeriod = period.choice === WIDEST_ANALYSIS_PERIOD_PRESET;
  const tripCount = items.reduce((total, item) => total + item.tripCount, 0);
  return (
    <div className="space-y-3 pb-6">
      <EmptyState
        className="pb-0"
        icon={<Route />}
        title={
          period.choice === "this_month"
            ? emptyCopy.titleThisMonth(minTrips)
            : emptyCopy.title(minTrips)
        }
        description={`${emptyCopy.found(tripCount, items.length)} ${
          isWidestPeriod ? emptyCopy.exitWidest : emptyCopy.exits
        }`}
      />
      <div className="flex flex-wrap justify-center gap-2">
        {!isWidestPeriod ? (
          <Button type="button" size="sm" variant="outline" className="h-11 sm:h-8" onClick={onWidenPeriod}>
            {copy.empty.widenPeriod}
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" className="h-11 sm:h-8" onClick={onShowAll}>
          {copy.routeTable.showAll}
        </Button>
      </div>
    </div>
  );
}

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
          <Button type="button" size="sm" variant="outline" className="h-11 sm:h-8" onClick={onViewPreviousMonth}>
            {copy.empty.viewPreviousMonth}
          </Button>
        ) : null}
        {!isWidestPeriod ? (
          <Button type="button" size="sm" variant="outline" className="h-11 sm:h-8" onClick={onWidenPeriod}>
            {copy.empty.widenPeriod}
          </Button>
        ) : null}
        {operational ? (
          <Button type="button" size="sm" variant="ghost" className="h-11 sm:h-8" asChild>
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
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useFinanceListingFilters<
    "scope" | "dimension" | "status" | "sortBy" | "sortOrder" | "open"
  >({
    filters: {
      scope: {},
      dimension: {},
      status: {},
      sortBy: {},
      sortOrder: {},
      open: { paramName: PROFITABILITY_OPEN_PARAM },
    },
    defaultFilterValues: {
      scope: "",
      dimension: "",
      status: "",
    },
    resetPageOnFilterChange: false,
    preserveParamsOnClear: [...ANALYSIS_PERIOD_URL_PARAMS],
  });

  const scope = parseProfitabilityScope(filters.filters.scope);
  const dimension = parseProfitabilityDimension(filters.filters.dimension);
  const showsMargin = showsMarginForScope(scope);
  const lossOnly =
    showsMargin && parseProfitabilityLossFilter(filters.filters.status);
  const { from, to } = period;

  /** Va en la URL: al volver de un viaje o entrar desde la unidad, la fila está abierta. */
  const expandedKey = filters.filters.open || null;
  const setExpandedKey = useCallback(
    (key: string | null) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (key) params.set(PROFITABILITY_OPEN_PARAM, key);
          else params.delete(PROFITABILITY_OPEN_PARAM);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const onlyFrequent =
    searchParams.get(PROFITABILITY_ROUTES_PARAM) !== PROFITABILITY_ALL_ROUTES;
  const handleOnlyFrequentChange = useCallback(
    (enabled: boolean) => {
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        if (enabled) params.delete(PROFITABILITY_ROUTES_PARAM);
        else params.set(PROFITABILITY_ROUTES_PARAM, PROFITABILITY_ALL_ROUTES);
        return params;
      });
    },
    [setSearchParams],
  );

  const handleScopeChange = useCallback(
    (value: ProfitabilityScope) => {
      filters.setFilters({
        scope: value === DEFAULT_PROFITABILITY_SCOPE ? "" : value,
        open: "",
        ...(showsMarginForScope(value) ? {} : { status: "" }),
      });
    },
    [filters],
  );

  const handleDimensionChange = useCallback(
    (value: MarginAnalysisDimension) => {
      filters.setFilters({
        dimension: value === DEFAULT_MARGIN_DIMENSION ? "" : value,
        open: "",
        sortBy: "",
        sortOrder: "",
      });
    },
    [filters],
  );

  const handleWidenPeriod = useCallback(() => {
    setRange(analysisPeriodUrlRange(WIDEST_ANALYSIS_PERIOD_PRESET, today));
  }, [setRange, today]);

  const handleViewPreviousMonth = useCallback(() => {
    setRange(previousMonthDateRange(today));
  }, [setRange, today]);

  const handleToggleLossOnly = () => {
    filters.setFilter("status", lossOnly ? "" : PROFITABILITY_LOSS_FILTER);
  };

  /** La vista solo usa totales: un renglón basta. */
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
  const operationalBasis = aggregateUsesOperationalBasis(
    aggregate?.items,
    aggregate?.marginBasis,
  );
  const costView = resolveCostView(
    dimension,
    scope,
    aggregate?.costAnalysis ?? aggregateLoading,
  );
  const { sortBy, sortOrder } = filters.filters;
  const sort = useMemo(
    () => parseCostSort(costView, sortBy, sortOrder),
    [costView, sortBy, sortOrder],
  );
  const handleSortChange = (next: EntityListSortState) => {
    const { field, direction } = nextCostSort(sort, next);
    const isDefault =
      field === DEFAULT_COST_SORT.field &&
      direction === DEFAULT_COST_SORT.direction;
    filters.setFilters({
      sortBy: isDefault ? "" : field,
      sortOrder: isDefault ? "" : direction,
    });
  };

  const minTrips = aggregate?.frequentMinTrips ?? DEFAULT_FREQUENT_MIN_TRIPS;
  /** Al cargar aún no se sabe: por ruta el interruptor se ve desde el inicio. */
  const hasFrequentFilter =
    dimension === "route" &&
    showsMargin &&
    (aggregateLoading || hasRouteFrequency(aggregate?.items));
  const filtersRoutes = hasFrequentFilter && onlyFrequent;

  /** Filas en pantalla, en su orden: tabla y CSV usan las mismas. */
  const { visible: aggregateItems, hidden: hiddenRoutes } = useMemo(() => {
    const received = aggregate?.items;
    if (!received) return { visible: undefined, hidden: null };
    const { visible, hidden } = filtersRoutes
      ? splitFrequentRoutes(received, operationalBasis, aggregate?.otherTotals)
      : { visible: received, hidden: null };
    return { visible: costView ? sortCostRows(visible, sort) : visible, hidden };
  }, [aggregate, costView, filtersRoutes, operationalBasis, sort]);
  const noFrequentRoutes =
    filtersRoutes && aggregateItems?.length === 0 && hiddenRoutes != null;
  const tripTotal = trips?.pagination.total ?? 0;
  const hasTrips = tripTotal > 0;
  const lossCount = lossTripCount(trips);

  const handleExportGrouped = () => {
    exportProfitabilityAggregateCsv(aggregateItems ?? [], {
      dimension,
      scope,
      from,
      to,
      operational: operationalBasis,
      costView,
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
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <ProfitabilityScopeToolbar scope={scope} onScopeChange={handleScopeChange} />
        <AnalysisDimensionToggle
          label={copy.filters.dimensionLabel}
          value={dimension}
          options={DIMENSION_OPTIONS}
          onChange={handleDimensionChange}
        />
        <div className="flex items-center gap-2 sm:flex-1 sm:gap-3">
          {showsMargin ? (
            <Button
              type="button"
              variant="outline"
              className={cn(
                "h-11 flex-1 px-3 sm:h-9 sm:flex-none",
                lossOnly && "border-primary bg-secondary",
              )}
              aria-pressed={lossOnly}
              disabled={!lossOnly && (!trips || lossCount === 0)}
              onClick={handleToggleLossOnly}
            >
              {trips
                ? copy.lossFilter.labelWithCount(lossCount, tripTotal)
                : copy.lossFilter.label}
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto h-11 sm:h-8"
                disabled={sampleLoading || (!aggregateItems?.length && !hasTrips)}
              >
                {sampleLoading ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Download aria-hidden />
                )}
                {copy.exportMenu.trigger}
                <ChevronDown aria-hidden />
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
      </div>

      {lossOnly ? (
        <p role="status" className="text-xs text-muted-foreground">
          {copy.lossFilter.activeHint}
        </p>
      ) : null}

      {!isLoadError && showsProfitabilityKpis(scope, trips) ? (
        <ProfitabilityKpiCards
          scope={scope}
          trips={trips}
          isLoading={tripsLoading}
        />
      ) : null}

      <ProfitabilityMasterDetailTable
        scope={scope}
        dimension={dimension}
        from={from}
        to={to}
        lossOnly={lossOnly}
        aggregate={aggregateItems}
        aggregateLoading={aggregateLoading}
        isError={isLoadError}
        onRetry={handleRetry}
        marginBasis={aggregate?.marginBasis}
        costAnalysis={
          aggregate ? (aggregate.costAnalysis ?? false) : undefined
        }
        totals={filtersRoutes ? aggregate?.frequentTotals : aggregate?.totals}
        pending={aggregate?.totals?.pending}
        sort={sort}
        onSortChange={handleSortChange}
        frequentRoutes={
          hasFrequentFilter
            ? {
                enabled: onlyFrequent,
                minTrips,
                hidden: hiddenRoutes,
                onChange: handleOnlyFrequentChange,
              }
            : undefined
        }
        refreshedAtLabel={
          trips?.snapshotRefreshedAt
            ? copy.refreshedAt(formatDateTime(trips.snapshotRefreshedAt))
            : undefined
        }
        {...buildTableNotes(scope, trips)}
        emptyState={
          noFrequentRoutes ? (
            <NoFrequentRoutesState
              items={aggregate?.items ?? []}
              minTrips={minTrips}
              period={period}
              onWidenPeriod={handleWidenPeriod}
              onShowAll={() => handleOnlyFrequentChange(false)}
            />
          ) : (
            <ProfitabilityEmptyState
              scope={scope}
              period={period}
              onWidenPeriod={handleWidenPeriod}
              onViewPreviousMonth={handleViewPreviousMonth}
            />
          )
        }
        expandedKey={expandedKey}
        onExpandedKeyChange={setExpandedKey}
      />
    </div>
  );
}
