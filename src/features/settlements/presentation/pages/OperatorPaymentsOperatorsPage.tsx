import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Users } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useToast } from "@shared/hooks";
import {
  ChangeTariffSheet,
  ScheduledChangeSheet,
} from "@features/compensation/presentation";
import type { AssignmentPayRhythm } from "@features/compensation/domain/entities";
import { useOperatorPaymentReadiness } from "../../application/hooks";
import type { OperatorPaymentListChip } from "../../domain/enums";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentsAttentionChips } from "../components/OperatorPaymentsAttentionChips";
import { OperatorPaymentsTable } from "../components/OperatorPaymentsTable";
import { OperatorPaymentReadinessPanel } from "../components/OperatorPaymentReadinessPanel";
import { settlementsCopy } from "../copy/settlementsCopy";
import { sortOperatorsByAttentionPriority } from "../utils/operatorPaymentSort";
import { chipToOperatorsQuery } from "../utils/operatorListFilter";
import { useOperatorPaySchedule } from "../hooks/useOperatorPaySchedule";
import type { OperatorRowActionKind } from "../utils/operatorRowAction";

const copy = settlementsCopy.operatorsList;
const PAGE_SIZE = 25;

function asPayRhythm(raw: string | null | undefined): AssignmentPayRhythm | null {
  if (raw === "weekly" || raw === "biweekly" || raw === "monthly") return raw;
  return null;
}

/**
 * Operadores — superficie canónica de asignación (D18 / CA-U / TEC-A F3).
 * Mutación: ChangeTariffSheet + ScheduledChangeSheet (C2/C3). Conteos vía C4 `summary`.
 */
