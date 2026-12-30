/**
 * TemplateAssignmentsTable — operadores asignados a una tarifa (`EntityListTable`).
 *
 * sheet: [expand?] · Operador · Vigencia (stacked) · Estado
 * detail (Tar-Ficha): Nombre · Con esta tarifa · Próximo cambio · Próximo pago · Estado · Acción
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Users } from "lucide-react";
import {
  formatOperatorNextPay,
  type OperatorPaySchedule,
} from "@features/settlements/presentation/utils/operatorPaySchedule";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { Skeleton } from "@shared/ui/skeleton";
import {
  EntityListTable,
  TableCell,
  TableRow,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import { formatDate, getTodayString } from "@shared/utils/dateUtils";
import type { TemplateAssignment, TemplateFixedAllowance } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";
import { tariffCopy } from "../copy/tariffCopy";
import { AssignmentDisplayStatusBadge } from "../config/compensationStatusConfig";
import {
  type AssignmentDisplayStatus,
  getAssignmentDisplayStatus,
} from "../utils/getAssignmentDisplayStatus";
import { formatTariffDay } from "../utils/tariffDates";
import { FixedAllowanceOverridePanel } from "./FixedAllowanceOverridePanel";

const copy = compensationCopy.assignments;
const detailCopy = tariffCopy.detail;
const TABLE_ARIA_LABEL = "Operadores asignados a la tarifa de pago";

const STATUS_ORDER: Record<AssignmentDisplayStatus, number> = {
  current: 0,
  scheduled: 1,
  concluded: 2,
  deactivated: 3,
};

type AssignmentRow = {
  assignment: TemplateAssignment;
  status: AssignmentDisplayStatus;
};

/** PRD D12: por estado y, dentro de cada uno, «Desde» descendente. */
function sortByDisplayStatus(assignments: readonly TemplateAssignment[], today: string) {
  return assignments
    .map((assignment) => ({
      assignment,
      status: getAssignmentDisplayStatus(assignment, today),
    }))
    .sort(
      (left, right) =>
        STATUS_ORDER[left.status] - STATUS_ORDER[right.status] ||
        right.assignment.effectiveFrom.localeCompare(left.assignment.effectiveFrom),
    );
}

function operatorLabel(assignment: TemplateAssignment): string {
  return assignment.employeeFullName ?? assignment.employeeId.slice(0, 8);
}

function nextChangeCell(assignment: TemplateAssignment, status: AssignmentDisplayStatus) {
  if (assignment.nextChange) {
    const change = assignment.nextChange;
    const when =
      status === "scheduled"
        ? detailCopy.nextChangeStarts(formatTariffDay(change.effectiveFrom))
        : detailCopy.nextChangeUntil(formatTariffDay(change.effectiveFrom));
    return (
      <div className="min-w-0">
        <div className="text-sm">{when}</div>
        <div className="truncate text-xs text-muted-foreground">
          {`${change.templateName} v${change.templateVersion}`}
        </div>
      </div>
    );
  }
  if (status === "current" && assignment.effectiveTo) {
    return (
      <span className="text-sm text-muted-foreground">
        {detailCopy.nextChangeUntil(formatTariffDay(assignment.effectiveTo))}
      </span>
    );
  }
  if (status === "scheduled") {
    return (
      <span className="text-sm text-muted-foreground">
        {detailCopy.nextChangeStarts(formatTariffDay(assignment.effectiveFrom))}
      </span>
    );
  }
  return <span className="text-muted-foreground">{detailCopy.nextChangeEmpty}</span>;
}

/** «Próximo pago» del operador, el mismo de Operadores. Solo va en la asignación en uso. */
export interface AssignmentsNextPay {
  readonly isLoading: boolean;
  /** `null` = no se pudo o no se puede leer. */
  readonly schedule: ReadonlyMap<string, OperatorPaySchedule> | null;
}

function nextPayCell({ assignment, status }: AssignmentRow, nextPay?: AssignmentsNextPay) {
  if (status === "current" && nextPay?.isLoading) return <Skeleton className="h-4 w-20" />;
  if (status !== "current" || !nextPay?.schedule) {
    return <span className="text-muted-foreground">{detailCopy.nextPayEmpty}</span>;
  }
  const { text, muted } = formatOperatorNextPay(nextPay.schedule.get(assignment.employeeId));
  return (
    <span className={cn("whitespace-nowrap text-sm", muted && "text-muted-foreground")}>
      {text}
    </span>
  );
}

