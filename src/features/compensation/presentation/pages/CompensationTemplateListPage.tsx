import { useCallback, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, ListFilter, Plus } from "lucide-react";
import { ListPageShell } from "@shared/ui/page-shells/ListPageShell";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { useEmployee } from "@features/employees";
import { BranchStatus, useBranches } from "@features/branches";
import { usePermissions } from "@shared/permissions";
import { useListingFilters, useMediaQuery, useToast } from "@shared/hooks";
import { formatDate } from "@shared/utils/dateUtils";
import { SETTLEMENTS_OPERATORS_PATH } from "@features/settlements/application/settlementsRoutes";
import {
  useCompensationTemplate,
  useCompensationTemplates,
  useCorridorBranchNameMap,
  useTariffListSegmentCounts,
  useTariffListTabCounts,
  segmentCountLabel,
} from "../../application/hooks";
import {
  compensationTemplateBuildPath,
  parseAssignEmployeeIds,
  TEMPLATE_OPERATORS_PARAMS,
  withBatchCompleted,
  withFocusDismissed,
  withOperatorsClosed,
  withReturnToBatch,
} from "../../application/compensationRoutes";
import { compensationCopy } from "../copy/compensationCopy";
import {
  CompensationTemplatesTable,
  TemplateOperatorsSheet,
} from "../components";
import { findTemplateFocusTarget } from "../utils/templateListRow";
import {
  parseTemplateListStatusFilter,
  TEMPLATE_LIST_STATUS_SEGMENTS,
  templateListStatusFilterLabel,
  templateListStatusFilterToQuery,
  templateListStatusFilterToUrl,
  type TemplateListStatusFilter,
} from "../utils/templateListStatusFilter";
import { cn } from "@shared/lib/utils/cn";
import { TariffPresetSelector } from "../components/TariffPresetSelector";
import { TariffListTabs } from "../components/TariffListTabs";
import { COMPENSATION_CORRIDORS_HREF } from "../../application/compensationRoutes";

const copy = compensationCopy.templates;
const hubCopy = compensationCopy.hub;

const LIST_PAGE_SIZE = 20;

const NO_EXPANDED_FAMILIES: ReadonlySet<string> = new Set();

interface FamilyExpansion {
  /** Búsqueda + filtro + página: al cambiar, las familias desplegadas se cierran. */
  contextKey: string;
  familyIds: ReadonlySet<string>;
}