export function OperatorPaymentsOperatorsPage() {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const canAssign = hasPermission("settlements", "update");
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useListingFilters({
    filters: {},
  });

  const [chip, setChip] = useState<OperatorPaymentListChip | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeEmployeeIds, setChangeEmployeeIds] = useState<string[]>([]);
  const [changeMode, setChangeMode] = useState<"assign" | "change">("assign");
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const [scheduledEmployeeId, setScheduledEmployeeId] = useState<string | null>(null);
  const paySchedule = useOperatorPaySchedule();

  const bootstrap = useOperatorPaymentReadiness({
    attention: "all",
    page: 1,
    pageSize: 1,
    enabled: chip === null,
  });

  if (chip === null && bootstrap.isSuccess) {
    const needs = bootstrap.data?.summary?.needsAttention ?? 0;
    setChip(needs > 0 ? "needs_attention" : "all");
  }

  const resolvedChip: OperatorPaymentListChip = chip ?? "needs_attention";
  const queryFilter = chipToOperatorsQuery(resolvedChip);

  const listQuery = useOperatorPaymentReadiness({
    attention: queryFilter.attention,
    status: queryFilter.status,
    page: filters.page,
    pageSize: PAGE_SIZE,
    enabled: chip !== null,
  });

  const summary = listQuery.data?.summary ?? bootstrap.data?.summary ?? null;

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

  const scheduledOperator = useMemo(() => {
    if (!scheduledEmployeeId) return null;
    return (
      filteredOperators.find((row) => row.employeeId === scheduledEmployeeId) ??
      selectedOperator
    );
  }, [filteredOperators, scheduledEmployeeId, selectedOperator]);

  /**
   * Deep-link D20/D21: ?employee= / ?assign= abre el Sheet canónico.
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

  const showLoadError = listQuery.isError && !listQuery.isLoading && chip !== null;
  const isBootstrapping = chip === null;

  const handleChipChange = useCallback(
    (next: OperatorPaymentListChip) => {
      setChip(next);
      filters.setPage(1);
    },
    [filters],
  );

  const handleRefresh = useCallback(async () => {
    await listQuery.refetch();
    toast({ title: settlementsCopy.toasts.dataRefreshed, variant: "success" });
  }, [listQuery, toast]);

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

  const openScheduled = useCallback((employeeId: string) => {
    setScheduledEmployeeId(employeeId);
    setSelectedId(employeeId);
    setScheduledOpen(true);
  }, []);

  const handleRowAction = useCallback(
    (row: OperatorPaymentReadiness, kind: OperatorRowActionKind) => {
      setSelectedId(row.employeeId);
      if (kind === "view_scheduled") {
        openScheduled(row.employeeId);
        return;
      }
      openChangeTariff([row.employeeId]);
    },
    [openChangeTariff, openScheduled],
  );

  const handleChangeSuccess = useCallback(() => {
    setChangeEmployeeIds([]);
    void listQuery.refetch();
  }, [listQuery]);

  const changeOperators = useMemo(() => {
    return changeEmployeeIds.map((id) => {
      const row = filteredOperators.find((o) => o.employeeId === id);
      return { employeeId: id, fullName: row?.fullName ?? null };
    });
  }, [changeEmployeeIds, filteredOperators]);

  const [isTabletViewport, setIsTabletViewport] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsTabletViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const showPayColumns =
    paySchedule.enabled && !paySchedule.failed && !isTabletViewport;

  const pagination =
    !showLoadError && listQuery.data?.pagination
      ? {
          page: filters.page,
          totalPages: listQuery.data.pagination.totalPages,
          total: listQuery.data.pagination.total,
          limit: listQuery.data.pagination.limit,
        }
      : undefined;

  const scheduledPayload = scheduledOperator?.nextChange
    ? {
        assignmentId: scheduledOperator.nextChange.assignmentId,
        templateName: scheduledOperator.nextChange.templateName,
        templateVersion: scheduledOperator.nextChange.templateVersion,
        effectiveFrom: scheduledOperator.nextChange.effectiveFrom,
      }
    : null;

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
          ) : (
            <OperatorPaymentsAttentionChips
              value={resolvedChip}
              onChange={handleChipChange}
              summary={summary}
              className="mb-1"
            />
          )
        }
        items={filteredOperators}
        isLoading={isBootstrapping || listQuery.isLoading || showLoadError}
        pagination={pagination}
        onPageChange={filters.setPage}
        entityLabelPlural={copy.entityLabelPlural}
        emptyState={{
          icon: <Users className="h-8 w-8 text-muted-foreground" />,
          title:
            resolvedChip === "all" && !filters.search.trim()
              ? copy.emptyAllTitle
              : copy.emptyTitle,
          description:
            resolvedChip === "all" && !filters.search.trim()
              ? copy.emptyAllDescription
              : copy.emptyDescription,
        }}
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
          },
          onRefresh: handleRefresh,
          isRefreshing: listQuery.isFetching,
        }}
        renderTable={() =>
          showLoadError ? null : (
            <div
              className="grid items-stretch gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]"
              data-testid="operators-work-grid"
            >
              <div className="min-w-0 lg:border-r" data-testid="operators-list-pane">
                {/* ≥1024 + corrida: columna «Próximo pago»; tablet 1024 oculta (Asig-Operadores-Tablet). */}
                <OperatorPaymentsTable
                  operators={filteredOperators}
                  isLoading={listQuery.isLoading || isBootstrapping}
                  selectedEmployeeId={selectedId}
                  onSelect={(row) => setSelectedId(row.employeeId)}
                  paySchedule={showPayColumns ? paySchedule.schedule : null}
                  hideNextPay={!showPayColumns}
                  canAssign={canAssign}
                  onRowAction={canAssign ? handleRowAction : undefined}
                />
              </div>
              <OperatorPaymentReadinessPanel
                operator={selectedOperator}
                canAssign={canAssign}
                onAssignTariff={(employeeId) => openChangeTariff([employeeId])}
                onManageScheduled={canAssign ? openScheduled : undefined}
              />
            </div>
          )
        }
      />

      {canAssign ? (
        <>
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
          <ScheduledChangeSheet
            open={scheduledOpen}
            onOpenChange={(open) => {
              setScheduledOpen(open);
              if (!open) setScheduledEmployeeId(null);
            }}
            employeeName={scheduledOperator?.fullName ?? ""}
            scheduled={scheduledPayload}
            current={
              scheduledOperator?.template &&
              scheduledOperator.status !== "template_scheduled"
                ? {
                    templateName: scheduledOperator.template.name,
                    templateVersion: scheduledOperator.template.version,
                    effectiveFrom: scheduledOperator.template.effectiveFrom,
                  }
                : null
            }
            payRhythm={asPayRhythm(scheduledOperator?.salary.period)}
            onDone={() => void listQuery.refetch()}
          />
        </>
      ) : null}
    </>
  );
}
