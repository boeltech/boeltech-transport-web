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
  formatAdvancePeriodSpan,
  periodFromNextDeduction,
} from "../utils/advanceDeductionPeriod";
import {
  advanceAvailableAmount,
  advanceExceedsPayment,
  advanceNextDeductionAmount,
} from "../utils/advanceOpenAmounts";

const copy = settlementsCopy;
const advancesCopy = settlementsCopy.advancesList;

const OPEN_STATUSES: AdvanceStatus[] = ["disbursed", "partially_applied"];

function advanceOperatorName(advance: DriverAdvance): string {
  return advance.employeeFullName ?? advance.folio;
}

function exceedsDescription(advance: DriverAdvance, payment: number): string {
  const alertCopy = advancesCopy.exceedsPaymentAlert;
  const period = periodFromNextDeduction(advance.nextDeductionPeriod);
  const span = period
    ? formatAdvancePeriodSpan(period.periodStart, period.periodEnd)
    : "";
  const deduction = advanceNextDeductionAmount(advance);
  const paymentLabel = formatMxCurrency(payment);
  const shortfall = formatMxCurrency(deduction - payment);
  return deduction < advanceAvailableAmount(advance)
    ? alertCopy.descriptionWithPlan(
        span,
        paymentLabel,
        formatMxCurrency(deduction),
        shortfall,
      )
    : alertCopy.description(span, paymentLabel, shortfall);
}

/** Uno: monto y «Repartir en varios cortes». Dos o más: cuántos y de quiénes, sin botón. */
function AdvanceExceedsAlert({
  advances,
  paymentByEmployee,
  hasMorePages,
  onRepartir,
}: {
  advances: readonly DriverAdvance[];
  paymentByEmployee: ReadonlyMap<string, number>;
  hasMorePages: boolean;
  onRepartir?: (advance: DriverAdvance) => void;
}) {
  const alertCopy = advancesCopy.exceedsPaymentAlert;
  const [first] = advances;
  if (!first) return null;

  if (advances.length > 1) {
    const names = [
      ...new Map(
        advances.map((a) => [a.employeeId, advanceOperatorName(a)]),
      ).values(),
    ];
    return (
      <Alert variant="warning" data-testid="advance-exceeds-alert">
        <AlertTitle>
          {alertCopy.multipleTitle(advances.length, hasMorePages)}
        </AlertTitle>
        <AlertDescription>
          {alertCopy.multipleNames(names)}
          {onRepartir ? ` ${alertCopy.multipleAction}` : null}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="warning" data-testid="advance-exceeds-alert">
      <AlertTitle>{alertCopy.title(advanceOperatorName(first))}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <span>
          {exceedsDescription(
            first,
            paymentByEmployee.get(first.employeeId) ?? 0,
          )}
        </span>
        {onRepartir ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onRepartir(first)}
          >
            {alertCopy.action}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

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
        ? OPEN_STATUSES.join(",")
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
  const advancesList = useMemo(
    () => advancesData?.data ?? [],
    [advancesData?.data],
  );

  const employeeChipLabel = useEmployeeFilterChipLabel(
    employeeIdFilter,
    advancesList,
  );

  /**
   * Pago del siguiente corte antes de anticipos, por operador. Sale del mismo renglón que
   * «Se descuenta en»; el backlog no sirve porque puede hablar de otro pago.
   */
  const capacityByEmployee = useMemo(() => {
    const map = new Map<string, number>();
    for (const advance of advancesList) {
      if (advance.nextPaymentBeforeAdvances != null) {
        map.set(advance.employeeId, advance.nextPaymentBeforeAdvances);
      }
    }
    return map;
  }, [advancesList]);

  const exceedsAdvances = useMemo(() => {
    return advancesList.filter((a) =>
      advanceExceedsPayment(a, capacityByEmployee),
    );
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

  const pagination =
    !showLoadError && advancesData?.pagination
      ? {
          page: filters.page,
          totalPages: Math.max(1, advancesData.pagination.totalPages),
          total: advancesData.pagination.total,
          limit: advancesData.pagination.limit,
        }
      : undefined;

  const repartirCapacity = repartirAdvance
    ? (capacityByEmployee.get(repartirAdvance.employeeId) ?? null)
    : null;

  const isEmpty =
    !isLoading && !showLoadError && advancesList.length === 0;

  const isOpenStage = activeBucket === ADVANCE_OPEN_STAGE;
  const exceedsAlert =
    exceedsAdvances.length > 0 ? (
      <AdvanceExceedsAlert
        advances={exceedsAdvances}
        paymentByEmployee={capacityByEmployee}
        hasMorePages={(pagination?.totalPages ?? 1) > 1}
        onRepartir={canUpdate ? setRepartirAdvance : undefined}
      />
    ) : null;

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
          isOpenStage ? (
            exceedsAlert
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <Alert
                variant="info"
                data-testid="advance-not-reimbursement-alert"
              >
                <AlertTitle>
                  {advancesCopy.notReimbursementAlert.title}
                </AlertTitle>
                <AlertDescription>
                  {advancesCopy.notReimbursementAlert.description}
                </AlertDescription>
              </Alert>
            </div>
          )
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
                  : canCreate
                    ? copy.empty.advances
                    : copy.empty.advancesReadOnly
              }
              cta={
                canCreate
                  ? {
                      label: advancesCopy.primaryAction,
                      onClick: () => setAdvanceDialogOpen(true),
                      // La primaria es la del encabezado.
                      variant: "outline",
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
              variant={isOpenStage ? "open" : "pipeline"}
              onRepartir={
                canUpdate && isOpenStage
                  ? (advance) => setRepartirAdvance(advance)
                  : undefined
              }
              estimatedByEmployee={capacityByEmployee}
            />
          );

          return (
            <ListingResultsFrame
              entityLabelPlural={advancesCopy.entityLabelPlural}
              pagination={pagination}
              onPageChange={filters.setPage}
            >
              {resultsBody}
              {isOpenStage && !isLoading && !isEmpty ? (
                <p
                  className="border-t px-4 py-2.5 text-[13px] text-muted-foreground"
                  data-testid="advance-not-reimbursement-note"
                >
                  {advancesCopy.notReimbursementAlert.description}
                </p>
              ) : null}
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