export function CompensationTemplateListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const pendingEmployeeId = searchParams.get("employeeId")?.trim() ?? "";
  const operatorsTemplateId = searchParams.get("operators")?.trim() || null;
  const assignRaw = searchParams.get(TEMPLATE_OPERATORS_PARAMS.assign) ?? "";
  const assignFrom =
    searchParams.get(TEMPLATE_OPERATORS_PARAMS.assignFrom)?.trim() || undefined;
  const listTab = searchParams.get("tab")?.trim() || "tariffs";
  const paymentPeriodStart = searchParams.get("periodStart")?.trim() || undefined;
  const paymentPeriodEnd = searchParams.get("periodEnd")?.trim() || undefined;
  const redirectToRoutes = listTab === "routes";
  /** D21: `?assign=` deja de ser hogar — redirige a Operadores (Sheet canónico). */
  const assignDeepLinkIds = parseAssignEmployeeIds(assignRaw);
  const redirectAssignToOperators = assignDeepLinkIds.length > 0;
  const focusAssignmentId =
    searchParams.get(TEMPLATE_OPERATORS_PARAMS.focus)?.trim() || undefined;
  const returnTemplateId =
    searchParams.get(TEMPLATE_OPERATORS_PARAMS.returnTo)?.trim() || undefined;
  const returnEffectiveFrom =
    searchParams.get(TEMPLATE_OPERATORS_PARAMS.returnFrom)?.trim() || undefined;
  const isDesktop = !useMediaQuery("(max-width: 1023px)");

  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "update");
  const canUpdate = canCreate;

  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: employeeData } = useEmployee(
    pendingEmployeeId,
    Boolean(pendingEmployeeId),
  );
  const employeeName = employeeData?.data?.fullName;

  const filters = useListingFilters<"status">({
    filters: { status: {} },
    chipLabels: {
      status: (value) =>
        copy.filters.chipLabel(
          templateListStatusFilterLabel(parseTemplateListStatusFilter(value)),
        ),
    },
  });

  const statusFilter = parseTemplateListStatusFilter(filters.filters.status);
  const searchTerm = filters.search.trim();

  /** `useListingFilters` borra `all` de la URL; aquí `?status=all` sí es un valor. */
  const setStatusFilter = useCallback(
    (value: TemplateListStatusFilter) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        const urlValue = templateListStatusFilterToUrl(value);
        if (urlValue) next.set("status", urlValue);
        else next.delete("status");
        next.set("page", "1");
        return next;
      });
    },
    [setSearchParams],
  );

  /** Un valor de `?status=` desconocido equivale a «En uso»: sin chip. */
  const activeFilterChips = useMemo(
    () =>
      statusFilter === "current"
        ? filters.activeChips.filter((chip) => chip.id !== "status")
        : filters.activeChips,
    [filters.activeChips, statusFilter],
  );
  const hasFilters = Boolean(searchTerm) || statusFilter !== "current";

  const { data, isLoading, isFetching, isError, refetch } =
    useCompensationTemplates({
      search: searchTerm || undefined,
      ...templateListStatusFilterToQuery(statusFilter),
      page: filters.page,
      pageSize: LIST_PAGE_SIZE,
    });

  const { tariffsCount, routesCount } = useTariffListTabCounts();
  const segmentCounts = useTariffListSegmentCounts(searchTerm || undefined);

  const templates = useMemo(() => data?.data ?? [], [data?.data]);
  const showLoadError = isError && !isLoading;

  /** PRD D23: «En uso» vacío, pero el tenant sí tiene tarifas (desactivadas o reemplazadas). */
  const isCurrentEmpty =
    statusFilter === "current" && !searchTerm && data !== undefined && templates.length === 0;
  const { data: anyTemplatesData, isLoading: isAnyTemplatesLoading } = useCompensationTemplates(
    { page: 1, pageSize: 1 },
    { enabled: isCurrentEmpty },
  );
  const showCurrentEmpty = isCurrentEmpty && (anyTemplatesData?.pagination.total ?? 0) > 0;

  const expansionContextKey = `${searchTerm}|${statusFilter}|${filters.page}`;
  const [expansion, setExpansion] = useState<FamilyExpansion>(() => ({
    contextKey: expansionContextKey,
    familyIds: NO_EXPANDED_FAMILIES,
  }));
  const expandedFamilyIds =
    expansion.contextKey === expansionContextKey ? expansion.familyIds : NO_EXPANDED_FAMILIES;

  const setFamilyExpanded = useCallback(
    (familyId: string, expanded: boolean) => {
      setExpansion((current) => {
        const next = new Set(
          current.contextKey === expansionContextKey ? current.familyIds : NO_EXPANDED_FAMILIES,
        );
        if (expanded) next.add(familyId);
        else next.delete(familyId);
        return { contextKey: expansionContextKey, familyIds: next };
      });
    },
    [expansionContextKey],
  );

  const { data: branchesData } = useBranches({
    page: 1,
    limit: 100,
    filters: {
      isActive: true,
      status: BranchStatus.ACTIVE,
    },
  });
  const pageCorridors = useMemo(
    () => templates.flatMap((template) => template.corridors ?? []),
    [templates],
  );
  const branchNameMap = useCorridorBranchNameMap(pageCorridors, branchesData?.data ?? []);

  const listOperatorsTemplate = useMemo(
    () =>
      templates.find((template) => template.id === operatorsTemplateId) ?? null,
    [templates, operatorsTemplateId],
  );

  const { data: fetchedOperatorsTemplate } = useCompensationTemplate(
    operatorsTemplateId && !listOperatorsTemplate
      ? operatorsTemplateId
      : undefined,
  );

  const operatorsTemplate =
    listOperatorsTemplate ?? fetchedOperatorsTemplate ?? null;

  /**
   * PRD D21: `?operators=` de una versión que no es fila despliega su familia si está en la
   * página (se empata por `familyId`); una sola vez por versión abierta.
   */
  const [autoExpandedFor, setAutoExpandedFor] = useState<string | null>(null);
  if (
    operatorsTemplateId &&
    operatorsTemplateId !== autoExpandedFor &&
    !listOperatorsTemplate &&
    data !== undefined &&
    fetchedOperatorsTemplate?.id === operatorsTemplateId
  ) {
    setAutoExpandedFor(operatorsTemplateId);
    const familyId = fetchedOperatorsTemplate.familyId;
    if (
      templates.some((template) => template.familyId === familyId) &&
      !expandedFamilyIds.has(familyId)
    ) {
      setExpansion({
        contextKey: expansionContextKey,
        familyIds: new Set([...expandedFamilyIds, familyId]),
      });
    }
  } else if (!operatorsTemplateId && autoExpandedFor) {
    setAutoExpandedFor(null);
  }

  const clearPendingEmployee = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("employeeId");
        next.delete("periodStart");
        next.delete("periodEnd");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const openOperators = useCallback(
    (templateId: string, assignId?: string) => {
      /** D21: asignar desde lista → Operadores (Sheet canónico), no BatchSheet. */
      if (assignId) {
        navigate(`${SETTLEMENTS_OPERATORS_PATH}?employee=${encodeURIComponent(assignId)}`);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("operators", templateId);
          next.delete("assign");
          return next;
        },
        { replace: true },
      );
    },
    [navigate, setSearchParams],
  );

  const closeOperators = useCallback(() => {
    setSearchParams(withOperatorsClosed, { replace: true });
  }, [setSearchParams]);

  /** Versión abierta por `focus`: tras «Listo» sigue sin abrir el lote del banner (D23). */
  const [focusedTemplateId, setFocusedTemplateId] = useState<string | null>(null);
  if (focusAssignmentId && operatorsTemplateId !== focusedTemplateId) {
    setFocusedTemplateId(operatorsTemplateId);
  } else if (!focusAssignmentId && focusedTemplateId && operatorsTemplateId !== focusedTemplateId) {
    setFocusedTemplateId(null);
  }
  const suppressPendingBatch =
    Boolean(focusAssignmentId) || (focusedTemplateId !== null && operatorsTemplateId === focusedTemplateId);

  /**
   * Un arreglo nuevo en cada render reabriría o reiniciaría el lote.
   * `?assign=` ya no llega aquí: redirige a Operadores (D21) antes de pintar.
   */
  const batchInitialEmployeeIds = useMemo(() => {
    if (suppressPendingBatch) return undefined;
    return pendingEmployeeId && operatorsTemplateId ? [pendingEmployeeId] : undefined;
  }, [suppressPendingBatch, pendingEmployeeId, operatorsTemplateId]);

  const returnToBatch = useCallback(() => {
    setSearchParams(withReturnToBatch, { replace: true });
  }, [setSearchParams]);

  const dismissFocus = useCallback(() => {
    setSearchParams(withFocusDismissed, { replace: true });
  }, [setSearchParams]);

  const handleOperatorsOpenChange = useCallback(
    (open: boolean) => {
      if (!open) closeOperators();
    },
    [closeOperators],
  );

  const handleRefresh = useCallback(async () => {
    await refetch();
    toast({ title: compensationCopy.toasts.dataRefreshed, variant: "success" });
  }, [refetch, toast]);

  const openCreate = useCallback(() => setDialogOpen(true), [setDialogOpen]);

  const handleTemplateCreated = useCallback(
    (template: { id: string }) => {
      navigate(compensationTemplateBuildPath(template.id));
    },
    [navigate],
  );

  const handleDeleted = useCallback(() => {
    if (operatorsTemplateId) closeOperators();
    void refetch();
  }, [closeOperators, operatorsTemplateId, refetch]);

  /** Lote con todos asignados: cierra ambos sheets y limpia banner employeeId + período. */
  const handleBatchSuccess = useCallback(() => {
    void refetch();
    setSearchParams(withBatchCompleted, { replace: true });
  }, [refetch, setSearchParams]);

  const assignBannerDescription = employeeName
    ? hubCopy.employeeAssignBanner.descriptionNamed.replace(
        "{{name}}",
        employeeName,
      )
    : hubCopy.employeeAssignBanner.description;

  if (redirectAssignToOperators) {
    return (
      <Navigate
        to={`${SETTLEMENTS_OPERATORS_PATH}?employee=${assignDeepLinkIds.join(",")}`}
        replace
      />
    );
  }

  if (redirectToRoutes) {
    return <Navigate to={COMPENSATION_CORRIDORS_HREF} replace />;
  }

  return (
    <>
      <ListPageShell
        showHeader
        title={copy.title}
        description={copy.description}
        primaryAction={
          canCreate
            ? {
                label: copy.create,
                onClick: openCreate,
                icon: <Plus className="mr-2 h-4 w-4" />,
              }
            : undefined
        }
        items={templates}
        isLoading={
          isLoading ||
          showLoadError ||
          (isCurrentEmpty && isAnyTemplatesLoading)
        }
        entityLabelPlural="tarifas"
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
        beforeToolbar={
          <>
            <TariffListTabs
              active="tariffs"
              tariffsCount={tariffsCount}
              tariffsShownCount={
                statusFilter !== "all" || searchTerm ? data?.pagination.total : undefined
              }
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
            {pendingEmployeeId && !showLoadError ? (
              <DetailAlertCard
                severity="warning"
                icon={<AlertTriangle className="h-5 w-5" aria-hidden />}
                title={hubCopy.employeeAssignBanner.title}
                action={
                  <>
                    {templates.length === 0 && canCreate ? (
                      <Button type="button" size="sm" onClick={openCreate}>
                        {hubCopy.employeeAssignBanner.createAction}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={clearPendingEmployee}
                    >
                      {hubCopy.employeeAssignBanner.dismissAction}
                    </Button>
                  </>
                }
              >
                <p>{assignBannerDescription}</p>
                {paymentPeriodStart && paymentPeriodEnd ? (
                  <p className="text-xs text-muted-foreground">
                    {hubCopy.employeeAssignBanner.periodContextHint(
                      formatDate(paymentPeriodStart),
                      formatDate(paymentPeriodEnd),
                    )}
                  </p>
                ) : null}
              </DetailAlertCard>
            ) : null}
          </>
        }
        emptyState={
          showCurrentEmpty
            ? {
                icon: <ListFilter className="h-8 w-8 text-muted-foreground" />,
                title: copy.currentEmpty.title,
                description: copy.currentEmpty.description,
                cta: {
                  label: copy.currentEmpty.viewAll,
                  onClick: () => setStatusFilter("all"),
                },
                secondaryCta: canCreate
                  ? { label: copy.create, onClick: openCreate }
                  : undefined,
              }
            : {
                icon: <Plus className="h-8 w-8 text-muted-foreground" />,
                title: copy.emptyTitle,
                description: copy.emptyDescription,
                cta: canCreate
                  ? { label: copy.create, onClick: openCreate }
                  : undefined,
                secondaryCta: hasFilters
                  ? {
                      label: "Limpiar filtros",
                      onClick: filters.clearAll,
                      variant: "outline",
                    }
                  : undefined,
              }
        }
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: copy.searchPlaceholder,
          },
          filters: (
            <div
              className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/30 p-1"
              role="group"
              aria-label={copy.filters.statusGroupAria}
              data-testid="tariff-list-status-segments"
            >
              {TEMPLATE_LIST_STATUS_SEGMENTS.map((option) => {
                const selected = statusFilter === option;
                const label = segmentCountLabel(
                  templateListStatusFilterLabel(option),
                  segmentCounts[option],
                );
                return (
                  <Button
                    key={option}
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-pressed={selected}
                    className={cn(
                      "h-8 px-2.5 text-xs font-medium",
                      selected
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setStatusFilter(option)}
                  >
                    {label}
                  </Button>
                );
              })}
              {statusFilter === "inactive" ||
              statusFilter === "active" ||
              statusFilter === "superseded" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed
                  className="h-8 bg-background px-2.5 text-xs font-medium shadow-sm"
                  onClick={() => setStatusFilter("current")}
                >
                  {templateListStatusFilterLabel(statusFilter)}
                </Button>
              ) : null}
            </div>
          ),
          onRefresh: handleRefresh,
          isRefreshing: isFetching,
          activeFilterChips,
          onClearFilters: filters.clearAll,
          hasFilters,
        }}
        renderTable={() =>
          showLoadError ? null : (
            <div className="space-y-2">
              <CompensationTemplatesTable
                templates={templates}
                isLoading={isLoading}
                pendingEmployeeId={pendingEmployeeId || undefined}
                branchNameMap={branchNameMap}
                layout={isDesktop ? "table" : "cards"}
                expandedFamilyIds={expandedFamilyIds}
                onFamilyExpandedChange={setFamilyExpanded}
                onOpenOperators={openOperators}
                onDeleted={handleDeleted}
              />
              <p
                className="px-1 text-xs italic text-muted-foreground"
                data-testid="tariff-list-en-uso-hint"
              >
                {copy.filters.enUsoHint}
              </p>
            </div>
          )
        }
      />

      <TemplateOperatorsSheet
        open={Boolean(operatorsTemplateId)}
        onOpenChange={handleOperatorsOpenChange}
        template={operatorsTemplate}
        canUpdate={canUpdate}
        batchInitialEmployeeIds={batchInitialEmployeeIds}
        batchInitialEffectiveFrom={assignFrom}
        paymentPeriodStart={paymentPeriodStart}
        paymentPeriodEnd={paymentPeriodEnd}
        onAssignmentsChange={() => void refetch()}
        onBatchSuccess={handleBatchSuccess}
        focusAssignmentId={focusAssignmentId}
        returnTemplateId={returnTemplateId}
        returnEffectiveFrom={returnEffectiveFrom}
        onReturnToBatch={returnToBatch}
        onDismissFocus={dismissFocus}
        getCloseFocusTarget={findTemplateFocusTarget}
      />

      <TariffPresetSelector
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={handleTemplateCreated}
      />
    </>
  );
}
