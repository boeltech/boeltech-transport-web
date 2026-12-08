import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, Users } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { getTodayString } from "@shared/utils/dateUtils";
import { SETTLEMENTS_OPERATORS_PATH } from "@features/settlements/application/settlementsRoutes";
import { useTemplateAssignments } from "../../application/hooks";
import type { CompensationTemplate, TemplateAssignment } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";
import { tariffCopy } from "../copy/tariffCopy";
import {
  TEMPLATE_OPERATORS_PAGE_SIZE,
  useFocusedTemplateAssignment,
} from "../hooks/useFocusedTemplateAssignment";
import { getAssignmentDisplayStatus } from "../utils/getAssignmentDisplayStatus";
import type { BatchConflictLink } from "../utils/resolveBatchConflictView";
import type { BatchAssignmentFormSnapshot } from "./TemplateAssignmentBatchSheet";
import { ChangeTariffSheet } from "./tariff-change/ChangeTariffSheet";
import { TemplateAssignmentsTable } from "./TemplateAssignmentsTable";

const copy = compensationCopy.templateDetail;
const panelCopy = compensationCopy.compositionCanvas;
const assignmentsCopy = compensationCopy.assignments;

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

interface TemplateOperatorsPanelProps {
  template: CompensationTemplate;
  canUpdate?: boolean;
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
  /** Conservado por firma; el Sheet canónico ya no navega desde conflictos de BatchSheet. */
  onOpenBlockingAssignment?: (
    link: BatchConflictLink,
    form: BatchAssignmentFormSnapshot,
  ) => void;
  className?: string;
}

/**
 * Lectura «quién usa esta tarifa» + mutación vía ChangeTariffSheet (D19/D20).
 * BatchSheet ya no es el hogar de asignación.
 */
export function TemplateOperatorsPanel({
  template,
  canUpdate = false,
  compositionEditing = false,
  batchOpen: batchOpenProp,
  onBatchOpenChange,
  batchInitialEmployeeIds,
  onAssignmentsChange,
  onBatchSuccess,
  focusAssignmentId,
  className,
}: TemplateOperatorsPanelProps) {
  const [internalChangeOpen, setInternalChangeOpen] = useState(false);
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
  const changeOperators = useMemo(() => {
    if (batchInitialEmployeeIds && batchInitialEmployeeIds.length > 0) {
      return batchInitialEmployeeIds.map((employeeId) => {
        const row = assignments.find((a) => a.employeeId === employeeId);
        return {
          employeeId,
          fullName: row?.employeeFullName ?? null,
        };
      });
    }
    const seen = new Set<string>();
    const list: { employeeId: string; fullName: string | null }[] = [];
    for (const row of assignments) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status !== "current" && status !== "scheduled") continue;
      if (seen.has(row.employeeId)) continue;
      seen.add(row.employeeId);
      list.push({ employeeId: row.employeeId, fullName: row.employeeFullName ?? null });
    }
    return list;
  }, [assignments, batchInitialEmployeeIds, today]);

  const handleActionComplete = useCallback(() => {
    void refetchAssignments();
    onAssignmentsChange?.();
    onBatchSuccess?.();
  }, [onAssignmentsChange, onBatchSuccess, refetchAssignments]);

  const assignHref =
    batchInitialEmployeeIds && batchInitialEmployeeIds.length > 0
      ? `${SETTLEMENTS_OPERATORS_PATH}?employee=${batchInitialEmployeeIds.join(",")}`
      : SETTLEMENTS_OPERATORS_PATH;

  return (
    <div className={className}>
      {compositionEditing ? (
        <Alert className="mb-4">
          <AlertDescription>{panelCopy.operatorsEditingWarning}</AlertDescription>
        </Alert>
      ) : null}

      {canUpdate || summary ? (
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
        assignments={assignments}
        fixedAllowances={template.fixedAllowances}
        isLoading={assignmentsLoading}
        focusedAssignmentId={focused.status === "found" ? focused.assignment.id : undefined}
        onActionComplete={handleActionComplete}
      />

      {changeOperators.length > 0 ? (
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