interface TemplateAssignmentsTableProps {
  assignments: TemplateAssignment[];
  fixedAllowances?: TemplateFixedAllowance[];
  isLoading?: boolean;
  /** PRD D20: fila resaltada, desplazada a la vista y con el foco en la fila. */
  focusedAssignmentId?: string;
  /** Período del corte (deep-link desde Pagos); precarga el panel de suspensión. */
  paymentPeriodStart?: string;
  paymentPeriodEnd?: string;
  /** `detail` = columnas Tar-Ficha. */
  variant?: "sheet" | "detail";
  canUpdate?: boolean;
  /** Solo `detail`. */
  nextPay?: AssignmentsNextPay;
  onChangeTariff?: (assignment: TemplateAssignment) => void;
}

/** PRD D20: lleva la fila a la vista y deja el foco en ella (mutación solo vía ChangeTariffSheet). */
function focusFocusedRow(row: HTMLElement) {
  row.scrollIntoView?.({ block: "center" });
  row.focus();
}

function buildSheetColumns(
  showOverrides: boolean,
  expandedId: string | null,
  setExpandedId: (id: string | null) => void,
): EntityListColumnDef<AssignmentRow>[] {
  const columns: EntityListColumnDef<AssignmentRow>[] = [];

  if (showOverrides) {
    columns.push({
      id: "expand",
      header: "",
      kind: "status",
      className: "w-8 px-1 py-2",
      accessor: ({ assignment }) => {
        const isExpanded = expandedId === assignment.id;
        return (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? copy.collapseRow : copy.expandRow}
            onClick={() => setExpandedId(isExpanded ? null : assignment.id)}
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </Button>
        );
      },
    });
  }

  columns.push(
    {
      id: "operator",
      header: copy.columns.operator,
      kind: "text",
      className: "min-w-0",
      accessor: ({ assignment }) => {
        const name = operatorLabel(assignment);
        return (
          <span className="block truncate" title={name}>
            {name}
          </span>
        );
      },
    },
    {
      id: "validity",
      header: copy.columns.validity,
      kind: "stacked",
      stackedWeight: "normal",
      className: "whitespace-nowrap",
      accessor: ({ assignment }): EntityListStackedValue => ({
        primary: formatDate(assignment.effectiveFrom),
        secondary: assignment.effectiveTo
          ? formatDate(assignment.effectiveTo)
          : undefined,
      }),
    },
    {
      id: "status",
      header: copy.columns.status,
      kind: "status",
      className: "whitespace-nowrap",
      accessor: ({ assignment, status }) => (
        <AssignmentDisplayStatusBadge assignment={assignment} status={status} />
      ),
    },
  );

  return columns;
}

function buildDetailColumns(
  canUpdate: boolean,
  nextPay?: AssignmentsNextPay,
  onChangeTariff?: (assignment: TemplateAssignment) => void,
): EntityListColumnDef<AssignmentRow>[] {
  const columns: EntityListColumnDef<AssignmentRow>[] = [
    {
      id: "name",
      header: detailCopy.operatorsColName,
      kind: "text",
      className: "min-w-0",
      accessor: ({ assignment }) => {
        const name = operatorLabel(assignment);
        return (
          <span className="block truncate font-medium" title={name}>
            {name}
          </span>
        );
      },
    },
    {
      id: "since",
      header: detailCopy.operatorsColSince,
      kind: "text",
      className: "whitespace-nowrap",
      accessor: ({ assignment }) => (
        <span className="text-sm">
          {detailCopy.operatorSince(formatTariffDay(assignment.effectiveFrom))}
        </span>
      ),
    },
    {
      id: "nextChange",
      header: detailCopy.operatorsColNextChange,
      kind: "text",
      className: "min-w-[10rem]",
      accessor: ({ assignment, status }) => nextChangeCell(assignment, status),
    },
    {
      id: "nextPay",
      header: detailCopy.operatorsColNextPay,
      kind: "text",
      className: "whitespace-nowrap",
      accessor: (row) => nextPayCell(row, nextPay),
    },
    {
      id: "status",
      header: detailCopy.operatorsColStatus,
      kind: "status",
      className: "whitespace-nowrap",
      accessor: ({ assignment, status }) => (
        <AssignmentDisplayStatusBadge assignment={assignment} status={status} />
      ),
    },
  ];

  if (canUpdate && onChangeTariff) {
    columns.push({
      id: "action",
      header: detailCopy.operatorsColAction,
      kind: "actions",
      className: "w-36 text-right",
      accessor: ({ assignment, status }) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8"
          onClick={() => onChangeTariff(assignment)}
        >
          {status === "scheduled" ? detailCopy.viewScheduled : detailCopy.changeTariff}
        </Button>
      ),
    });
  }

  return columns;
}

