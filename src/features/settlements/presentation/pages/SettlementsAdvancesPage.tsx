import { useCallback, useMemo, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { DetailAlertCard } from "@shared/ui/data-display";
import { EmptyState } from "@shared/ui/feedback-states";
import {
  ListingResultsFrame,
  type ActiveFilterChip,
} from "@shared/ui/listing";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useToast } from "@shared/hooks";
import { EmployeeAsyncCombobox } from "@shared/ui/employee-async-combobox";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  useDriverAdvances,
  useSettlementWorkbench,
} from "../../application/hooks";
import type { AdvanceStatus } from "../../domain/enums";
import type { DriverAdvance } from "../../domain/entities";
import {
  AdvancePeriodDeductionSheet,
  DriverAdvancesTable,
  DriverAdvanceCreateDialog,
  SettlementPipelineChevrons,
} from "../components";
import { useEmployeeFilterChipLabel } from "../hooks/useEmployeeFilterChipLabel";
import {
  ADVANCE_OPEN_STAGE,
  normalizeAdvancePipelineStage,
  type AdvancePipelineStage,
} from "../utils/advancePipelineStage";
import {
  fallbackAdvanceDeductionPeriod,
  formatAdvancePeriodSpan,
  resolveAdvanceDeductionPeriod,
  type AdvanceDeductionPeriod,
} from "../utils/advanceDeductionPeriod";
import { advanceVisibleBalance } from "../utils/advanceOpenAmounts";

const copy = settlementsCopy;
const advancesCopy = settlementsCopy.advancesList;

const OPEN_STATUSES: AdvanceStatus[] = ["disbursed", "partially_applied"];

/**
 * Anticipos workbench — pipeline 4 etapas + P10 Repartir (F4) · TEC-B F7 Abiertos.
 */
