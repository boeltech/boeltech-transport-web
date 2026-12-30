/**
 * ExpenseDimensionTableSection — gastos por dimensión (`EntityListTable`).
 *
 * Dimensión · Viajes · Total · Promedio/viaje + total. Un solo marco: la Card (lámina B5).
 * Empty = EmptyState de la sección (no duplicar).
 */

import { Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListSummaryRow,
} from "@shared/ui/table";
import { EmptyState } from "@shared/ui/feedback-states";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { MARGIN_ANALYSIS_DIMENSIONS } from "@features/finance/application";
import type { ExpensesByDimensionItem } from "@features/finance/domain";
import { financeCopy } from "../copy";
import { AnalysisDimensionToggle } from "./AnalysisDimensionToggle";
import { summaryPlain } from "./profitabilityCells";

/** Mismos botones y orden que en Margen. */
const DIMENSION_OPTIONS = MARGIN_ANALYSIS_DIMENSIONS.map((value) => ({
  value,
  label: financeCopy.expenses.filters.dimensionValues[value],
}));

type ExpenseDimension = "vehicle" | "driver" | "client" | "route";

interface ExpenseDimensionTableSectionProps {
  dimension: ExpenseDimension;
  onDimensionChange: (value: ExpenseDimension) => void;
  rows: ExpensesByDimensionItem[];
  isLoading?: boolean;
}

/** UUID v1–v5 shape; non-UUID keys (route labels, `unassigned`) stay plain text. */
const ENTITY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isEntityUuid(key: string): boolean {
  return ENTITY_UUID_RE.test(key);
}

type DrillTarget = {
  to: string;
  ariaLabel: string;
};

function drillTargetForRow(
  dimension: ExpenseDimension,
  item: ExpensesByDimensionItem,
): DrillTarget | null {
  if (!isEntityUuid(item.key)) return null;
  if (dimension === "vehicle") {
    return {
      to: `/vehicles/${item.key}`,
      ariaLabel: financeCopy.expenses.table.viewVehicle(item.label),
    };
  }
  if (dimension === "driver") {
    return {
      to: `/drivers/${item.key}`,
      ariaLabel: financeCopy.expenses.table.viewDriver(item.label),
    };
  }
  if (dimension === "client") {
    return {
      to: `/clients/${item.key}`,
      ariaLabel: financeCopy.expenses.table.viewClient(item.label),
    };
  }
  return null;
}

function buildColumns(
  dimension: ExpenseDimension,
  dimensionLabel: string,
): EntityListColumnDef<ExpensesByDimensionItem>[] {
  return [
    {
      id: "dimension",
      header: dimensionLabel,
      kind: "text",
      className: "font-medium lg:first:pl-6",
      headerClassName: "lg:first:pl-6",
      accessor: (item) => {
        const drill = drillTargetForRow(dimension, item);
        if (drill) {
          return (
            <Link
              to={drill.to}
              className="rounded-sm text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={drill.ariaLabel}
            >
              {item.label}
            </Link>
          );
        }
        return item.label;
      },
    },
    {
      id: "trips",
      header: financeCopy.expenses.table.dimensionTripCount,
      kind: "number",
      accessor: (item) => item.tripCount,
    },
    {
      id: "total",
      header: financeCopy.expenses.table.totalExpense,
      kind: "money",
      className: "font-semibold",
      accessor: (item) => item.totalExpenses,
    },
    {
      id: "avg",
      header: financeCopy.expenses.table.avgExpensePerTrip,
      kind: "money",
      className: "lg:pr-6",
      headerClassName: "lg:pr-6",
      accessor: (item) => item.avgExpensePerTrip,
    },
  ];
}

/** Un solo renglón ya es su total. */
function buildSummary(
  dimension: ExpenseDimension,
  rows: readonly ExpensesByDimensionItem[],
): EntityListSummaryRow | undefined {
  if (rows.length < 2) return undefined;
  const trips = rows.reduce((total, row) => total + row.tripCount, 0);
  const expenses = rows.reduce((total, row) => total + row.totalExpenses, 0);
  const copy = financeCopy.expenses.table;
  return {
    label: (
      <span className="whitespace-nowrap">
        {dimension === "vehicle" ? copy.totalFleet : copy.total}
      </span>
    ),
    cells: {
      trips: summaryPlain(trips.toLocaleString("es-MX")),
      total: expenses,
      avg: summaryPlain(
        trips > 0 ? formatMxCurrency(expenses / trips) : null,
      ),
    },
  };
}

export function ExpenseDimensionTableSection({
  dimension,
  onDimensionChange,
  rows,
  isLoading = false,
}: ExpenseDimensionTableSectionProps) {
  const copy = financeCopy.expenses;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-1 p-4 pb-3 lg:px-6 lg:pt-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>{copy.table.title}</CardTitle>
          <AnalysisDimensionToggle
            label={copy.filters.dimension}
            hideLabel
            value={dimension}
            options={DIMENSION_OPTIONS}
            onChange={onDimensionChange}
          />
        </div>
        <CardDescription className="text-xs">
          {copy.table.description}
        </CardDescription>
      </CardHeader>
      {isLoading ? (
        <CardContent className="space-y-2 border-t pt-4" aria-busy="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-full" />
          ))}
        </CardContent>
      ) : rows.length === 0 ? (
        <CardContent className="border-t">
          <EmptyState
            icon={<Receipt className="h-10 w-10 text-muted-foreground" />}
            title={copy.empty.title}
            description={copy.empty.description}
          />
        </CardContent>
      ) : (
        <EntityListTable
          framed={false}
          className="border-t [&_table]:proportional-nums [&_tfoot_tr]:bg-muted lg:[&_tfoot_td:first-child]:pl-6 lg:[&_tfoot_td:last-child]:pr-6"
          columns={buildColumns(dimension, copy.table.dimensionColumn[dimension])}
          rows={rows}
          getRowId={(row) => `${dimension}-${row.key}`}
          summaryRow={buildSummary(dimension, rows)}
        />
      )}
    </Card>
  );
}