export function TemplateAssignmentsTable({
  assignments,
  fixedAllowances = [],
  isLoading,
  focusedAssignmentId,
  paymentPeriodStart,
  paymentPeriodEnd,
  variant = "sheet",
  canUpdate = false,
  nextPay,
  onChangeTariff,
}: TemplateAssignmentsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showDeactivated, setShowDeactivated] = useState(false);
  const [openedForFocusId, setOpenedForFocusId] = useState<string | null>(null);
  const isDetail = variant === "detail";
  const showOverrides = !isDetail && fixedAllowances.length > 0;
  const rows = useMemo(
    () => sortByDisplayStatus(assignments, getTodayString()),
    [assignments],
  );
  const deactivatedCount = rows.filter(({ status }) => status === "deactivated").length;
  /** PRD D6: solo se colapsa si conviven desactivadas con otros estados. */
  const canCollapseDeactivated =
    !isDetail && deactivatedCount > 0 && deactivatedCount < rows.length;

  // Se abre durante el render (no en un efecto) para que la fila exista cuando corra el foco D20.
  const focusTargetsDeactivated = rows.some(
    ({ assignment, status }) =>
      assignment.id === focusedAssignmentId && status === "deactivated",
  );
  if (
    focusedAssignmentId &&
    focusTargetsDeactivated &&
    openedForFocusId !== focusedAssignmentId
  ) {
    setOpenedForFocusId(focusedAssignmentId);
    setShowDeactivated(true);
  }

  const visibleRows =
    canCollapseDeactivated && !showDeactivated
      ? rows.filter(({ status }) => status !== "deactivated")
      : rows;
  const focusedOnceRef = useRef<string | null>(null);

  useEffect(() => {
    if (!focusedAssignmentId) {
      focusedOnceRef.current = null;
      return;
    }
    if (focusedOnceRef.current === focusedAssignmentId) return;
    const row = document.querySelector<HTMLElement>(
      `[data-focused="true"][data-assignment-id="${focusedAssignmentId}"]`,
    );
    if (!row) return;
    focusedOnceRef.current = focusedAssignmentId;
    focusFocusedRow(row);
  }, [focusedAssignmentId, visibleRows, isLoading]);

  if (!isLoading && assignments.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-8 w-8 text-muted-foreground" />}
        title={copy.emptyTitle}
        description={copy.empty}
        size="sm"
      />
    );
  }

  const columns = isDetail
    ? buildDetailColumns(canUpdate, nextPay, onChangeTariff)
    : buildSheetColumns(showOverrides, expandedId, setExpandedId);
  const colSpan = columns.length;

  return (
    <div className="space-y-2">
      <EntityListTable
        framed={false}
        className="rounded-md border"
        density="compact"
        columns={columns}
        rows={visibleRows}
        getRowId={(row) => row.assignment.id}
        isLoading={Boolean(isLoading)}
        aria-label={TABLE_ARIA_LABEL}
        getRowClassName={({ assignment }) =>
          assignment.id === focusedAssignmentId
            ? "bg-accent hover:bg-accent"
            : undefined
        }
        getRowProps={({ assignment }) => {
          const isFocused = assignment.id === focusedAssignmentId;
          return {
            "data-focused": isFocused ? "true" : undefined,
            "data-assignment-id": assignment.id,
            tabIndex: isFocused ? -1 : undefined,
          };
        }}
        renderAfterRow={({ assignment }) => {
          if (!showOverrides || expandedId !== assignment.id) return null;
          return (
            <TableRow>
              <TableCell colSpan={colSpan} className="p-0">
                <div className="border-t px-3 py-2">
                  <FixedAllowanceOverridePanel
                    assignment={assignment}
                    fixedAllowances={fixedAllowances}
                    paymentPeriodStart={paymentPeriodStart}
                    paymentPeriodEnd={paymentPeriodEnd}
                  />
                </div>
              </TableCell>
            </TableRow>
          );
        }}
      />
      {canCollapseDeactivated ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto px-0"
          aria-expanded={showDeactivated}
          onClick={() => setShowDeactivated((open) => !open)}
        >
          {showDeactivated ? copy.hideDeactivated : copy.showDeactivated(deactivatedCount)}
        </Button>
      ) : null}
    </div>
  );
}