export function SettlementsAdvancesPage() {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "create");
  const canUpdate = hasPermission("settlements", "update");
  const [advanceDialogOpen, setAdvanceDialogOpen] = useState(false);
  const [repartirAdvance, setRepartirAdvance] = useState<DriverAdvance | null>(
    null,
  );

  const openCreate = useCallback(() => setAdvanceDialogOpen(true), []);

  const filters = useListingFilters<"employeeId" | "stage">({
    filters: {
      employeeId: {},
      stage: {},
    },
    defaultFilterValues: { stage: ADVANCE_OPEN_STAGE },
    preserveParamsOnClear: ["stage"],
  });

  const activeBucket: AdvancePipelineStage = normalizeAdvancePipelineStage(
    filters.filters.stage || undefined,
  );
  const employeeIdFilter = filters.filters.employeeId || "";
  const { setFilters } = filters;

  const setActiveBucket = useCallback(
    (stage: AdvancePipelineStage) => {
      setFilters({ stage });
    },
    [setFilters],
  );

  const {
    data: advancesData,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useDriverAdvances({
    employeeId: employeeIdFilter || undefined,
    status:
      activeBucket === "open"
        ? undefined
        : activeBucket === "deducted"
          ? "fully_applied"
          : activeBucket,
    search: filters.search.trim() || undefined,
    page: filters.page,
    pageSize: 25,
  });

  const { data: openDisbursed } = useDriverAdvances({
    status: "disbursed",
    page: 1,
    pageSize: 1,
  });
  const { data: openPartial } = useDriverAdvances({
    status: "partially_applied",
    page: 1,
    pageSize: 1,
  });
  const { data: pendingApprovalCount } = useDriverAdvances({
    status: "pending_approval",
    page: 1,
    pageSize: 1,
  });
  const { data: pendingDisburseCount } = useDriverAdvances({
    status: "pending_disbursement",
    page: 1,
    pageSize: 1,
  });
  const { data: deductedCount } = useDriverAdvances({
    status: "fully_applied",
    page: 1,
    pageSize: 1,
  });

  const { data: workbenchData } = useSettlementWorkbench();

  const showLoadError = isError && !isLoading;
  /** Fuente de verdad = API (`search` server-side); bucket open aún acota statuses en cliente. */
  const advancesList = useMemo(() => {
    const rows = advancesData?.data ?? [];
    if (activeBucket === "open") {
      return rows.filter((a) =>
        OPEN_STATUSES.includes(a.status as AdvanceStatus),
      );
    }
    return rows;
  }, [activeBucket, advancesData?.data]);

  const employeeChipLabel = useEmployeeFilterChipLabel(
    employeeIdFilter,
    advancesList,
  );

  const fallbackPeriod = useMemo(() => fallbackAdvanceDeductionPeriod(), []);

  /**
   * Pago estimado por operador desde backlog del workbench (Ant-Abiertos).
   * Honest fallback hasta que advances exponga capacidad / `next_deduction_period`.
   */
  const capacityByEmployee = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of workbenchData?.backlog ?? []) {
      if (row.estimatedNetAmount != null) {
        map.set(row.employeeId, row.estimatedNetAmount);
      }
    }
    return map;
  }, [workbenchData?.backlog]);

  const deductionPeriodByEmployee = useMemo(() => {
    const map = new Map<string, AdvanceDeductionPeriod>();
    for (const row of workbenchData?.backlog ?? []) {
      map.set(
        row.employeeId,
        resolveAdvanceDeductionPeriod(row.employeeId, [row], fallbackPeriod),
      );
    }
    return map;
  }, [fallbackPeriod, workbenchData?.backlog]);

  const exceedsAdvances = useMemo(() => {
    return advancesList.filter((a) => {
      if (!OPEN_STATUSES.includes(a.status as AdvanceStatus)) return false;
      const balance = advanceVisibleBalance(a);
      const capacity = capacityByEmployee.get(a.employeeId);
      if (capacity == null) return false;
      return balance > capacity;
    });
  }, [advancesList, capacityByEmployee]);

  const pipelineBuckets = useMemo(() => {
    const openCount =
      (openDisbursed?.pagination.total ?? 0) +
      (openPartial?.pagination.total ?? 0);
    return [
      {
        id: "pending_approval",
        label: advancesCopy.pipeline.pendingApproval,
        count: pendingApprovalCount?.pagination.total ?? 0,
        amount: undefined as number | undefined,
        isActive: activeBucket === "pending_approval",
        onClick: () => {
          setActiveBucket("pending_approval");
        },
      },
      {
        id: "pending_disbursement",
        label: advancesCopy.pipeline.pendingDisbursement,
        count: pendingDisburseCount?.pagination.total ?? 0,
        amount: undefined,
        isActive: activeBucket === "pending_disbursement",
        onClick: () => {
          setActiveBucket("pending_disbursement");
        },
      },
      {
        id: "open",
        label: advancesCopy.pipeline.open,
        count: openCount,
        amount: workbenchData?.summary.advancesDeductibleEstimate,
        isActive: activeBucket === ADVANCE_OPEN_STAGE,
        onClick: () => {
          setActiveBucket(ADVANCE_OPEN_STAGE);
        },
      },
      {
        id: "deducted",
        label: advancesCopy.pipeline.deducted,
        count: deductedCount?.pagination.total ?? 0,
        amount: undefined,
        isActive: activeBucket === "deducted",
        onClick: () => {
          setActiveBucket("deducted");
        },
      },
    ];
  }, [
    activeBucket,
    deductedCount?.pagination.total,
    openDisbursed?.pagination.total,
    openPartial?.pagination.total,
    pendingApprovalCount?.pagination.total,
    pendingDisburseCount?.pagination.total,
    setActiveBucket,
    workbenchData?.summary.advancesDeductibleEstimate,
  ]);

  const activeFilterChips: ActiveFilterChip[] = employeeIdFilter
    ? [
        ...filters.activeChips.filter((chip) => chip.id !== "stage"),
        {
          id: "employeeId",
          label: employeeChipLabel,
          onRemove: () => filters.setFilter("employeeId", ""),
        },
      ]
    : filters.activeChips.filter((chip) => chip.id !== "stage");

  const handleRefresh = useCallback(async () => {
    await refetch();
    toast({ title: copy.toasts.dataRefreshed, variant: "success" });
  }, [refetch, toast]);

  /** D4: pie «Mostrando…» = total API (search/status) o suma open cuando no hay search. */
  const visibleResultsTotal = useMemo(() => {
    if (filters.search.trim()) {
      return advancesData?.pagination.total ?? advancesList.length;
    }
    if (activeBucket === "open") {
      return (
        (openDisbursed?.pagination.total ?? 0) +
        (openPartial?.pagination.total ?? 0)
      );
    }
    return advancesData?.pagination.total ?? 0;
  }, [
    activeBucket,
    advancesData?.pagination.total,
    advancesList.length,
    filters.search,
    openDisbursed?.pagination.total,
    openPartial?.pagination.total,
  ]);

  const pagination =
    !showLoadError && advancesData?.pagination
      ? {
          page: filters.page,
          totalPages: Math.max(
            1,
            Math.ceil(
              visibleResultsTotal / Math.max(1, advancesData.pagination.limit),
            ),
          ),
          total: visibleResultsTotal,
          limit: advancesData.pagination.limit,
        }
      : undefined;

  const repartirCapacity = repartirAdvance
    ? (capacityByEmployee.get(repartirAdvance.employeeId) ?? null)
    : null;

  const isEmpty =
    !isLoading && !showLoadError && advancesList.length === 0;

  const exceedsAlertPeriod =
    exceedsAdvances[0] != null
      ? resolveAdvanceDeductionPeriod(
          exceedsAdvances[0].employeeId,
          workbenchData?.backlog,
          fallbackPeriod,
        )
      : null;

  return (
    <>
      <WorkbenchPageShell
        showHeader
        title={advancesCopy.title}
        description={advancesCopy.description}
        primaryAction={
          canCreate
            ? {
                label: advancesCopy.primaryAction,
                onClick: openCreate,
                icon: <Plus className="mr-2 h-4 w-4" />,
              }
            : undefined
        }
        buckets={[]}
        beforeAwareness={
          <div className="space-y-3">
            <SettlementPipelineChevrons
              buckets={pipelineBuckets}
              ariaLabel={advancesCopy.pipeline.ariaLabel}
              amountMissingSumLabel={advancesCopy.pipeline.amountMissingSum}
            />
            <p className="text-xs text-muted-foreground">
              {advancesCopy.pipeline.openHint}
            </p>
          </div>
        }
        afterAwareness={
          <div className="grid gap-3 md:grid-cols-2">
            {exceedsAdvances[0] && exceedsAlertPeriod ? (
              <Alert variant="warning" data-testid="advance-exceeds-alert">
                <AlertTitle>
                  {advancesCopy.exceedsPaymentAlert.title(
                    exceedsAdvances[0].employeeFullName ??
                      exceedsAdvances[0].folio,
                  )}
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    {(() => {
                      const bal = advanceVisibleBalance(exceedsAdvances[0]!);
                      const capacity =
                        capacityByEmployee.get(exceedsAdvances[0]!.employeeId) ??
                        0;
                      const netAfter = capacity - bal;
                      return advancesCopy.exceedsPaymentAlert.description(
                        formatAdvancePeriodSpan(
                          exceedsAlertPeriod.periodStart,
                          exceedsAlertPeriod.periodEnd,
                        ),
                        formatMxCurrency(capacity),
                        formatMxCurrency(netAfter),
                      );
                    })()}
                  </span>
                  {canUpdate ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRepartirAdvance(exceedsAdvances[0]!)}
                    >
                      {advancesCopy.exceedsPaymentAlert.action}
                    </Button>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}
            <Alert variant="info" data-testid="advance-not-reimbursement-alert">
              <AlertTitle>
                {advancesCopy.notReimbursementAlert.title}
              </AlertTitle>
              <AlertDescription>
                {advancesCopy.notReimbursementAlert.description}
              </AlertDescription>
            </Alert>
          </div>
        }
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.fields.searchPlaceholder,
            ariaLabel: copy.fields.searchAriaLabel,
            className: "sm:w-auto sm:min-w-[20rem] sm:max-w-xl sm:flex-1",
          },
          onRefresh: handleRefresh,
          isRefreshing: isFetching,
          activeFilterChips,
          onClearFilters: filters.clearAll,
          hasFilters: filters.hasFilters,
          // V-M7: Operate fija tabla; toggle lista/grid fuera del toolbar.
          filters: (
            <EmployeeAsyncCombobox
              id="settlements-advances-employee-filter"
              value={employeeIdFilter}
              onChange={(id) => filters.setFilter("employeeId", id)}
              allowClear
              placeholder={advancesCopy.operatorAll}
              className="w-[220px]"
            />
          ),
        }}
        renderContent={() => {
          if (showLoadError) {
            return (
              <DetailAlertCard
                severity="critical"
                icon={<AlertCircle className="h-5 w-5" aria-hidden />}
                title={advancesCopy.loadErrorTitle}
                items={[{ text: advancesCopy.loadError }]}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void refetch();
                    }}
                  >
                    {advancesCopy.retry}
                  </Button>
                }
              />
            );
          }

          const resultsBody = isEmpty ? (
            <EmptyState
              icon={<Plus className="h-8 w-8 text-muted-foreground" />}
              title={copy.empty.advancesTitle}
              description={
                filters.hasFilters
                  ? copy.empty.withFiltersDescription
                  : copy.empty.advances
              }
              cta={
                canCreate
                  ? {
                      label: advancesCopy.primaryAction,
                      onClick: () => setAdvanceDialogOpen(true),
                    }
                  : undefined
              }
              secondaryCta={
                filters.hasFilters
                  ? {
                      label: copy.empty.clearFilters,
                      onClick: filters.clearAll,
                      variant: "outline",
                    }
                  : undefined
              }
            />
          ) : (
            <DriverAdvancesTable
              advances={advancesList}
              isLoading={isLoading}
              variant={activeBucket === ADVANCE_OPEN_STAGE ? "open" : "pipeline"}
              onRepartir={
                canUpdate && activeBucket === ADVANCE_OPEN_STAGE
                  ? (advance) => setRepartirAdvance(advance)
                  : undefined
              }
              estimatedByEmployee={capacityByEmployee}
              deductionPeriodByEmployee={deductionPeriodByEmployee}
              fallbackDeductionPeriod={fallbackPeriod}
            />
          );

          return (
            <ListingResultsFrame
              entityLabelPlural={advancesCopy.entityLabelPlural}
              pagination={pagination}
              onPageChange={filters.setPage}
            >
              {resultsBody}
            </ListingResultsFrame>
          );
        }}
      />

      <DriverAdvanceCreateDialog
        open={advanceDialogOpen}
        onOpenChange={setAdvanceDialogOpen}
      />
      <AdvancePeriodDeductionSheet
        advance={repartirAdvance}
        open={Boolean(repartirAdvance)}
        onOpenChange={(open) => {
          if (!open) setRepartirAdvance(null);
        }}
        periodCapacity={repartirCapacity}
      />
    </>
  );
}
