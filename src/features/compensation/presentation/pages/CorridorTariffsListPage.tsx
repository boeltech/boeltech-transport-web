import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, Plus } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells/ListPageShell";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { BranchStatus, useBranches } from "@features/branches";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useToast } from "@shared/hooks";
import {
  COMPENSATION_CORRIDORS_CREATE_QUERY,
  isCompensationCorridorsCreateQuery,
} from "../../application/compensationRoutes";
import {
  useCorridorBranchNameMap,
  useCorridorDuplicateCatalog,
  useCorridorTariffs,
  useTariffListTabCounts,
} from "../../application/hooks";
import { compensationCopy } from "../copy/compensationCopy";
import { CorridorTariffSheet, CorridorTariffsTable } from "../components";
import { TariffListTabs } from "../components/TariffListTabs";
import type { RouteCorridorTariff } from "../../domain/entities";
import { buildDuplicateCorridorIndex } from "../utils/corridorMatchKey";

const copy = compensationCopy.corridors;
const LIST_PAGE_SIZE = 20;

function parseActiveFilter(raw: string): boolean | undefined {
  if (raw === "active") return true;
  if (raw === "inactive") return false;
  return undefined;
}

/**
 * Rutas con tarifa fija — ListPageShell showHeader=false bajo el hub.
 * Un filtro toolbar (estado); banner duplicados → DetailAlertCard.
 */
export function CorridorTariffsListPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "update");
  const canManageCorridors =
    hasPermission("settlements", "update") ||
    hasPermission("settlements", "delete");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCorridor, setEditingCorridor] =
    useState<RouteCorridorTariff | null>(null);

  const filters = useListingFilters<"status">({
    filters: { status: {} },
    chipLabels: {
      status: (value) =>
        copy.filters.chipLabel(
          value === "active"
            ? copy.filters.active
            : value === "inactive"
              ? copy.filters.inactive
              : value,
        ),
    },
  });

  const statusFilter = filters.filters.status;
  const isActive = parseActiveFilter(statusFilter);

  const { data: branchesData } = useBranches({
    page: 1,
    limit: 100,
    filters: {
      isActive: true,
      status: BranchStatus.ACTIVE,
    },
  });

  const { data, isLoading, isFetching, isError, refetch } = useCorridorTariffs({
    search: filters.search.trim() || undefined,
    isActive,
    page: filters.page,
    pageSize: LIST_PAGE_SIZE,
  });

  const { tariffsCount, routesCount } = useTariffListTabCounts();

  const corridors = useMemo(() => data?.data ?? [], [data?.data]);
  const showLoadError = isError && !isLoading;

  const branchNameMap = useCorridorBranchNameMap(
    corridors,
    branchesData?.data ?? [],
  );

  const { data: duplicateCatalog = [] } = useCorridorDuplicateCatalog();

  const duplicateIndex = useMemo(
    () => buildDuplicateCorridorIndex(duplicateCatalog),
    [duplicateCatalog],
  );

  const hasDuplicates = duplicateIndex.duplicateIds.size > 0;

  const handleRefresh = useCallback(async () => {
    await refetch();
    toast({ title: compensationCopy.toasts.dataRefreshed, variant: "success" });
  }, [refetch, toast]);

  const openCreate = useCallback(() => {
    setEditingCorridor(null);
    setSheetOpen(true);
  }, []);

  const createQuery = searchParams.get(COMPENSATION_CORRIDORS_CREATE_QUERY);
  useEffect(() => {
    if (!isCompensationCorridorsCreateQuery(createQuery)) return;
    if (canCreate) {
      // Deep-link ?create=1: abrir sheet una vez y limpiar query.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-shot from URL
      openCreate();
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(COMPENSATION_CORRIDORS_CREATE_QUERY);
        return next;
      },
      { replace: true },
    );
  }, [canCreate, createQuery, openCreate, setSearchParams]);

  const openEdit = (corridor: RouteCorridorTariff) => {
    setEditingCorridor(corridor);
    setSheetOpen(true);
  };

  return (
    <>
      <ListPageShell
        showHeader
        title={copy.title}
        primaryAction={
          canCreate
            ? {
                label: copy.create,
                onClick: openCreate,
                icon: <Plus className="mr-2 h-4 w-4" />,
              }
            : undefined
        }
        beforeToolbar={
          <>
            <TariffListTabs
              active="routes"
              tariffsCount={tariffsCount}
              routesCount={routesCount}
            />
            {showLoadError ? (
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
            ) : null}
            {hasDuplicates && !showLoadError ? (
              <DetailAlertCard
                severity="warning"
                icon={<AlertTriangle className="h-5 w-5" aria-hidden />}
                title={copy.duplicateBannerTitle}
                items={[{ text: copy.duplicateBanner }]}
              />
            ) : null}
          </>
        }
        items={corridors}
        isLoading={isLoading || showLoadError}
        entityLabelPlural="rutas con tarifa fija"
        pagination={
          !showLoadError && data?.pagination
            ? {
                page: data.pagination.page,
                totalPages: data.pagination.totalPages,
                total: data.pagination.total,
                limit: data.pagination.limit,
              }
            : undefined
        }
        onPageChange={filters.setPage}
        emptyState={{
          icon: <Plus className="h-8 w-8 text-muted-foreground" />,
          title: copy.emptyTitle,
          description: copy.emptyDescription,
          cta: canCreate ? { label: copy.create, onClick: openCreate } : undefined,
          secondaryCta: filters.hasFilters
            ? {
                label: copy.clearFilters,
                onClick: filters.clearAll,
                variant: "outline",
              }
            : undefined,
        }}
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
          },
          filters: (
            <Select
              value={statusFilter || "all"}
              onValueChange={(value) =>
                filters.setFilter("status", value === "all" ? "" : value)
              }
            >
              <SelectTrigger
                className="w-44"
                aria-label={copy.filters.statusPlaceholder}
              >
                <SelectValue placeholder={copy.filters.statusPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{copy.filters.all}</SelectItem>
                <SelectItem value="active">{copy.filters.active}</SelectItem>
                <SelectItem value="inactive">{copy.filters.inactive}</SelectItem>
              </SelectContent>
            </Select>
          ),
          onRefresh: handleRefresh,
          isRefreshing: isFetching,
          activeFilterChips: filters.activeChips,
          onClearFilters: filters.clearAll,
          hasFilters: filters.hasFilters,
        }}
        renderTable={() =>
          showLoadError ? null : (
            <CorridorTariffsTable
              corridors={corridors}
              isLoading={isLoading}
              branchNameMap={branchNameMap}
              duplicateIds={duplicateIndex.duplicateIds}
              showActions={canManageCorridors}
              onEdit={canCreate ? openEdit : undefined}
              onActionComplete={() => {
                void refetch();
              }}
            />
          )
        }
      />

      <CorridorTariffSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        corridor={editingCorridor}
        existingCorridors={duplicateCatalog}
        canSave={canCreate}
        onSuccess={() => refetch()}
      />
    </>
  );
}
