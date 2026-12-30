/**
 * ProfitabilityMasterDetailTable — Margen por agrupación + fila abierta (`EntityListTable`).
 *
 * Por unidad y ruta, con costo por km o por viaje (ADR-0116), usa sus propias columnas;
 * cliente, operador y API sin esas cifras, `profitabilityGroupColumns`.
 * Recibe las filas ya filtradas y ordenadas (`profitabilityCostView`): son las del CSV.
 * Un solo marco: la Card. Empty = emptyState del host.
 */

import { useId, useMemo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AlertWithIcon } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import { Switch } from "@shared/ui/switch";
import {
  EntityListTable,
  TableCell,
  TableRow,
  type EntityListColumnDef,
  type EntityListSortState,
} from "@shared/ui/table";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { MarginAnalysisDimension } from "@features/finance/application";
import type {
  MarginBasis,
  ProfitabilityAggregateItem,
  ProfitabilityCostTotals,
  ProfitabilityScope,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { buildProfitabilityTripsFiltersForExpand } from "../utils/profitabilityExpandTripsFilters";
import { aggregateUsesOperationalBasis } from "../utils/operationalMarginDisplay";
import {
  COST_SORT_FIELDS,
  DEFAULT_COST_SORT,
  provisionalText,
  resolveCostView,
  sumGroups,
  type HiddenRoutes,
} from "../utils/profitabilityCostView";
import { showsMarginForScope } from "../utils/profitabilityScopeHelpers";
import { ProfitabilityExpandButton } from "./ProfitabilityExpandButton";
import { ProfitabilityGroupPanel } from "./ProfitabilityGroupPanel";
import {
  buildGroupColumns,
  buildGroupSummary,
} from "./profitabilityGroupColumns";
import {
  buildRouteCostColumns,
  buildRouteCostSummary,
} from "./profitabilityRouteColumns";
import {
  buildVehicleCostColumns,
  buildVehicleCostSummary,
} from "./profitabilityVehicleColumns";

/** Bajo este ancho la primera columna queda fija y la tabla se desplaza en su marco. */
const NARROW_QUERY = "(max-width: 1023px)";
/** Unidad, ruta y la fila abierta son más anchas: con el menú lateral no caben antes. */
const COST_NARROW_QUERY = "(max-width: 1279px)";

const LOADING_ROWS: ProfitabilityAggregateItem[] = Array.from(
  { length: 4 },
  (_, index) => ({
    key: `loading-${index}`,
    label: "",
    tripCount: 0,
    totalRevenue: 0,
    totalActual: 0,
    blendedMargin: 0,
    blendedMarginPct: null,
  }),
);

/** Selector del `<tfoot>` propio; el de una tabla en la fila abierta no se toca. */
const PINNED_TOTAL =
  "[&>div>table>tfoot>tr>td:first-child]:sticky [&>div>table>tfoot>tr>td:first-child]:left-0 [&>div>table>tfoot>tr>td:first-child]:z-10 [&>div>table>tfoot>tr>td:first-child]:bg-muted [&>div>table>tfoot>tr>td:first-child]:before:absolute [&>div>table>tfoot>tr>td:first-child]:before:inset-x-0 [&>div>table>tfoot>tr>td:first-child]:before:-top-px [&>div>table>tfoot>tr>td:first-child]:before:h-px [&>div>table>tfoot>tr>td:first-child]:before:bg-border [&>div>table>tfoot>tr>td:first-child]:after:absolute [&>div>table>tfoot>tr>td:first-child]:after:inset-y-0 [&>div>table>tfoot>tr>td:first-child]:after:right-0 [&>div>table>tfoot>tr>td:first-child]:after:w-px [&>div>table>tfoot>tr>td:first-child]:after:bg-border lg:[&>div>table>tfoot>tr>td:first-child]:pl-6";

const ACTIVE_SORT =
  "[&_th[aria-sort=ascending]]:text-foreground [&_th[aria-sort=descending]]:text-foreground";

export interface FrequentRoutesFilter {
  enabled: boolean;
  minTrips: number;
  /** Lo que queda fuera con el filtro encendido. */
  hidden: HiddenRoutes | null;
  onChange: (enabled: boolean) => void;
}

interface ProfitabilityMasterDetailTableProps {
  scope: ProfitabilityScope;
  dimension: MarginAnalysisDimension;
  /** Periodo de la tabla y de los viajes al abrir un grupo (días civiles CDMX). */
  from?: string;
  to?: string;
  /** Al abrir un grupo, solo sus viajes con pérdida. */
  lossOnly?: boolean;
  /** Filas visibles, en el orden de pantalla. */
  aggregate: ProfitabilityAggregateItem[] | undefined;
  aggregateLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  /** Base informada por el API; sin ella se deduce de los campos. */
  marginBasis?: MarginBasis;
  /** El API manda costo por km y por viaje (bandera encendida); sin él, columnas de siempre. */
  costAnalysis?: boolean;
  /** Total de las filas visibles. */
  totals?: ProfitabilityCostTotals | null;
  /** Viajes que aún pueden cambiar el costo, de todo el periodo. */
  pending?: ProfitabilityCostTotals["pending"];
  sort?: EntityListSortState;
  onSortChange?: (next: EntityListSortState) => void;
  /** Interruptor «Solo frecuentes»; ausente si no aplica. */
  frequentRoutes?: FrequentRoutesFilter;
  /** «Cifras actualizadas: …», al final del pie. */
  refreshedAtLabel?: string;
  /** Aviso bajo la tabla: costo de viajes sin completar, si las columnas lo incluyen. */
  unrealizedCostNote?: string;
  missingCommissionNote?: string;
  /** Estado vacío del periodo (lo arma la vista, que conoce periodo y alcance). */
  emptyState: ReactNode;
  expandedKey: string | null;
  onExpandedKeyChange: (key: string | null) => void;
  queriesEnabled?: boolean;
}

/** Mismas columnas y encabezados con barras: la forma de la tabla no espera a los datos. */
function toLoadingColumns(
  columns: readonly EntityListColumnDef<ProfitabilityAggregateItem>[],
  narrow: boolean,
): EntityListColumnDef<ProfitabilityAggregateItem>[] {
  return columns.map((column, index) => ({
    ...column,
    accessor: () => {
      if (column.kind === "actions") return null;
      const isFirst = index === 0;
      const isDouble = column.id === "unit" || column.id === "km" || (isFirst && narrow);
      return (
        <div
          className={cn(
            "flex flex-col gap-1.5",
            isFirst ? "items-start" : "items-end",
            isFirst && narrow && "pl-11",
          )}
        >
          <Skeleton
            className={cn("h-3.5", column.id === "trips" ? "w-5" : isFirst ? "w-16" : "w-20")}
          />
          {isDouble ? <Skeleton className="h-3 w-24" /> : null}
        </div>
      );
    },
  }));
}

function FrequentRoutesSwitch({ filter }: { filter: FrequentRoutesFilter }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-2 lg:min-h-0">
      <Switch id={id} checked={filter.enabled} onCheckedChange={filter.onChange} />
      <Label htmlFor={id} className="cursor-pointer text-sm">
        {financeCopy.profitability.routeTable.onlyFrequent(filter.minTrips)}
      </Label>
    </div>
  );
}

