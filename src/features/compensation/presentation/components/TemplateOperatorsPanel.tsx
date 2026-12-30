import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, Users } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { getTodayString } from "@shared/utils/dateUtils";
import { SETTLEMENTS_OPERATORS_PATH } from "@features/settlements/application/settlementsRoutes";
import { useOperatorPaySchedule } from "@features/settlements/presentation/hooks/useOperatorPaySchedule";
import { usePermissions } from "@shared/permissions";
import { useTemplateAssignments } from "../../application/hooks";
import type { CompensationTemplate, TemplateAssignment } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";
import { tariffCopy } from "../copy/tariffCopy";
import {
  TEMPLATE_OPERATORS_PAGE_SIZE,
  useFocusedTemplateAssignment,
} from "../hooks/useFocusedTemplateAssignment";
import {
  changeTariffOperatorsFromAssignments,
  toChangeTariffCurrentTemplate,
  type ChangeTariffOperator,
} from "../utils/changeTariffOperators";
import { getAssignmentDisplayStatus } from "../utils/getAssignmentDisplayStatus";
import { ChangeTariffSheet } from "./tariff-change/ChangeTariffSheet";
import { TemplateAssignmentsTable } from "./TemplateAssignmentsTable";

const copy = compensationCopy.templateDetail;
const panelCopy = compensationCopy.compositionCanvas;
const assignmentsCopy = compensationCopy.assignments;
const detailCopy = tariffCopy.detail;

/** Conteos de la API (la tabla se trunca a 100); programadas por filas solo si la API no las manda. */
function buildAssignmentsSummary(
  template: CompensationTemplate,
  assignments: readonly TemplateAssignment[],
): string {
  const today = getTodayString();
  const current = template.activeAssignmentsCount;
  const scheduled =
    template.scheduledAssignmentsCount ??
    assignments.filter((row) => getAssignmentDisplayStatus(row, today) === "scheduled")
      .length;

  const segments: string[] = [];
  if (current > 0) segments.push(assignmentsCopy.summaryCurrent(current));
  if (scheduled > 0) segments.push(assignmentsCopy.summaryScheduled(scheduled));
  return segments.join(" · ");
}

type OperatorsSegment = "current" | "previous";

interface TemplateOperatorsPanelProps {
  template: CompensationTemplate;
  canUpdate?: boolean;
  /** `detail` = ficha Tar-Ficha (segmentos + columnas artboard). */
  variant?: "sheet" | "detail";
  compositionEditing?: boolean;
  batchOpen?: boolean;
  onBatchOpenChange?: (open: boolean) => void;
  batchInitialEmployeeIds?: readonly string[];
  batchInitialEffectiveFrom?: string;
  paymentPeriodStart?: string;
  paymentPeriodEnd?: string;
  onAssignmentsChange?: () => void;
  /** Lote con todos asignados: cierre en cascada / limpieza de deep-link (lista Tarifas). */
  onBatchSuccess?: () => void;
  /** Asignación a resaltar (`focus`, PRD D20). */
  focusAssignmentId?: string;
  /** Ficha: CTA «Cambiar tarifa a varios» (abre Sheet en el padre o aquí). */
  onChangeMany?: () => void;
  className?: string;
}

/**
 * Lectura «quién usa esta tarifa» + mutación vía ChangeTariffSheet (D19/D20).
 * BatchSheet ya no es el hogar de asignación.
 */
