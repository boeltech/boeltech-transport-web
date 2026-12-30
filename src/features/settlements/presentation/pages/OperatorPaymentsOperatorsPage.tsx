import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, Users } from "lucide-react";
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { EmptyState, type EmptyStateProps } from "@shared/ui/feedback-states";
import { ListingResultsFrame, ListingSelectionBar } from "@shared/ui/listing";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useMediaQuery, useToast } from "@shared/hooks";
import { getTodayString } from "@shared/utils/dateUtils";
import { useListQueueFromState } from "@shared/utils/listQueueFrom";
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
import type {
  OperatorPaymentReadiness,
  OperatorPaymentReadinessSummary,
} from "../../domain/entities";
import { OperatorPaymentsTable } from "../components/OperatorPaymentsTable";
import { OperatorPaymentReadinessPanel } from "../components/OperatorPaymentReadinessPanel";
import { settlementsCopy } from "../copy/settlementsCopy";
import { sortOperatorsByAttentionPriority } from "../utils/operatorPaymentSort";
import { chipToOperatorsQuery } from "../utils/operatorListFilter";
import {
  mapOperatorPaymentBuckets,
  parseOperatorPaymentBucket,
} from "../utils/mapOperatorPaymentBuckets";
import { formatOperatorNextPay } from "../utils/operatorPaySchedule";
import { useOperatorPaySchedule } from "../hooks/useOperatorPaySchedule";
import {
  canEditOperatorBankData,
  type OperatorRowActionKind,
} from "../utils/operatorRowAction";

const copy = settlementsCopy.operatorsList;
const PAGE_SIZE = 25;

/**
 * `bucket` no va aquí: `setFilter` borra el valor `all`, que en esta pantalla sí
 * significa algo. Se escribe directo con `setSearchParams`.
 */
const LISTING_FILTERS = { tariff: {}, role: {} };
const PRESERVE_ON_CLEAR = ["bucket"];

const ROLE_OPTIONS = [
  { value: "operator", label: "Operador" },
  { value: "helper", label: "Ayudante" },
  { value: "contractor", label: "Contratista" },
] as const;

/** Un `?role=` desconocido equivale a «todos». */
function parseRoleFilter(raw: string): string {
  return ROLE_OPTIONS.some((option) => option.value === raw) ? raw : "";
}

function asPayRhythm(raw: string | null | undefined): AssignmentPayRhythm | null {
  if (raw === "weekly" || raw === "biweekly" || raw === "monthly") return raw;
  return null;
}

/** Vacíos en orden: sin operadores → el filtro quitó las filas → bucket sin casos. */
function resolveEmptyState({
  bucket,
  hasOperators,
  isFilteredOut,
  hasMorePages,
  onViewAll,
  onClearFilters,
}: {
  bucket: OperatorPaymentListChip;
  hasOperators: boolean;
  isFilteredOut: boolean;
  hasMorePages: boolean;
  onViewAll: () => void;
  onClearFilters: () => void;
}): EmptyStateProps {
  const icon = <Users />;
  if (isFilteredOut) {
    return {
      icon,
      ...(hasMorePages ? copy.emptyFilteredPage : copy.emptyFiltered),
      cta: { label: copy.clearFilters, onClick: onClearFilters, variant: "outline" },
    };
  }
  if (!hasOperators || bucket === "all") {
    return { icon, title: copy.emptyAllTitle, description: copy.emptyAllDescription };
  }
  return {
    icon,
    ...copy.emptyBuckets[bucket],
    cta: { label: copy.viewAll, onClick: onViewAll, variant: "outline" },
  };
}

/**
 * Operadores — workbench de asignación (D18 / CA-U / TEC-A F3).
 * Bucket, filtros, búsqueda y página viven en la URL; cada acción la escribe una sola
 * vez, porque dos `setSearchParams` en el mismo ciclo se pisan.
 * Mutación: ChangeTariffSheet + ScheduledChangeSheet (C2/C3). Conteos vía C4 `summary`.
 * Ficha = Sheet overlay (ref Operate-Asig-Ficha-*); tabla full-bleed.
 */
