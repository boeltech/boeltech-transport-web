/**
 * OperatorPaymentsTable — listado Operate (`EntityListTable`).
 *
 * Nombre · Tarifa en uso · Próximo cambio · [Próximo pago] · Estado · Acción.
 * Full-bleed (ficha = Sheet). Debajo de 1280 px: sin «Próximo pago» (`hideNextPay`).
 */

import type { HTMLAttributes, MouseEvent } from "react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { Skeleton } from "@shared/ui/skeleton";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import {
  formatOperatorNextPay,
  type OperatorPaySchedule,
} from "../utils/operatorPaySchedule";
import { formatDayShort } from "../utils/payRunFormat";
import { OperatorPaymentStatusBadge } from "../config/operatorPaymentStatusConfig";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  formatOperatorCurrentTariffLabel,
  resolveOperatorDisplayStatus,
} from "../utils/operatorPaymentDisplay";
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
  /** Con datos de corrida cargados: «Próximo pago» (desktop). */
  paySchedule?: ReadonlyMap<string, OperatorPaySchedule> | null;
  /** La corrida aún carga: la columna se dibuja, sin afirmar nada. */
  nextPayLoading?: boolean;
  /** Pantalla angosta / sin corrida: ocultar columna «Próximo pago». */
  hideNextPay?: boolean;
  canAssign?: boolean;
  /** El rol captura CLABE (Administrador o Contador). */
  canEditBankData?: boolean;
  onRowAction?: OperatorRowActionHandler;
  /** employeeId → tuvo asignación previa (Reasignar). */
  priorAssignmentIds?: ReadonlySet<string>;
  /** templateId → versión real de la sucesora (Pasar a vN). */
  successorVersions?: ReadonlyMap<string, number>;
  /** Selección masiva. */
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (employeeId: string, selected: boolean) => void;
  onToggleSelectAll?: (selected: boolean) => void;
}

/**
 * Debajo de 1280 px la tarifa parte en dos renglones y el subtítulo se trunca, para que
 * el botón de la fila quepa a 1024 con la barra lateral abierta.
 */
const NARROW_TRUNCATE_CLASS = "block max-w-[6.5rem] truncate xl:max-w-none";

/**
 * Solo en carga: anchos medidos con datos a 1440 px, para que las columnas no salten al
 * llegar las filas.
 */
const LOADING_WIDTH_CLASS: Record<string, string> = {
  operator: "xl:w-[13%]",
  tariff: "xl:w-[27%]",
  nextChange: "xl:w-[17%]",
  nextPay: "xl:w-[10%]",
  status: "xl:w-[16%]",
  actions: "xl:w-[13%]",
};

function TariffName({ name, muted }: { name: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "block whitespace-normal xl:whitespace-nowrap",
        muted && "text-muted-foreground",
      )}
    >
      {/* Espacio duro: la versión no se queda sola en el segundo renglón. */}
      {name.replace(/ (v\d+)$/, "\u00a0$1")}
    </span>
  );
}

function formatNextChange(row: OperatorPaymentReadiness): EntityListStackedValue | string {
  const next = row.nextChange;
  if (!next) {
    return { primary: <span className="text-muted-foreground">—</span> };
  }
  return {
    primary: (
      <TariffName name={copy.tariffVersion(next.templateName, next.templateVersion)} />
    ),
    secondary: copy.tariffFrom(formatDayShort(next.effectiveFrom)),
  };
}

