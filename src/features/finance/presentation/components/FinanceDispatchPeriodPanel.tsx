/**
 * Correo del periodo embebido en el workbench Envíos (A1-12 / A1-18).
 *
 * Tarjetas por frecuencia + tabla con Documentos y CTA por fila.
 * La guía de 3 pasos queda al pie (P2-13: no domina el primer viewport).
 */

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { History, Plus } from "lucide-react";
import { Button } from "@shared/ui/button";
import { ListPageShell } from "@shared/ui/page-shells";
import { useQueryErrorToast } from "@shared/hooks";
import { useBillingSchemes } from "@features/settings/application/hooks/useBillingSchemes";
import { useBillingDispatchRuns, useFinanceListingFilters } from "@features/finance/application";
import {
  DISPATCH_RUN_STATUSES,
  type BillingDispatchRunListItem,
  type DispatchRunStatus,
} from "../../domain/billingDispatchRun.types";
import {
  DISPATCH_RUNS_PAGE_SIZE,
  FinanceDispatchRunsTable,
} from "./FinanceDispatchRunsTable";
import { FinanceDispatchPeriodChecklist } from "./FinanceDispatchPeriodChecklist";
import { FinanceDispatchPeriodFilters } from "./FinanceDispatchPeriodFilters";
import { FinanceDispatchPeriodSchemeCards } from "./FinanceDispatchPeriodSchemeCards";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { FINANCE_DISPATCH_DETAIL_PATH } from "../../application/financeRoutes";
import { countDispatchPeriodPanelFilters } from "../utils/dispatchPeriodListFilters";

const copy = dispatchRunsCopy.tab;
const emptyCopy = dispatchRunsCopy.tab.empty;
const filterCopy = dispatchRunsCopy.tab.filters;

function parseDispatchRunStatus(
  value: string | undefined,
): DispatchRunStatus | undefined {
  if (!value) return undefined;
  return (DISPATCH_RUN_STATUSES as readonly string[]).includes(value)
    ? (value as DispatchRunStatus)
    : undefined;
}

export interface FinanceDispatchPeriodPanelProps {
  /** Dentro del workbench: sin migas; Armar lo dispara el padre. */
  embedded?: boolean;
  canExecute?: boolean;
  onArmPeriod?: () => void;
  returnTo?: string | null;
}