export function OperatorPaymentsOperatorsPage() {
  const { toast } = useToast();
  const today = getTodayString();
  const { hasPermission, role } = usePermissions();
  const canAssign = hasPermission("settlements", "update");
  const canEditBankData = canEditOperatorBankData(role);
  const navigate = useNavigate();
  const queueFrom = useListQueueFromState();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useListingFilters({
    filters: LISTING_FILTERS,
    preserveParamsOnClear: PRESERVE_ON_CLEAR,
    // Tarifa y Puesto filtran la página cargada: volver a la 1 cambiaría lo que se ve.
    resetPageOnFilterChange: false,
  });
  const { setSearchInput } = filters;
  const page = filters.page > 0 ? filters.page : 1;
  const tariffFilter = filters.filters.tariff;
  const roleFilter = parseRoleFilter(filters.filters.role);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeEmployeeIds, setChangeEmployeeIds] = useState<string[]>([]);
  const [changeMode, setChangeMode] = useState<"assign" | "change">("assign");
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const [scheduledEmployeeId, setScheduledEmployeeId] = useState<string | null>(null);
  const [bulkIds, setBulkIds] = useState<Set<string>>(() => new Set());
  /** TB2-P2-1 / TB3-P3-4: ficha pendiente de resolver aunque no esté en la página actual. */
  const [pendingFichaId, setPendingFichaId] = useState<string | null>(null);
  /** Operador resuelto por lookup (sobrevive al limpiar pending; no está en la página). */
  const [resolvedFichaOperator, setResolvedFichaOperator] =
    useState<OperatorPaymentReadiness | null>(null);
  const paySchedule = useOperatorPaySchedule();

  /**
   * Deep-link D20/D21: ?employee= / ?assign= abre ficha + Sheet Cambiar tarifa (requiere canAssign).
   * F4-P2-1: ?ficha= solo abre la ficha (sin Sheet de edición; sin canAssign).
   */
  const assignDeepLinkRaw = canAssign
    ? searchParams.get("employee")?.trim() || searchParams.get("assign")?.trim() || ""
    : "";
  const fichaDeepLinkRaw = assignDeepLinkRaw
    ? ""
    : searchParams.get("ficha")?.trim() || "";
  const deepLinkKey = assignDeepLinkRaw
    ? `assign:${assignDeepLinkRaw}`
    : fichaDeepLinkRaw
      ? `ficha:${fichaDeepLinkRaw}`
      : "";

  const bucketParam = parseOperatorPaymentBucket(searchParams.get("bucket"));
  // TB2-P2-1: «Requieren atención» no trae Listos; la ficha enlazada abre en «Todos».
  const bucket: OperatorPaymentListChip = fichaDeepLinkRaw
    ? "all"
    : (bucketParam ?? "needs_attention");
  const queryFilter = chipToOperatorsQuery(bucket);

  const listQuery = useOperatorPaymentReadiness({
    attention: queryFilter.attention,
    status: queryFilter.status,
    page,
    pageSize: PAGE_SIZE,
  });

  /** TB3-P3-4: lookup paginado sin tope de 100 (todas las páginas). */
  const fichaLookupQuery = useOperatorFichaLookup(pendingFichaId);

  // Al cambiar de bucket la consulta queda sin datos un momento: el riel conserva el último conteo.
  const loadedSummary = listQuery.data?.summary ?? null;
  const [lastSummary, setLastSummary] =
    useState<OperatorPaymentReadinessSummary | null>(null);
  if (loadedSummary && loadedSummary !== lastSummary) setLastSummary(loadedSummary);
  const summary = loadedSummary ?? lastSummary;

  /** Sin `bucket` en la URL se fija el inicial con el primer `summary`; explícito, nunca cambia solo. */
  const initialBucket: OperatorPaymentListChip | null =
    !bucketParam && loadedSummary
      ? loadedSummary.needsAttention > 0
        ? "needs_attention"
        : "all"
      : null;
  const totalPages = listQuery.data?.pagination.totalPages ?? 0;
  const lastValidPage =
    (listQuery.data?.pagination.total ?? 0) > 0 && page > totalPages
      ? Math.max(1, totalPages)
      : null;
  /** La URL está por corregirse: lo cargado no es lo que se va a mostrar. */
  const isRedirecting =
    lastValidPage !== null || (initialBucket !== null && initialBucket !== bucket);

  useEffect(() => {
    if (!deepLinkKey && !initialBucket && lastValidPage === null) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (deepLinkKey) {
          next.delete("employee");
          next.delete("assign");
          next.delete("ficha");
          if (fichaDeepLinkRaw) {
            next.set("bucket", "all");
            next.delete("page");
          }
          return next;
        }
        if (initialBucket) next.set("bucket", initialBucket);
        if (initialBucket && initialBucket !== bucket) next.delete("page");
        else if (lastValidPage !== null) next.set("page", String(lastValidPage));
        return next;
      },
      { replace: true },
    );
  }, [
    bucket,
    deepLinkKey,
    fichaDeepLinkRaw,
    initialBucket,
    lastValidPage,
    setSearchParams,
  ]);

  // El lote es la página visible: cambiar lo que se ve lo vacía.
  const selectionScope = `${bucket}|${filters.search}|${tariffFilter}|${roleFilter}|${page}`;
  const [handledSelectionScope, setHandledSelectionScope] = useState(selectionScope);
  if (selectionScope !== handledSelectionScope) {
    setHandledSelectionScope(selectionScope);
    setBulkIds(new Set());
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
    // La opción activa se queda aunque la página cargada no la tenga.
    const names = new Set<string>(tariffFilter ? [tariffFilter] : []);
    for (const row of operators) {
      if (row.template?.name) names.add(row.template.name);
      if (row.lastAssignment?.templateName) names.add(row.lastAssignment.templateName);
    }
    return [...names].sort((a, b) => a.localeCompare(b, "es"));
  }, [operators, tariffFilter]);

  const filteredOperators = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    let rows = operators;
    if (q) {
      rows = rows.filter((row) => row.fullName.toLowerCase().includes(q));
    }
    if (tariffFilter) {
      rows = rows.filter(
        (row) =>
          row.template?.name === tariffFilter ||
          row.lastAssignment?.templateName === tariffFilter,
      );
    }
    if (roleFilter) {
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
        setPendingFichaId(first);
        setSelectedId(first);
        setChangeOpen(false);
        setSheetOpen(true);
      }
    }
  }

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

  const showLoadError = listQuery.isError;
  const isTableLoading = listQuery.isLoading || isRedirecting;

  /** Solo lo marcado que sigue a la vista: el conteo, las filas y el lote coinciden. */
  const selectedVisibleIds = filteredOperators
    .filter((row) => bulkIds.has(row.employeeId))
    .map((row) => row.employeeId);

  const handleBucketChange = useCallback(
    (next: OperatorPaymentListChip) => {
      if (next === bucketParam) return;
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        params.set("bucket", next);
        params.delete("page");
        return params;
      });
    },
    [bucketParam, setSearchParams],
  );

  const handleViewAll = useCallback(() => {
    setSearchInput("");
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.set("bucket", "all");
      for (const key of ["search", "tariff", "role", "page"]) params.delete(key);
      return params;
    });
  }, [setSearchInput, setSearchParams]);

  const refreshPaySchedule = paySchedule.refresh;
  const handleRefresh = useCallback(async () => {
    await Promise.all([listQuery.refetch(), refreshPaySchedule()]);
    toast({ title: settlementsCopy.toasts.dataRefreshed, variant: "success" });
  }, [listQuery, refreshPaySchedule, toast]);

  const openChangeTariff = useCallback(
    (ids: string[]) => {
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
    [filteredOperators],
  );

  const openScheduled = useCallback((employeeId: string) => {
    setScheduledEmployeeId(employeeId);
    setSelectedId(employeeId);
    setSheetOpen(true);
    setScheduledOpen(true);
  }, []);

  const handleRowAction = useCallback(
    (row: OperatorPaymentReadiness, kind: OperatorRowActionKind) => {
      if (kind === "complete_clabe") {
        navigate(`/employees/${row.employeeId}/edit`, {
          state: { ...queueFrom, fromLabel: copy.title },
        });
        return;
      }
      setSelectedId(row.employeeId);
      setSheetOpen(true);
      if (kind === "view_ficha") return;
      if (kind === "view_scheduled") {
        openScheduled(row.employeeId);
        return;
      }
      openChangeTariff([row.employeeId]);
    },
    [navigate, openChangeTariff, openScheduled, queueFrom],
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

  const isNarrowViewport = useMediaQuery("(max-width: 1279px)");
  const isPayScheduleKnown = paySchedule.enabled && !paySchedule.failed;
  const showPayColumn =
    !isNarrowViewport &&
    (isPayScheduleKnown || (paySchedule.isLoading && !paySchedule.failed));

  const pagination =
    !isTableLoading && listQuery.data
      ? {
          page,
          totalPages,
          total: listQuery.data.pagination.total,
          limit: listQuery.data.pagination.limit,
        }
      : undefined;

  const emptyState = resolveEmptyState({
    bucket,
    hasOperators: (summary?.all ?? 0) > 0,
    isFilteredOut: operators.length > 0 && filteredOperators.length === 0,
    hasMorePages: totalPages > 1,
    onViewAll: handleViewAll,
    onClearFilters: filters.clearAll,
  });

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
      <WorkbenchPageShell
        title={copy.title}
        description={copy.description}
        bucketsAriaLabel={copy.bucketsAriaLabel}
        // Si nunca hubo conteo y falló, sin riel: un 0 diría que no hay pendientes.
        buckets={
          showLoadError && !summary
            ? []
            : mapOperatorPaymentBuckets({
                summary,
                activeBucket: initialBucket ?? bucket,
                onBucketChange: handleBucketChange,
              })
        }
        bucketsLoading={!summary}
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
          },
          onRefresh: handleRefresh,
          isRefreshing: listQuery.isFetching,
          filters: (
            <>
              <Select
                value={tariffFilter || "all"}
                onValueChange={(value) => filters.setFilter("tariff", value)}
              >
                <SelectTrigger
                  className="w-44"
                  aria-label={copy.filterTariffLabel}
                  data-testid="operators-filter-tariff"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{copy.filterTariffAll}</SelectItem>
                  {tariffOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={roleFilter || "all"}
                onValueChange={(value) => filters.setFilter("role", value)}
              >
                <SelectTrigger
                  className="w-44"
                  aria-label={copy.filterRoleLabel}
                  data-testid="operators-filter-role"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{copy.filterRoleAll}</SelectItem>
                  {ROLE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ),
        }}
        renderContent={() =>
          showLoadError ? (
            <DetailAlertCard
              severity="critical"
              title={copy.loadErrorTitle}
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void listQuery.refetch()}
                >
                  {copy.retry}
                </Button>
              }
            >
              <p>{copy.loadError}</p>
            </DetailAlertCard>
          ) : (
            <div className="space-y-4">
              {!isTableLoading && filters.search.trim() && totalPages > 1 ? (
                <p className="text-sm text-muted-foreground" data-testid="operators-search-scope">
                  {copy.searchOnlyThisPage(operators.length)}
                </p>
              ) : null}
              <ListingResultsFrame
                entityLabelPlural={copy.entityLabelPlural}
                pagination={pagination}
                onPageChange={filters.setPage}
              >
                {!isTableLoading && filteredOperators.length === 0 ? (
                  <EmptyState {...emptyState} />
                ) : (
                  <OperatorPaymentsTable
                    operators={isTableLoading ? [] : filteredOperators}
                    isLoading={isTableLoading}
                    selectedEmployeeId={sheetOpen ? selectedId : null}
                    onSelect={(row) => {
                      setSelectedId(row.employeeId);
                      setSheetOpen(true);
                    }}
                    paySchedule={isPayScheduleKnown ? paySchedule.schedule : null}
                    nextPayLoading={paySchedule.isLoading}
                    hideNextPay={!showPayColumn}
                    canAssign={canAssign}
                    canEditBankData={canEditBankData}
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
                )}
              </ListingResultsFrame>
              {/* Fuera del marco: su `overflow-hidden` anula lo fijo. */}
              {canAssign && selectedVisibleIds.length > 0 ? (
                <ListingSelectionBar>
                  <div
                    className="flex flex-wrap items-center gap-3"
                    data-testid="operators-selection-bar"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground"
                        aria-hidden
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                      <span className="text-sm font-medium">
                        {copy.selectedCount(selectedVisibleIds.length)}
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setBulkIds(new Set())}
                      >
                        {copy.clearSelection}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        data-testid="operators-bulk-change"
                        onClick={() => openChangeTariff(selectedVisibleIds)}
                      >
                        {copy.changeTariff}
                      </Button>
                    </div>
                  </div>
                </ListingSelectionBar>
              ) : null}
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
            nextPay={
              selectedOperator && isPayScheduleKnown
                ? formatOperatorNextPay(
                    paySchedule.schedule.get(selectedOperator.employeeId),
                  )
                : null
            }
            nextPayLoading={paySchedule.isLoading}
            canEditBankData={canEditBankData}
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