export function TemplateOperatorsPanel({
  template,
  canUpdate = false,
  variant = "sheet",
  compositionEditing = false,
  batchOpen: batchOpenProp,
  onBatchOpenChange,
  batchInitialEmployeeIds,
  onAssignmentsChange,
  onBatchSuccess,
  focusAssignmentId,
  onChangeMany,
  className,
}: TemplateOperatorsPanelProps) {
  const [internalChangeOpen, setInternalChangeOpen] = useState(false);
  const [singleChange, setSingleChange] = useState<ChangeTariffOperator | null>(null);
  const [segment, setSegment] = useState<OperatorsSegment>("current");
  const changeOpen = batchOpenProp ?? internalChangeOpen;
  const setChangeOpen = onBatchOpenChange ?? setInternalChangeOpen;

  const {
    data: assignmentsData,
    isLoading: assignmentsLoading,
    refetch: refetchAssignments,
  } = useTemplateAssignments({ templateId: template.id, pageSize: TEMPLATE_OPERATORS_PAGE_SIZE });
  const focused = useFocusedTemplateAssignment(template.id, focusAssignmentId);

  const pageAssignments = assignmentsData?.data;
  const outOfPageFocused =
    focused.status === "found" && !focused.inPage ? focused.assignment : null;
  const assignments = useMemo(() => {
    const rows = pageAssignments ?? [];
    return outOfPageFocused ? [...rows, outOfPageFocused] : rows;
  }, [pageAssignments, outOfPageFocused]);
  const summary = buildAssignmentsSummary(template, pageAssignments ?? []);

  const today = getTodayString();
  const segmentCounts = useMemo(() => {
    let current = 0;
    let previous = 0;
    for (const row of assignments) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status === "current" || status === "scheduled") current += 1;
      else previous += 1;
    }
    return { current, previous };
  }, [assignments, today]);

  const visibleAssignments = useMemo(() => {
    if (variant !== "detail") return assignments;
    return assignments.filter((row) => {
      const status = getAssignmentDisplayStatus(row, today);
      const isCurrent = status === "current" || status === "scheduled";
      return segment === "current" ? isCurrent : !isCurrent;
    });
  }, [assignments, segment, today, variant]);

  const changeOperators = useMemo((): ChangeTariffOperator[] => {
    const inTemplate = changeTariffOperatorsFromAssignments(
      assignments,
      toChangeTariffCurrentTemplate(template),
      today,
    );
    if (batchInitialEmployeeIds && batchInitialEmployeeIds.length > 0) {
      return batchInitialEmployeeIds.map((employeeId) => {
        const row = assignments.find((a) => a.employeeId === employeeId);
        return {
          employeeId,
          fullName: row?.employeeFullName ?? null,
          currentTemplate:
            inTemplate.find((o) => o.employeeId === employeeId)?.currentTemplate ?? null,
        };
      });
    }
    return inTemplate;
  }, [assignments, batchInitialEmployeeIds, template, today]);

  const handleActionComplete = useCallback(() => {
    void refetchAssignments();
    onAssignmentsChange?.();
    onBatchSuccess?.();
  }, [onAssignmentsChange, onBatchSuccess, refetchAssignments]);

  const assignHref =
    batchInitialEmployeeIds && batchInitialEmployeeIds.length > 0
      ? `${SETTLEMENTS_OPERATORS_PATH}?employee=${batchInitialEmployeeIds.join(",")}`
      : SETTLEMENTS_OPERATORS_PATH;

  const isDetail = variant === "detail";
  const { hasPermission } = usePermissions();
  const paySchedule = useOperatorPaySchedule({
    enabled: isDetail && hasPermission("settlements", "read"),
  });
  const nextPay = {
    isLoading: paySchedule.isLoading,
    schedule: paySchedule.enabled && !paySchedule.failed ? paySchedule.schedule : null,
  };

  return (
    <div className={className}>
      {compositionEditing ? (
        <Alert className="mb-4">
          <AlertDescription>{panelCopy.operatorsEditingWarning}</AlertDescription>
        </Alert>
      ) : null}

      {isDetail ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id="tariff-operators-heading" className="text-base font-semibold">
            {detailCopy.operators}
          </h2>
          <div
            className="inline-flex items-center rounded-lg border bg-muted p-1"
            role="group"
            aria-label="Filtrar operadores"
            data-testid="tariff-operators-segment"
          >
            {(
              [
                ["current", detailCopy.operatorsCurrent, segmentCounts.current],
                ["previous", detailCopy.operatorsPrevious, segmentCounts.previous],
              ] as const
            ).map(([value, label, count]) => {
              const active = segment === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  onClick={() => setSegment(value)}
                >
                  {label}{" "}
                  <span className="tabular-nums text-muted-foreground">{count}</span>
                </button>
              );
            })}
          </div>
          {canUpdate && changeOperators.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="ml-auto"
              leftIcon={<ArrowRightLeft className="h-4 w-4" />}
              onClick={() => (onChangeMany ? onChangeMany() : setChangeOpen(true))}
              data-testid="template-operators-change-many"
            >
              {detailCopy.changeTariffMany}
            </Button>
          ) : null}
        </div>
      ) : canUpdate || summary ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p
            className="text-sm text-muted-foreground"
            data-testid="template-operators-summary"
          >
            {summary}
          </p>
          {canUpdate ? (
            <div className="flex flex-wrap gap-2">
              {changeOperators.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                  onClick={() => setChangeOpen(true)}
                  data-testid="template-operators-change"
                >
                  {tariffCopy.change.title}
                </Button>
              ) : null}
              <Button type="button" size="sm" asChild>
                <Link to={assignHref} data-testid="template-operators-assign-canonical">
                  <Users className="mr-1.5 h-4 w-4" aria-hidden />
                  {copy.batchAssign}
                </Link>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <TemplateAssignmentsTable
        assignments={visibleAssignments}
        fixedAllowances={template.fixedAllowances}
        isLoading={assignmentsLoading}
        focusedAssignmentId={focused.status === "found" ? focused.assignment.id : undefined}
        variant={isDetail ? "detail" : "sheet"}
        canUpdate={canUpdate}
        nextPay={nextPay}
        onChangeTariff={
          canUpdate
            ? (assignment) => {
                setSingleChange({
                  employeeId: assignment.employeeId,
                  fullName: assignment.employeeFullName ?? null,
                  currentTemplate:
                    getAssignmentDisplayStatus(assignment, today) === "current"
                      ? toChangeTariffCurrentTemplate(template)
                      : null,
                });
              }
            : undefined
        }
      />

      {changeOperators.length > 0 && !isDetail ? (
        <ChangeTariffSheet
          open={changeOpen}
          onOpenChange={setChangeOpen}
          operators={changeOperators}
          excludeTemplateId={template.id}
          mode="change"
          onDone={handleActionComplete}
        />
      ) : null}

      {singleChange ? (
        <ChangeTariffSheet
          open
          onOpenChange={(open) => {
            if (!open) setSingleChange(null);
          }}
          operators={[singleChange]}
          excludeTemplateId={template.id}
          mode="change"
          onDone={() => {
            setSingleChange(null);
            handleActionComplete();
          }}
        />
      ) : null}

      {isDetail && changeOpen && !onChangeMany && changeOperators.length > 0 ? (
        <ChangeTariffSheet
          open={changeOpen}
          onOpenChange={setChangeOpen}
          operators={changeOperators}
          excludeTemplateId={template.id}
          mode="change"
          onDone={handleActionComplete}
        />
      ) : null}
    </div>
  );
}
