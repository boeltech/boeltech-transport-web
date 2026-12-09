import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Users } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useToast } from "@shared/hooks";
import { ChangeTariffSheet } from "@features/compensation/presentation";
import {
  useOperatorPaymentReadiness,
} from "../../application/hooks";
import type { OperatorPaymentAttentionFilter } from "../../domain/enums";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentsAttentionChips } from "../components/OperatorPaymentsAttentionChips";
import { OperatorPaymentsTable } from "../components/OperatorPaymentsTable";
import { OperatorPaymentReadinessPanel } from "../components/OperatorPaymentReadinessPanel";
import { settlementsCopy } from "../copy/settlementsCopy";
import { sortOperatorsByAttentionPriority } from "../utils/operatorPaymentSort";
import { useOperatorPaySchedule } from "../hooks/useOperatorPaySchedule";

const copy = settlementsCopy.operatorsList;
const PAGE_SIZE = 25;

/**
 * Operadores — superficie canónica de asignación (D18 / CA-U).
 * Mutación única: ChangeTariffSheet (D19). Sin BatchSheet ni picker previo.
 */
export function OperatorPaymentsOperatorsPage() {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const canAssign = hasPermission("settlements", "update");
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useListingFilters({
    filters: {},
  });

  const [attention, setAttention] =
    useState<OperatorPaymentAttentionFilter | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeEmployeeIds, setChangeEmployeeIds] = useState<string[]>([]);
  const [changeMode, setChangeMode] = useState<"assign" | "change">("assign");
  const paySchedule = useOperatorPaySchedule();

  const attentionProbe = useOperatorPaymentReadiness({
    attention: "needs_attention",
    page: 1,
    pageSize: 1,
    enabled: attention === null,
  });

  /** Filtro inicial según el sondeo: se ajusta en el render, una sola vez. */
  if (attention === null && attentionProbe.isSuccess) {
    const needsAttention = (attentionProbe.data?.pagination.total ?? 0) > 0;
    setAttention(needsAttention ? "needs_attention" : "all");
  }

  const resolvedAttention: OperatorPaymentAttentionFilter =
    attention ?? "needs_attention";

  const listQuery = useOperatorPaymentReadiness({
    attention: resolvedAttention,
    page: filters.page,
    pageSize: PAGE_SIZE,
    enabled: attention !== null,
  });

  const countAll = useOperatorPaymentReadiness({
    attention: "all",
    page: 1,
    pageSize: 1,
    enabled: attention !== null,
  });
  const countReady = useOperatorPaymentReadiness({
    attention: "ready",
    page: 1,
    pageSize: 1,
    enabled: attention !== null,
  });
  const countAttention = useOperatorPaymentReadiness({
    attention: "needs_attention",
    page: 1,
    pageSize: 1,
    enabled: attention !== null,
  });

  const operators = useMemo(
    () => listQuery.data?.data ?? [],
    [listQuery.data?.data],
  );

  const filteredOperators = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const filtered = !q
      ? operators
      : operators.filter((row) => row.fullName.toLowerCase().includes(q));
    return sortOperatorsByAttentionPriority(filtered);
  }, [operators, filters.search]);

  useEffect(() => {
    if (filteredOperators.length === 0) {
      setSelectedId(null);
      return;
    }
    if (
      selectedId &&
      filteredOperators.some((row) => row.employeeId === selectedId)
    ) {
      return;
    }
    setSelectedId(filteredOperators[0]!.employeeId);
  }, [filteredOperators, selectedId]);

  const selectedOperator: OperatorPaymentReadiness | null = useMemo(() => {
    if (!selectedId) return null;
    return filteredOperators.find((row) => row.employeeId === selectedId) ?? null;
  }, [filteredOperators, selectedId]);

  /**
   * Deep-link D20/D21: ?employee= / ?assign= abre el Sheet canónico.
   * El estado se ajusta en el render (una vez por enlace); el efecto solo limpia la URL.
   */
  const deepLinkRaw = canAssign
    ? searchParams.get("employee")?.trim() || searchParams.get("assign")?.trim() || ""
    : "";
  const [handledDeepLink, setHandledDeepLink] = useState("");
  if (deepLinkRaw !== handledDeepLink) {
    setHandledDeepLink(deepLinkRaw);
    const ids = deepLinkRaw.split(",").map((id) => id.trim()).filter(Boolean);
    if (ids.length > 0) {
      const first = ids[0]!;
      setSelectedId(first);
      setChangeEmployeeIds(ids);
      const target = filteredOperators.find((row) => row.employeeId === first);
      setChangeMode(!target || target.status === "no_template" || !target.template ? "assign" : "change");
      setChangeOpen(true);
    }
  }
  useEffect(() => {
    if (!deepLinkRaw) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("employee");
        next.delete("assign");
        return next;
      },
      { replace: true },
    );
  }, [deepLinkRaw, setSearchParams]);

  const showLoadError = listQuery.isError && !listQuery.isLoading && attention !== null;
  const isBootstrapping = attention === null;

  const handleAttentionChange = useCallback(
    (next: OperatorPaymentAttentionFilter) => {
      setAttention(next);
      filters.setPage(1);
    },
    [filters],
  );

  const handleRefresh = useCallback(async () => {
    await Promise.all([
      listQuery.refetch(),
      countAll.refetch(),
      countReady.refetch(),
      countAttention.refetch(),
    ]);
    toast({ title: settlementsCopy.toasts.dataRefreshed, variant: "success" });
  }, [listQuery, countAll, countReady, countAttention, toast]);

  const openChangeTariff = useCallback(
    (employeeIds: string[] = []) => {
      const ids =
        employeeIds.length > 0
          ? employeeIds
          : selectedId
            ? [selectedId]
            : [];
      if (ids.length === 0) return;
      const first = filteredOperators.find((row) => row.employeeId === ids[0]);
      const assignMode =
        ids.length > 1 ||
        !first ||
        first.status === "no_template" ||
        !first.template;
      setChangeEmployeeIds(ids);
      setChangeMode(assignMode ? "assign" : "change");
      setChangeOpen(true);
    },
    [filteredOperators, selectedId],
  );

  const handleChangeSuccess = useCallback(() => {
    setChangeEmployeeIds([]);
    void listQuery.refetch();
    void countAll.refetch();
    void countReady.refetch();
    void countAttention.refetch();
  }, [listQuery, countAll, countReady, countAttention]);

  const changeOperators = useMemo(() => {
    return changeEmployeeIds.map((id) => {
      const row = filteredOperators.find((o) => o.employeeId === id);
      return { employeeId: id, fullName: row?.fullName ?? null };
    });
  }, [changeEmployeeIds, filteredOperators]);

  const chipCounts = useMemo(
    () => ({
      all: countAll.data?.pagination.total,
      ready: countReady.data?.pagination.total,
      needs_attention: countAttention.data?.pagination.total,
    }),
    [
      countAll.data?.pagination.total,
      countReady.data?.pagination.total,
      countAttention.data?.pagination.total,
    ],
  );

  const pagination =
    !showLoadError && listQuery.data?.pagination
      ? {
          page: filters.page,
          totalPages: listQuery.data.pagination.totalPages,
          total: listQuery.data.pagination.total,
          limit: listQuery.data.pagination.limit,
        }
      : undefined;

  return (
    <>
      <ListPageShell
        showHeader
        title={copy.title}
        description={copy.description}
        primaryAction={
          canAssign
            ? {
                label: copy.assignBatch,
                onClick: () => openChangeTariff(selectedId ? [selectedId] : []),
                icon: <Users className="mr-2 h-4 w-4" />,
              }
            : undefined
        }
        beforeToolbar={
          showLoadError ? (
            <DetailAlertCard
              severity="critical"
              title={copy.loadErrorTitle}
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
                  {copy.retry}
                </Button>
              }
            >
              <p>{copy.loadError}</p>
            </DetailAlertCard>
          ) : null
        }
        items={filteredOperators}
        isLoading={isBootstrapping || listQuery.isLoading || showLoadError}
        pagination={pagination}
        onPageChange={filters.setPage}
        entityLabelPlural={copy.entityLabelPlural}
        emptyState={{
          icon: <Users className="h-8 w-8 text-muted-foreground" />,
          title:
            resolvedAttention === "all" && !filters.search.trim()
              ? copy.emptyAllTitle
              : copy.emptyTitle,
          description:
            resolvedAttention === "all" && !filters.search.trim()
              ? copy.emptyAllDescription
              : copy.emptyDescription,
        }}
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
          },
          filters: (
            <OperatorPaymentsAttentionChips
              value={resolvedAttention}
              onChange={handleAttentionChange}
              counts={chipCounts}
            />
          ),
          onRefresh: handleRefresh,
          isRefreshing: listQuery.isFetching,
        }}
        renderTable={() =>
          showLoadError ? null : (
            <div
              className="grid items-stretch gap-0 lg:grid-cols-[minmax(0,1fr)_340px]"
              data-testid="operators-work-grid"
            >
              <div className="min-w-0 lg:border-r">
                <OperatorPaymentsTable
                  operators={filteredOperators}
                  isLoading={listQuery.isLoading || isBootstrapping}
                  selectedEmployeeId={selectedId}
                  onSelect={(row) => setSelectedId(row.employeeId)}
                  paySchedule={paySchedule.enabled && !paySchedule.failed ? paySchedule.schedule : null}
                />
              </div>
              <OperatorPaymentReadinessPanel
                operator={selectedOperator}
                canAssign={canAssign}
                onAssignTariff={(employeeId) => openChangeTariff([employeeId])}
              />
            </div>
          )
        }
      />

      {canAssign ? (
        <ChangeTariffSheet
          open={changeOpen}
          onOpenChange={(open) => {
            setChangeOpen(open);
            if (!open) setChangeEmployeeIds([]);
          }}
          operators={changeOperators}
          mode={changeMode}
          onDone={handleChangeSuccess}
        />
      ) : null}
    </>
  );
}