export function FinanceDispatchPeriodPanel({
  embedded = false,
  canExecute = false,
  onArmPeriod,
  returnTo = null,
}: FinanceDispatchPeriodPanelProps) {
  const navigate = useNavigate();
  const { data: schemes = [], isLoading: schemesLoading } = useBillingSchemes();
  const [excludeEmptyScheduled, setExcludeEmptyScheduled] = useState(true);

  const filters = useFinanceListingFilters<"status" | "billingSchemeId">({
    filters: {
      status: { paramName: "dispatch_status" },
      billingSchemeId: { paramName: "billing_scheme_id" },
    },
    chipLabels: {
      status: (value) =>
        copy.filters.chipStatus(
          dispatchRunsCopy.status[value as DispatchRunStatus] ?? value,
        ),
      billingSchemeId: (value) =>
        copy.filters.chipScheme(
          schemes.find((s) => s.id === value)?.name ?? value,
        ),
    },
  });

  const statusFilter = parseDispatchRunStatus(filters.filters.status);
  const schemeFilter = filters.filters.billingSchemeId || undefined;
  const activePanelFilterCount = countDispatchPeriodPanelFilters({
    status: statusFilter ?? "",
    billingSchemeId: schemeFilter ?? "",
  });
  const hasPanelFilters = activePanelFilterCount > 0;

  useEffect(() => {
    if (filters.filters.status && !statusFilter) {
      filters.setFilter("status", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- listing filters contract
  }, [filters.filters.status, statusFilter, filters.setFilter]);

  const { data, isLoading, isError, error, refetch, isFetching } =
    useBillingDispatchRuns({
      page: filters.page,
      limit: DISPATCH_RUNS_PAGE_SIZE,
      status: statusFilter,
      billingSchemeId: schemeFilter,
      excludeEmptyScheduled,
    });

  const runs = data?.data ?? [];
  const schemesReady = !schemesLoading;
  const hasSchemes = schemesReady && schemes.length > 0;
  const noSchemes = schemesReady && schemes.length === 0;
  const listIdle = !isLoading && !filters.hasFilters && runs.length === 0;

  const shouldProbeEmptyScheduled =
    hasSchemes && listIdle && excludeEmptyScheduled;

  const emptyScheduledProbe = useBillingDispatchRuns({
    page: 1,
    limit: 5,
    excludeEmptyScheduled: false,
    enabled: shouldProbeEmptyScheduled,
  });

  const probeSettled =
    !shouldProbeEmptyScheduled ||
    (!emptyScheduledProbe.isLoading && !emptyScheduledProbe.isFetching);
  const hasHiddenEmptyScheduled =
    shouldProbeEmptyScheduled &&
    probeSettled &&
    (emptyScheduledProbe.data?.data?.length ?? 0) > 0;

  const showNoSchemesEmpty = listIdle && noSchemes;
  const showAutoEmpty =
    listIdle && hasSchemes && probeSettled && hasHiddenEmptyScheduled;
  const showVirginEmpty =
    listIdle && hasSchemes && probeSettled && !hasHiddenEmptyScheduled;

  useQueryErrorToast({
    isError,
    error,
    title: copy.loadError,
  });

  const schemeName = useCallback(
    (id: string | null) =>
      id ? schemes.find((s) => s.id === id)?.name ?? id : "—",
    [schemes],
  );

  const handleRefresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const handleView = useCallback(
    (id: string) => {
      navigate(FINANCE_DISPATCH_DETAIL_PATH(id), {
        state: returnTo ? { from: returnTo } : undefined,
      });
    },
    [navigate, returnTo],
  );

  const handleCreateScheme = useCallback(() => {
    navigate(copy.relatedConfig.href);
  }, [navigate]);

  const handleArm = useCallback(() => {
    if (onArmPeriod) {
      onArmPeriod();
      return;
    }
  }, [onArmPeriod]);

  const primaryAction =
    canExecute && noSchemes
      ? {
          label: emptyCopy.noSchemesCta,
          icon: <Plus className="h-4 w-4" />,
          onClick: handleCreateScheme,
          visible: true as const,
        }
      : {
          label: copy.executeCta,
          icon: <Plus className="h-4 w-4" />,
          onClick: handleArm,
          visible: canExecute,
        };

  const emptyState = filters.hasFilters
    ? {
        icon: <History className="h-10 w-10 text-muted-foreground" />,
        title: emptyCopy.recorteTitle,
        description: emptyCopy.withFilters,
        secondaryCta: {
          label: emptyCopy.clearFilters,
          onClick: filters.clearAll,
          variant: "outline" as const,
        },
      }
    : showNoSchemesEmpty
      ? {
          icon: <History className="h-10 w-10 text-muted-foreground" />,
          title: emptyCopy.noSchemesTitle,
          description: emptyCopy.noSchemesDescription,
          cta: canExecute
            ? {
                label: emptyCopy.noSchemesCta,
                icon: <Plus className="h-4 w-4" />,
                onClick: handleCreateScheme,
              }
            : undefined,
        }
      : showAutoEmpty
        ? {
            icon: <History className="h-10 w-10 text-muted-foreground" />,
            title: emptyCopy.autoEmptyTitle,
            description: emptyCopy.autoEmptyDescription,
            cta: canExecute
              ? {
                  label: copy.executeCta,
                  icon: <Plus className="h-4 w-4" />,
                  onClick: handleArm,
                }
              : undefined,
          }
        : {
            icon: <History className="h-10 w-10 text-muted-foreground" />,
            title: emptyCopy.title,
            description: emptyCopy.description,
            cta:
              canExecute && showVirginEmpty
                ? {
                    label: copy.executeCta,
                    icon: <Plus className="h-4 w-4" />,
                    onClick: handleArm,
                  }
                : undefined,
          };

  return (
    <div className="space-y-4">
      {hasSchemes ? (
        <FinanceDispatchPeriodSchemeCards schemes={schemes} />
      ) : null}

      <ListPageShell<BillingDispatchRunListItem>
        showHeader={!embedded}
        title={copy.title}
        description={embedded ? undefined : copy.subtitle}
        primaryAction={primaryAction}
        toolbar={{
          filters: (
            <>
              {/* Q-3: Armar en barra de filtros (header embedded no pinta primaryAction). */}
              {embedded && canExecute && hasSchemes ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleArm}
                >
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                  {copy.executeCta}
                </Button>
              ) : null}
              <Button
                type="button"
                variant={excludeEmptyScheduled ? "secondary" : "outline"}
                size="sm"
                onClick={() => setExcludeEmptyScheduled(!excludeEmptyScheduled)}
                aria-pressed={excludeEmptyScheduled}
                aria-label={filterCopy.hideEmptyScheduledAria}
              >
                {excludeEmptyScheduled
                  ? filterCopy.hideEmptyScheduledOn
                  : filterCopy.hideEmptyScheduledOff}
              </Button>
              <FinanceDispatchPeriodFilters
                key={hasPanelFilters ? "filters-active" : "filters-idle"}
                status={statusFilter ?? ""}
                billingSchemeId={schemeFilter ?? ""}
                schemes={schemes}
                activePanelFilterCount={activePanelFilterCount}
                onStatusChange={(value) => filters.setFilter("status", value)}
                onSchemeChange={(value) =>
                  filters.setFilter("billingSchemeId", value)
                }
              />
            </>
          ),
          onRefresh: handleRefresh,
          isRefreshing: isFetching,
          activeFilterChips: filters.activeChips,
          onClearFilters: filters.clearAll,
          hasFilters: filters.hasFilters,
        }}
        isLoading={
          isLoading ||
          schemesLoading ||
          (shouldProbeEmptyScheduled && !probeSettled)
        }
        items={runs}
        pagination={
          data?.pagination
            ? {
                page: filters.page,
                totalPages: data.pagination.totalPages,
                total: data.pagination.total,
                limit: data.pagination.limit ?? DISPATCH_RUNS_PAGE_SIZE,
              }
            : undefined
        }
        onPageChange={filters.setPage}
        entityLabelPlural={copy.entityLabelPlural}
        renderTable={() => (
          <FinanceDispatchRunsTable
            runs={runs}
            isLoading={isLoading}
            schemeName={schemeName}
            onView={handleView}
          />
        )}
        emptyState={emptyState}
      />

      {/* P2-13: guía al pie, no en el primer viewport. */}
      <FinanceDispatchPeriodChecklist />
    </div>
  );
}
