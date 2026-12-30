/** Columnas de Margen por ruta con costo por viaje (ADR-0116, lámina A4; A7 en angosto). */

import type { ReactNode } from "react";
import type {
  EntityListColumnDef,
  EntityListSummaryRow,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import type {
  ProfitabilityAggregateItem,
  ProfitabilityCostTotals,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { COST_SORT_FIELDS, missingCostReason } from "../utils/profitabilityCostView";
import {
  GroupName,
  MarginPct,
  MissingValue,
  PINNED_CELL,
  PINNED_HEAD,
  PINNED_WIDE,
  PinnedCell,
  SummaryLabel,
  headerClass,
  summaryMoney,
  summaryPlain,
} from "./profitabilityCells";

const copy = financeCopy.profitability.routeTable;

type RouteColumn = EntityListColumnDef<ProfitabilityAggregateItem>;

export function buildRouteCostColumns({
  narrow,
  renderExpandButton,
}: {
  narrow: boolean;
  renderExpandButton: (item: ProfitabilityAggregateItem) => ReactNode;
}): RouteColumn[] {
  const headerClassName = headerClass(narrow);

  const trips: RouteColumn = {
    id: "trips",
    header: copy.columns.trips,
    kind: "number",
    headerClassName,
    accessor: (item) => item.tripCount,
  };
  const revenuePerTrip: RouteColumn = {
    id: "revenuePerTrip",
    header: copy.columns.revenuePerTrip,
    kind: "money",
    headerClassName,
    accessor: (item) => item.perTrip?.revenue,
  };
  const costPerTrip: RouteColumn = {
    id: "costPerTrip",
    header: copy.columns.costPerTrip,
    kind: "money",
    headerClassName: cn(headerClassName, narrow && "min-w-36"),
    accessor: (item) => item.perTrip?.operationalCost,
  };
  const marginPerTrip: RouteColumn = {
    id: "marginPerTrip",
    header: copy.columns.marginPerTrip,
    kind: "money",
    sortable: true,
    sortField: COST_SORT_FIELDS.marginPerTrip,
    className: "font-semibold",
    headerClassName: cn(headerClassName, narrow && "min-w-36"),
    accessor: (item) =>
      narrow && !item.perTrip ? (
        <MissingValue reason={missingCostReason(item)} />
      ) : (
        item.perTrip?.operationalMargin
      ),
  };
  const margin: RouteColumn = {
    id: "margin",
    header: copy.columns.margin,
    kind: "money",
    sortable: true,
    sortField: COST_SORT_FIELDS.margin,
    headerClassName,
    accessor: (item) => item.blendedOperationalMargin,
  };
  const marginPct: RouteColumn = {
    id: "marginPct",
    header: copy.columns.marginPct,
    kind: "number",
    headerClassName,
    accessor: (item) => (
      <MarginPct
        margin={item.blendedOperationalMargin}
        revenue={item.totalRevenue}
      />
    ),
  };

  if (narrow) {
    return [
      {
        id: "route",
        header: copy.columns.route,
        kind: "status",
        className: cn(PINNED_CELL, PINNED_WIDE),
        headerClassName: cn(PINNED_HEAD, PINNED_WIDE),
        accessor: (item) => (
          <PinnedCell action={renderExpandButton(item)}>
            <GroupName name={item.label} trips={item.tripCount} />
          </PinnedCell>
        ),
      },
      marginPerTrip,
      costPerTrip,
      revenuePerTrip,
      margin,
      marginPct,
    ];
  }

  return [
    {
      id: "route",
      header: copy.columns.route,
      kind: "status",
      className: "first:pl-6",
      headerClassName: "first:pl-6",
      accessor: (item) => <GroupName name={item.label} />,
    },
    trips,
    revenuePerTrip,
    costPerTrip,
    marginPerTrip,
    margin,
    marginPct,
    {
      id: "expand",
      header: "",
      kind: "actions",
      accessor: renderExpandButton,
    },
  ];
}

/** Las columnas por viaje van con «—»: promediar rutas distintas no dice nada. */
export function buildRouteCostSummary(
  totals: ProfitabilityCostTotals,
  onlyFrequent: boolean,
  narrow: boolean,
): EntityListSummaryRow {
  return {
    label: (
      <SummaryLabel narrow={narrow} trips={totals.tripCount}>
        {onlyFrequent
          ? copy.frequentTotal(totals.groups)
          : financeCopy.profitability.groupCount.route(totals.groups)}
      </SummaryLabel>
    ),
    cells: {
      trips: summaryPlain(totals.tripCount.toLocaleString("es-MX")),
      revenuePerTrip: summaryPlain("—"),
      costPerTrip: summaryPlain("—"),
      marginPerTrip: summaryPlain("—"),
      margin: summaryPlain(summaryMoney(totals.blendedOperationalMargin)),
      marginPct: summaryPlain(
        <MarginPct
          margin={totals.blendedOperationalMargin}
          revenue={totals.totalRevenue}
        />,
      ),
    },
  };
}