export function ProfitabilityMasterDetailTable({
  scope,
  dimension,
  from,
  to,
  lossOnly = false,
  aggregate,
  aggregateLoading,
  isError = false,
  onRetry,
  marginBasis,
  costAnalysis,
  totals,
  pending,
  sort = DEFAULT_COST_SORT,
  onSortChange,
  frequentRoutes,
  refreshedAtLabel,
  unrealizedCostNote,
  missingCommissionNote,
  emptyState,
  expandedKey,
  onExpandedKeyChange,
  queriesEnabled = true,
}: ProfitabilityMasterDetailTableProps) {
  const copy = financeCopy.profitability;
  const location = useLocation();
  // Sin respuesta aún no se sabe la base: se dibuja la forma actual de la tabla.
  const isPending = aggregateLoading || (isError && !aggregate);
  const operational =
    isPending || aggregateUsesOperationalBasis(aggregate, marginBasis);
  const costView = resolveCostView(dimension, scope, costAnalysis ?? isPending);
  // Unidad y ruta sin cifras de costo (API anterior, bandera apagada) quedan como antes.
  const marginView =
    costView != null ||
    (operational &&
      showsMarginForScope(scope) &&
      (dimension === "client" || dimension === "driver"));
  const isNarrow = useMediaQuery(NARROW_QUERY);
  const isCostNarrow = useMediaQuery(COST_NARROW_QUERY);
  const narrow = costView ? isCostNarrow : isNarrow;

  const expandContext = useMemo(
    () => ({ scope, from, to, lossOnly, operational }),
    [from, lossOnly, operational, scope, to],
  );
  const expandedFilters = useMemo(() => {
    if (!expandedKey) return null;
    return buildProfitabilityTripsFiltersForExpand(
      dimension,
      expandedKey,
      expandContext,
    );
  }, [dimension, expandContext, expandedKey]);

  const items = aggregate ?? [];
  const showEmpty = !aggregateLoading && items.length === 0;

  const toggleRow = (key: string) => {
    onExpandedKeyChange(expandedKey === key ? null : key);
  };

  const canExpand = (key: string) =>
    Boolean(
      buildProfitabilityTripsFiltersForExpand(dimension, key, expandContext),
    );

  const groupName = (item: ProfitabilityAggregateItem) =>
    costView === "vehicle" ? (item.vehicle?.unitNumber ?? item.label) : item.label;

  const renderExpandButton = (item: ProfitabilityAggregateItem) => {
    if (!canExpand(item.key)) return null;
    const isExpanded = expandedKey === item.key;
    const labels = costView ? copy.vehicleTable : copy.masterDetail;
    return (
      <ProfitabilityExpandButton
        expanded={isExpanded}
        label={(isExpanded ? labels.collapseRow : labels.expandRow)(groupName(item))}
        onToggle={() => toggleRow(item.key)}
      />
    );
  };

  const columns =
    costView === "vehicle"
      ? buildVehicleCostColumns({
          narrow,
          returnTo: `${location.pathname}${location.search}`,
          renderExpandButton,
        })
      : costView === "route"
        ? buildRouteCostColumns({ narrow, renderExpandButton })
        : buildGroupColumns({
            dimension,
            operational,
            narrow,
            renderExpandButton,
          });

  const summaryRow = costView
    ? totals
      ? costView === "vehicle"
        ? buildVehicleCostSummary(totals, narrow)
        : buildRouteCostSummary(totals, Boolean(frequentRoutes?.enabled), narrow)
      : undefined
    : marginView
      ? buildGroupSummary(sumGroups(items, true), narrow)
      : undefined;

  const header = marginView
    ? {
        title: copy.groupTable.titles[dimension],
        notes:
          costView === "vehicle"
            ? [copy.vehicleTable.costNote, copy.vehicleTable.basisNote]
            : costView === "route"
              ? [copy.routeTable.costNote]
              : [copy.groupTable.costNote],
      }
    : { title: copy.aggregateTable.title, notes: [copy.aggregateTable.description] };

  const provisional = costView && !isPending ? provisionalText(pending) : null;

  const hidden = frequentRoutes?.enabled ? frequentRoutes.hidden : null;
  const hiddenNote = hidden
    ? hidden.onlyRoutes
      ? copy.routeTable.hiddenRoutes(
          hidden.groups,
          frequentRoutes!.minTrips,
          hidden.trips,
          formatMxCurrency(hidden.margin),
        )
      : copy.routeTable.hiddenGroups(
          hidden.groups,
          hidden.trips,
          formatMxCurrency(hidden.margin),
        )
    : null;
  const footerLine = [
    // Con «Solo frecuentes» el conteo ya está en el total.
    marginView && !frequentRoutes?.enabled
      ? copy.groupCount[dimension](items.length)
      : null,
    // Con cobertura baja la cifra engaña: esas unidades van al final aunque cuesten menos.
    costView === "vehicle" &&
    sort.field === COST_SORT_FIELDS.costPerKm &&
    items.some((item) => item.km?.lowCoverage)
      ? copy.vehicleTable.lowCoverageLast
      : null,
    copy.dateBasis,
    refreshedAtLabel,
  ]
    .filter(Boolean)
    .join(" · ");
  const footerNotes = [
    hiddenNote,
    // Con costo por km o por viaje solo se ve costo de completados, y lo que
    // falta por liquidar lo dice «Provisional».
    costView ? null : unrealizedCostNote,
    costView ? null : missingCommissionNote,
  ].filter(Boolean);

  return (
    <Card className="isolate overflow-hidden">
      <CardHeader className="space-y-1 p-4 pb-3 lg:px-6 lg:pt-5">
        <div className="flex flex-col gap-x-4 gap-y-1 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>{header.title}</CardTitle>
          {frequentRoutes && !isError ? (
            <FrequentRoutesSwitch filter={frequentRoutes} />
          ) : null}
        </div>
        {isError ? null : (
          <CardDescription className="text-xs">
            {header.notes.map((note) => (
              <span key={note} className="block">
                {note}
              </span>
            ))}
          </CardDescription>
        )}
        {provisional && !isError ? (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
            <Badge variant="warning" tone="soft">
              {copy.vehicleTable.provisional}
            </Badge>
            <p>{provisional}</p>
          </div>
        ) : null}
      </CardHeader>
      {isError ? (
        <CardContent className="space-y-3 px-4 pb-6 lg:px-6">
          <AlertWithIcon variant="destructive">
            <p className="font-medium">{copy.error.title}</p>
            <p>{copy.error.description}</p>
          </AlertWithIcon>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 sm:h-8"
            onClick={onRetry}
          >
            {copy.error.retry}
          </Button>
        </CardContent>
      ) : showEmpty ? (
        <CardContent className="border-t">{emptyState}</CardContent>
      ) : (
        // `@container`: la fila abierta mide lo que se ve, no el ancho de la tabla.
        <div
          className="@container border-t"
          aria-busy={aggregateLoading || undefined}
        >
          <EntityListTable
            framed={false}
            className={cn(
              ACTIVE_SORT,
              "[&>div>table>tfoot>tr]:bg-muted",
              narrow
                ? PINNED_TOTAL
                : "[&>div>table>tfoot>tr>td:first-child]:pl-6",
            )}
            columns={
              aggregateLoading ? toLoadingColumns(columns, narrow) : columns
            }
            rows={aggregateLoading ? LOADING_ROWS : items}
            getRowId={(item) => item.key}
            getRowClassName={(item) =>
              cn(
                "group/row",
                !aggregateLoading && canExpand(item.key) && "cursor-pointer",
                expandedKey === item.key && "is-open border-b-0 bg-background",
              )
            }
            onRowActivate={
              aggregateLoading
                ? undefined
                : (item) => {
                    if (canExpand(item.key)) toggleRow(item.key);
                  }
            }
            sort={costView ? sort : null}
            onSortChange={onSortChange}
            summaryRow={aggregateLoading ? undefined : summaryRow}
            renderAfterRow={(item) => {
              if (expandedKey !== item.key || !expandedFilters) return null;
              return (
                <TableRow className="bg-background hover:bg-background">
                  <TableCell colSpan={columns.length} className="p-0 first:pl-0">
                    <div className="sticky left-0 w-[100cqw]">
                      <ProfitabilityGroupPanel
                        item={item}
                        name={groupName(item)}
                        dimension={dimension}
                        costView={costView}
                        filters={expandedFilters}
                        scope={scope}
                        lossOnly={lossOnly}
                        compact={isCostNarrow}
                        queriesEnabled={queriesEnabled}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            }}
          />
        </div>
      )}
      {isPending || isError || showEmpty ? null : (
        <div className="flex flex-col gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-6">
          <div className="space-y-1">
            {footerNotes.map((note) => (
              <p key={note}>{note}</p>
            ))}
            <p>{footerLine}</p>
          </div>
          {hiddenNote ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 text-foreground sm:h-8"
              onClick={() => frequentRoutes?.onChange(false)}
            >
              {copy.routeTable.showAll}
            </Button>
          ) : null}
        </div>
      )}
    </Card>
  );
}
