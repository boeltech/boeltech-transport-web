/**
 * OperatorPaymentsTable — listado Operate (`EntityListTable`).
 *
 * Nombre · Tarifa en uso · Próximo cambio · [Próximo pago] · Estado · Acción.
 * Tablet 1024: sin «Próximo pago» (`hideNextPay`).
 */

import type { HTMLAttributes, MouseEvent } from "react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import type { OperatorPaySchedule } from "../utils/operatorPaySchedule";
import { formatPayDay } from "../utils/payRunFormat";
import { OperatorPaymentStatusBadge } from "../config/operatorPaymentStatusConfig";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatOperatorTariffLabel } from "../utils/operatorPaymentDisplay";
import { resolveOperatorRowAction } from "../utils/operatorRowAction";

const copy = settlementsCopy.operatorsList;

export type OperatorRowActionHandler = (
  row: OperatorPaymentReadiness,
  kind: ReturnType<typeof resolveOperatorRowAction>["kind"],
) => void;

interface OperatorPaymentsTableProps {
  operators: readonly OperatorPaymentReadiness[];
  isLoading: boolean;
  selectedEmployeeId: string | null;
  onSelect: (row: OperatorPaymentReadiness) => void;
  /** Con corridas encendidas: «Próximo pago» (desktop). */
  paySchedule?: ReadonlyMap<string, OperatorPaySchedule> | null;
  /** Tablet / sin corrida: ocultar columna «Próximo pago». */
  hideNextPay?: boolean;
  canAssign?: boolean;
  onRowAction?: OperatorRowActionHandler;
  /** employeeId → tuvo asignación previa (Reasignar). */
  priorAssignmentIds?: ReadonlySet<string>;
}

function formatNextChange(row: OperatorPaymentReadiness): EntityListStackedValue | string {
  const next = row.nextChange;
  if (!next) {
    return { primary: <span className="text-muted-foreground">—</span> };
  }
  return {
    primary: copy.tariffVersion(next.templateName, next.templateVersion),
    secondary: copy.tariffFrom(formatPayDay(next.effectiveFrom)),
  };
}

function displayStatus(row: OperatorPaymentReadiness) {
  if (row.nextChange != null && row.status !== "template_scheduled") {
    return "template_scheduled" as const;
  }
  return row.status;
}

function buildColumns(opts: {
  paySchedule: ReadonlyMap<string, OperatorPaySchedule> | null;
  hideNextPay: boolean;
  canAssign: boolean;
  onRowAction?: OperatorRowActionHandler;
  priorAssignmentIds?: ReadonlySet<string>;
}): EntityListColumnDef<OperatorPaymentReadiness>[] {
  const columns: EntityListColumnDef<OperatorPaymentReadiness>[] = [
    {
      id: "operator",
      header: copy.columns.operator,
      kind: "stacked",
      accessor: (row): EntityListStackedValue => ({
        primary: row.fullName,
        secondary:
          row.employmentType === "contractor"
            ? "Contratista"
            : row.employmentType === "helper" || row.employmentType === "assistant"
              ? "Ayudante"
              : "Operador",
      }),
    },
    {
      id: "tariff",
      header: copy.columns.tariff,
      kind: "stacked",
      accessor: (row): EntityListStackedValue => {
        const tariff = formatOperatorTariffLabel(row);
        return {
          primary: (
            <span className={cn(tariff.muted && "text-muted-foreground")}>
              {tariff.title}
            </span>
          ),
          secondary: tariff.subtitle,
        };
      },
    },
    {
      id: "nextChange",
      header: copy.columns.nextChange,
      kind: "stacked",
      headerClassName: "whitespace-nowrap",
      accessor: (row) => formatNextChange(row),
    },
  ];

  if (opts.paySchedule && !opts.hideNextPay) {
    columns.push({
      id: "nextPay",
      header: copy.columns.nextPay,
      kind: "text",
      headerClassName: "whitespace-nowrap",
      accessor: (row) => {
        const next = opts.paySchedule!.get(row.employeeId)?.nextPay;
        return next ? (
          <span data-testid={`operators-next-pay-${row.employeeId}`}>
            {formatPayDay(next)}
          </span>
        ) : (
          <span className="text-muted-foreground">{copy.notInPayRun}</span>
        );
      },
    });
  }

  columns.push({
    id: "status",
    header: copy.columns.status,
    kind: "status",
    accessor: (row) => (
      <OperatorPaymentStatusBadge status={displayStatus(row)} size="sm" />
    ),
  });

  if (opts.canAssign && opts.onRowAction) {
    columns.push({
      id: "actions",
      header: copy.columns.action,
      kind: "actions",
      headerClassName: "text-right",
      className: "text-right",
      accessor: (row) => {
        const action = resolveOperatorRowAction(row, {
          hadPriorAssignment: opts.priorAssignmentIds?.has(row.employeeId),
        });
        return (
          <Button
            type="button"
            size="sm"
            variant={action.variant}
            data-testid={`operators-row-action-${row.employeeId}`}
            data-action={action.kind}
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              event.stopPropagation();
              opts.onRowAction?.(row, action.kind);
            }}
          >
            {action.label}
          </Button>
        );
      },
    });
  }

  return columns;
}

export function OperatorPaymentsTable({
  operators,
  isLoading,
  selectedEmployeeId,
  onSelect,
  paySchedule = null,
  hideNextPay = false,
  canAssign = false,
  onRowAction,
  priorAssignmentIds,
}: OperatorPaymentsTableProps) {
  const columns = buildColumns({
    paySchedule,
    hideNextPay,
    canAssign,
    onRowAction,
    priorAssignmentIds,
  });

  return (
    <div data-testid="operators-table">
      <EntityListTable
        framed={false}
        density="list"
        columns={columns}
        rows={[...operators]}
        getRowId={(row) => row.employeeId}
        isLoading={isLoading}
        onRowActivate={onSelect}
        getRowClassName={(row) =>
          row.employeeId === selectedEmployeeId
            ? "bg-primary-50 border-r-2 border-r-primary"
            : undefined
        }
        getRowProps={(row) =>
          ({
            "data-testid": `operators-row-${row.employeeId}`,
            ...(row.employeeId === selectedEmployeeId
              ? { "data-state": "selected" as const }
              : {}),
          }) as HTMLAttributes<HTMLTableRowElement>
        }
      />
      {isLoading ? (
        <span className="sr-only" data-testid="operators-table-loading">
          Cargando
        </span>
      ) : null}
    </div>
  );
}
