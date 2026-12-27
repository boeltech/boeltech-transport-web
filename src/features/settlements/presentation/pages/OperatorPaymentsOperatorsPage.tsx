import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Users } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useToast } from "@shared/hooks";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  ChangeTariffSheet,
  ScheduledChangeSheet,
} from "@features/compensation/presentation";
import { useCompensationTemplates } from "@features/compensation/application/hooks";
import type { AssignmentPayRhythm } from "@features/compensation/domain/entities";
import {
  useOperatorFichaLookup,
  useOperatorPaymentReadiness,
} from "../../application/hooks";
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
import { formatDayShort } from "../utils/payRunFormat";

const copy = settlementsCopy.operatorsList;
const PAGE_SIZE = 25;

function asPayRhythm(raw: string | null | undefined): AssignmentPayRhythm | null {
  if (raw === "weekly" || raw === "biweekly" || raw === "monthly") return raw;
  return null;
}

/**
 * Operadores — superficie canónica de asignación (D18 / CA-U / TEC-A F3).
 * Mutación: ChangeTariffSheet + ScheduledChangeSheet (C2/C3). Conteos vía C4 `summary`.
 * Ficha = Sheet overlay (ref Operate-Asig-Ficha-*); tabla full-bleed.
 */
export function OperatorPaymentsOperatorsPage() {
  const { toast } = useToast();
  const today = getTodayString();
  const { hasPermission } = usePermissions();
  const canAssign = hasPermission("settlements", "update");
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useListingFilters({
    filters: {},
  });

  const [chip, setChip] = useState<OperatorPaymentListChip>("needs_attention");
  const [chipBootstrapped, setChipBootstrapped] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeEmployeeIds, setChangeEmployeeIds] = useState<string[]>([]);
  const [changeMode, setChangeMode] = useState<"assign" | "change">("assign");
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const [scheduledEmployeeId, setScheduledEmployeeId] = useState<string | null>(null);
  const [bulkIds, setBulkIds] = useState<Set<string>>(() => new Set());
  const [tariffFilter, setTariffFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  /** TB2-P2-1 / TB3-P3-4: ficha pendiente de resolver aunque no esté en la página actual. */
  const [pendingFichaId, setPendingFichaId] = useState<string | null>(null);
  /** Operador resuelto por lookup (sobrevive al limpiar pending; no está en la página). */
  const [resolvedFichaOperator, setResolvedFichaOperator] =
    useState<OperatorPaymentReadiness | null>(null);
  const paySchedule = useOperatorPaySchedule();

  const queryFilter = chipToOperatorsQuery(chip);

  const listQuery = useOperatorPaymentReadiness({
    attention: queryFilter.attention,
    status: queryFilter.status,
    page: filters.page,
    pageSize: PAGE_SIZE,
  });

  /** TB3-P3-4: lookup paginado sin tope de 100 (todas las páginas). */
  const fichaLookupQuery = useOperatorFichaLookup(pendingFichaId);

  const summary = listQuery.data?.summary ?? null;

  // P3-6: chip default desde el summary de la lista (sin query extra page_size=1).
  if (!chipBootstrapped && listQuery.isSuccess && summary) {
    setChipBootstrapped(true);
    if (summary.needsAttention === 0 && chip === "needs_attention") {
      setChip("all");
    }
  }

  // R2F3-8: catálogo también sin canAssign — la etiqueta «Pasar a vN» no debe caer a v+1.
  const templatesQuery = useCompensationTemplates(
    { pageSize: 100, status: "active" },
  );
  const inactiveCatalog = useCompensationTemplates(
    { pageSize: 100, status: "inactive", inactiveReason: "superseded" },
  );

  const successorVersions = useMemo(() => {
    const map = new Map<string, number>();
    const all = [
      ...(templatesQuery.data?.data ?? []),
      ...(inactiveCatalog.data?.data ?? []),
    ];
    for (const tpl of all) {
      if (tpl.supersedesTemplateId && typeof tpl.version === "number") {
        map.set(tpl.supersedesTemplateId, tpl.version);
      }
    }
    for (const tpl of all) {
      if (tpl.supersededByTemplateId) {
        const successor = all.find((t) => t.id === tpl.supersededByTemplateId);
        if (successor) map.set(tpl.id, successor.version);
      }
    }
    return map;
  }, [templatesQuery.data?.data, inactiveCatalog.data?.data]);

  const operators = useMemo(
    () => listQuery.data?.data ?? [],
    [listQuery.data?.data],
  );

  const tariffOptions = useMemo(() => {
    const names = new Set<string>();
    for (const row of operators) {
      if (row.template?.name) names.add(row.template.name);
      if (row.lastAssignment?.templateName) names.add(row.lastAssignment.templateName);
    }
    return [...names].sort((a, b) => a.localeCompare(b, "es"));
  }, [operators]);

  const filteredOperators = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    let rows = operators;
    if (q) {
      rows = rows.filter((row) => row.fullName.toLowerCase().includes(q));
    }
    if (tariffFilter !== "all") {
      rows = rows.filter(
        (row) =>
          row.template?.name === tariffFilter ||
          row.lastAssignment?.templateName === tariffFilter,
      );
    }
    if (roleFilter !== "all") {
      rows = rows.filter((row) => {
        if (roleFilter === "helper") {
          return row.employmentType === "helper" || row.employmentType === "assistant";
        }
        if (roleFilter === "contractor") return row.employmentType === "contractor";
        return (
          row.employmentType !== "helper" &&
          row.employmentType !== "assistant" &&
          row.employmentType !== "contractor"
        );
      });
    }
    // R2F3-2: sin «Mostrar inactivos» hasta que C4 liste inactivos (control muerto oculto).
    return sortOperatorsByAttentionPriority(rows);
  }, [operators, filters.search, tariffFilter, roleFilter]);

  const priorAssignmentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of filteredOperators) {
      if (row.lastAssignment?.templateName) ids.add(row.employeeId);
    }
    return ids;
  }, [filteredOperators]);

  const fichaLookupOperator = useMemo(() => {
    if (!pendingFichaId) return null;
    return fichaLookupQuery.data?.employeeId === pendingFichaId
      ? fichaLookupQuery.data
      : null;
  }, [fichaLookupQuery.data, pendingFichaId]);

  const selectedOperator: OperatorPaymentReadiness | null = useMemo(() => {
    if (!selectedId) return null;
    return (
      filteredOperators.find((row) => row.employeeId === selectedId) ??
      operators.find((row) => row.employeeId === selectedId) ??
      (resolvedFichaOperator?.employeeId === selectedId ? resolvedFichaOperator : null) ??
      (fichaLookupOperator?.employeeId === selectedId ? fichaLookupOperator : null) ??
      null
    );
  }, [
    fichaLookupOperator,
    filteredOperators,
    operators,
    resolvedFichaOperator,
    selectedId,
  ]);

  const scheduledOperator = useMemo(() => {
    if (!scheduledEmployeeId) return null;
    return (
      filteredOperators.find((row) => row.employeeId === scheduledEmployeeId) ??
      selectedOperator
    );
  }, [filteredOperators, scheduledEmployeeId, selectedOperator]);

  const earliestScheduled = useMemo(() => {
    let min: string | null = null;
    for (const row of operators) {
      const from = row.nextChange?.effectiveFrom;
      if (!from) continue;
      if (!min || from < min) min = from;
    }
    return min;
  }, [operators]);

  /**
   * Deep-link D20/D21: ?employee= / ?assign= abre ficha + Sheet Cambiar tarifa (requiere canAssign).
   * F4-P2-1: ?ficha= solo abre la ficha (sin Sheet de edición; sin canAssign).
   */
  const assignDeepLinkRaw = canAssign
    ? searchParams.get("employee")?.trim() || searchParams.get("assign")?.trim() || ""
    : "";
  const fichaDeepLinkRaw = searchParams.get("ficha")?.trim() || "";
  const deepLinkKey = assignDeepLinkRaw
    ? `assign:${assignDeepLinkRaw}`
    : fichaDeepLinkRaw
      ? `ficha:${fichaDeepLinkRaw}`
      : "";
  const [handledDeepLink, setHandledDeepLink] = useState("");
  if (deepLinkKey !== handledDeepLink) {
    setHandledDeepLink(deepLinkKey);
    if (assignDeepLinkRaw) {
      const ids = assignDeepLinkRaw.split(",").map((id) => id.trim()).filter(Boolean);
      if (ids.length > 0) {
        const first = ids[0]!;
        setSelectedId(first);
        setSheetOpen(true);
        setChangeEmployeeIds(ids);
        const target = filteredOperators.find((row) => row.employeeId === first);
        setChangeMode(
          !target || target.status === "no_template" || !target.template ? "assign" : "change",
        );
        setChangeOpen(true);
      }
    } else if (fichaDeepLinkRaw) {
      const first = fichaDeepLinkRaw.split(",").map((id) => id.trim()).filter(Boolean)[0];
      if (first) {
        // TB2-P2-1: chip default «atención» no trae Listos — forzar Todos + p.1.
        setPendingFichaId(first);
        setChip("all");
        setChipBootstrapped(true);
        if (filters.page !== 1) filters.setPage(1);
        setSelectedId(first);
        setChangeOpen(false);
        setSheetOpen(true);
      }
    }
  }

  useEffect(() => {
    if (!deepLinkKey) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("employee");
        next.delete("assign");
        next.delete("ficha");
        return next;
      },
      { replace: true },
    );
  }, [deepLinkKey, setSearchParams]);

  // TB2-P2-1 / TB3-P3-4: al resolver ficha, abrir Sheet y limpiar pending.
  useEffect(() => {
    if (!pendingFichaId) return;
    if (fichaLookupOperator) {
      setResolvedFichaOperator(fichaLookupOperator);
      setSelectedId(fichaLookupOperator.employeeId);
      setSheetOpen(true);
      setPendingFichaId(null);
      return;
    }
    if (fichaLookupQuery.isSuccess || fichaLookupQuery.isError) {
      setPendingFichaId(null);
    }
  }, [
    fichaLookupOperator,
    fichaLookupQuery.isError,
    fichaLookupQuery.isSuccess,
    pendingFichaId,
  ]);

  const showLoadError = listQuery.isError && !listQuery.isLoading;

  const handleChipChange = useCallback(
    (next: OperatorPaymentListChip) => {
      setChip(next);
      filters.setPage(1);
      setBulkIds(new Set());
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
          : bulkIds.size > 0
            ? [...bulkIds]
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
    [bulkIds, filteredOperators, selectedId],
  );

  const openScheduled = useCallback((employeeId: string) => {
    setScheduledEmployeeId(employeeId);
    setSelectedId(employeeId);
    setSheetOpen(true);
    setScheduledOpen(true);
  }, []);

  const handleRowAction = useCallback(
    (row: OperatorPaymentReadiness, kind: OperatorRowActionKind) => {
      setSelectedId(row.employeeId);
      setSheetOpen(true);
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
    setBulkIds(new Set());
    void listQuery.refetch();
  }, [listQuery]);

  const changeOperators = useMemo(() => {
    return changeEmployeeIds.map((id) => {
      const row =
        filteredOperators.find((o) => o.employeeId === id) ??
        operators.find((o) => o.employeeId === id);
      return {
        employeeId: id,
        fullName: row?.fullName ?? null,
        hasSalary:
          row?.salary.amount != null && Number(row.salary.amount) > 0,
        // Con cambio programado y sin vigente, el API manda la tarifa futura: aún no la tiene.
        currentTemplate:
          row?.template && row.template.effectiveFrom <= today ? row.template : null,
      };
    });
  }, [changeEmployeeIds, filteredOperators, operators, today]);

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
                onClick: () =>
                  openChangeTariff(
                    bulkIds.size > 0
                      ? [...bulkIds]
                      : selectedId
                        ? [selectedId]
                        : [],
                  ),
                icon: <Users className="mr-2 h-4 w-4" />,
                variant: "outline",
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
              value={chip}
              onChange={handleChipChange}
              summary={summary}
              nextScheduledDate={
                earliestScheduled ? formatDayShort(earliestScheduled) : null
              }
              className="mb-1"
            />
          )
        }
        items={filteredOperators}
        isLoading={listQuery.isLoading || showLoadError}
        pagination={pagination}
        onPageChange={filters.setPage}
        entityLabelPlural={copy.entityLabelPlural}
        emptyState={{
          icon: <Users className="h-8 w-8 text-muted-foreground" />,
          title:
            chip === "all" && !filters.search.trim()
              ? copy.emptyAllTitle
              : copy.emptyTitle,
          description:
            chip === "all" && !filters.search.trim()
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
          filters: (
            <div className="flex flex-wrap items-center gap-2" data-testid="operators-list-filters">
              <select
                className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={tariffFilter}
                aria-label={copy.filterTariffAll}
                data-testid="operators-filter-tariff"
                onChange={(event) => setTariffFilter(event.target.value)}
              >
                <option value="all">{copy.filterTariffAll}</option>
                {tariffOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={roleFilter}
                aria-label={copy.filterRoleAll}
                data-testid="operators-filter-role"
                onChange={(event) => setRoleFilter(event.target.value)}
              >
                <option value="all">{copy.filterRoleAll}</option>
                <option value="operator">Operador</option>
                <option value="helper">Ayudante</option>
                <option value="contractor">Contratista</option>
              </select>
            </div>
          ),
        }}
        renderTable={() =>
          showLoadError ? null : (
            <div data-testid="operators-work-grid">
              <div className="min-w-0" data-testid="operators-list-pane">
                <OperatorPaymentsTable
                  operators={filteredOperators}
                  isLoading={listQuery.isLoading}
                  selectedEmployeeId={sheetOpen ? selectedId : null}
                  onSelect={(row) => {
                    setSelectedId(row.employeeId);
                    setSheetOpen(true);
                  }}
                  paySchedule={showPayColumns ? paySchedule.schedule : null}
                  hideNextPay={!showPayColumns}
                  canAssign={canAssign}
                  onRowAction={canAssign ? handleRowAction : undefined}
                  priorAssignmentIds={priorAssignmentIds}
                  successorVersions={successorVersions}
                  selectedIds={canAssign ? bulkIds : undefined}
                  onToggleSelect={
                    canAssign
                      ? (id, selected) => {
                          setBulkIds((prev) => {
                            const next = new Set(prev);
                            if (selected) next.add(id);
                            else next.delete(id);
                            return next;
                          });
                        }
                      : undefined
                  }
                  onToggleSelectAll={
                    canAssign
                      ? (selected) => {
                          setBulkIds(
                            selected
                              ? new Set(filteredOperators.map((row) => row.employeeId))
                              : new Set(),
                          );
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          )
        }
      />

      <Sheet
        open={sheetOpen && selectedOperator != null}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) {
            setSelectedId(null);
            setResolvedFichaOperator(null);
          }
        }}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-[760px]"
          data-testid="operators-ficha-sheet"
          // Stack ficha+tarifa: el Sheet de mutación mueve el foco y Radix dispara
          // onFocusOutside sobre esta ficha. Ver .cursor/rules/sheet-from-menu-focus.mdc
          onFocusOutside={(e) => e.preventDefault()}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>
              {selectedOperator
                ? copy.panel.sheetAriaLabel(selectedOperator.fullName)
                : copy.title}
            </SheetTitle>
            <SheetDescription>{copy.description}</SheetDescription>
          </SheetHeader>
          <OperatorPaymentReadinessPanel
            operator={selectedOperator}
            canAssign={canAssign}
            onAssignTariff={(employeeId) => openChangeTariff([employeeId])}
            onManageScheduled={canAssign ? openScheduled : undefined}
            variant="sheet"
          />
        </SheetContent>
      </Sheet>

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