function buildColumns(opts: {
  paySchedule: ReadonlyMap<string, OperatorPaySchedule> | null;
  nextPayLoading: boolean;
  hideNextPay: boolean;
  canAssign: boolean;
  canEditBankData: boolean;
  isLoading: boolean;
  onRowAction?: OperatorRowActionHandler;
  priorAssignmentIds?: ReadonlySet<string>;
  successorVersions?: ReadonlyMap<string, number>;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (employeeId: string, selected: boolean) => void;
  onToggleSelectAll?: (selected: boolean) => void;
  /** Casilla del encabezado: todas, algunas o ninguna. */
  headerChecked: boolean | "indeterminate";
}): EntityListColumnDef<OperatorPaymentReadiness>[] {
  const columns: EntityListColumnDef<OperatorPaymentReadiness>[] = [];

  if (opts.canAssign && opts.onToggleSelect) {
    columns.push({
      id: "select",
      header: (
        <Checkbox
          checked={opts.headerChecked}
          disabled={opts.isLoading}
          onCheckedChange={(checked) => opts.onToggleSelectAll?.(checked === true)}
          aria-label={copy.columns.select}
          data-testid="operators-select-all"
        />
      ) as unknown as string,
      kind: "text",
      // El skeleton de texto mide 128 px: sin esto la columna salta al llegar los datos.
      className: opts.isLoading ? "w-10 [&>*]:w-4" : "w-10",
      headerClassName: "w-10",
      accessor: (row) => (
        <span data-no-row-nav="" onClick={(event) => event.stopPropagation()}>
          <Checkbox
            checked={opts.selectedIds?.has(row.employeeId) ?? false}
            aria-label={`${copy.columns.select} ${row.fullName}`}
            data-testid={`operators-select-${row.employeeId}`}
            onCheckedChange={(value) => {
              opts.onToggleSelect?.(row.employeeId, value === true);
            }}
          />
        </span>
      ),
    });
  }

  columns.push(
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
        const tariff = formatOperatorCurrentTariffLabel(row);
        return {
          primary: <TariffName name={tariff.title} muted={tariff.muted} />,
          secondary: tariff.subtitle ? (
            <span className={NARROW_TRUNCATE_CLASS} title={tariff.subtitle}>
              {tariff.subtitle}
            </span>
          ) : null,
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
  );

  if ((opts.paySchedule || opts.nextPayLoading) && !opts.hideNextPay) {
    columns.push({
      id: "nextPay",
      header: copy.columns.nextPay,
      kind: "text",
      headerClassName: "whitespace-nowrap",
      accessor: (row) => {
        if (opts.nextPayLoading) return <Skeleton className="h-4 w-20" />;
        const next = formatOperatorNextPay(opts.paySchedule?.get(row.employeeId));
        return (
          <span
            className={cn(next.muted && "text-muted-foreground")}
            data-testid={`operators-next-pay-${row.employeeId}`}
          >
            {next.text}
          </span>
        );
      },
    });
  }

  columns.push({
    id: "status",
    header: copy.columns.status,
    kind: "status",
    headerClassName: "whitespace-nowrap",
    className: "whitespace-nowrap",
    accessor: (row) => (
      <OperatorPaymentStatusBadge status={resolveOperatorDisplayStatus(row)} size="sm" />
    ),
  });

  if (opts.canAssign && opts.onRowAction) {
    columns.push({
      id: "actions",
      header: copy.columns.action,
      kind: "actions",
      headerClassName: "text-right whitespace-nowrap",
      className: "text-right whitespace-nowrap",
      accessor: (row) => {
        const action = resolveOperatorRowAction(row, {
          hadPriorAssignment:
            opts.priorAssignmentIds?.has(row.employeeId) ||
            Boolean(row.lastAssignment?.templateName),
          successorVersion:
            row.successorTemplateVersion ??
            (row.template ? opts.successorVersions?.get(row.template.id) : null) ??
            null,
          canEditBankData: opts.canEditBankData,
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

  if (!opts.isLoading) return columns;
  return columns.map((column) => ({
    ...column,
    headerClassName: cn(column.headerClassName, LOADING_WIDTH_CLASS[column.id]),
  }));
}

export function OperatorPaymentsTable({
  operators,
  isLoading,
  selectedEmployeeId,
  onSelect,
  paySchedule = null,
  nextPayLoading = false,
  hideNextPay = false,
  canAssign = false,
  canEditBankData = false,
  onRowAction,
  priorAssignmentIds,
  successorVersions,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
}: OperatorPaymentsTableProps) {
  const selectedCount = operators.filter((row) =>
    selectedIds?.has(row.employeeId),
  ).length;
  const headerChecked =
    selectedCount === 0
      ? false
      : selectedCount === operators.length || "indeterminate";

  const columns = buildColumns({
    paySchedule,
    nextPayLoading,
    hideNextPay,
    canAssign,
    canEditBankData,
    isLoading,
    onRowAction,
    priorAssignmentIds,
    successorVersions,
    selectedIds,
    onToggleSelect,
    onToggleSelectAll,
    headerChecked,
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
          row.employeeId === selectedEmployeeId || selectedIds?.has(row.employeeId)
            ? "bg-primary-50"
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
