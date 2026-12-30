/**
 * Columnas de Margen por cliente y operador (lámina B4), y de cualquier agrupación
 * cuando el API no manda costo por km ni por viaje.
 */

import type { ReactNode } from "react";
import type {
  EntityListColumnDef,
  EntityListSummaryRow,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import type { MarginAnalysisDimension } from "@features/finance/application";
import type { ProfitabilityAggregateItem } from "@features/finance/domain";
import { financeCopy } from "../copy";
import {
  aggregateDisplayCost,
  aggregateDisplayMargin,
} from "../utils/operationalMarginDisplay";
import type { GroupSums } from "../utils/profitabilityCostView";
import {
  GroupName,
  MarginPct,
  PINNED_CELL,
  PINNED_HEAD,
  PINNED_WIDE,
  PinnedCell,
  SummaryLabel,
  headerClass,
  summaryMoney,
  summaryPlain,
} from "./profitabilityCells";

const copy = financeCopy.profitability;

type GroupColumn = EntityListColumnDef<ProfitabilityAggregateItem>;

export function buildGroupColumns({
  dimension,
  operational,
  narrow,
  renderExpandButton,
}: {
  dimension: MarginAnalysisDimension;
  operational: boolean;
  narrow: boolean;
  renderExpandButton: (item: ProfitabilityAggregateItem) => ReactNode;
}): GroupColumn[] {
  const headerClassName = headerClass(narrow);
  const header = copy.filters.dimensions[dimension];

  const trips: GroupColumn = {
    id: "trips",
    header: copy.aggregateTable.trips,
    kind: "number",
    headerClassName,
    accessor: (item) => item.tripCount,
  };
  const revenue: GroupColumn = {
    id: "revenue",
    header: copy.aggregateTable.revenue,
    kind: "money",
    headerClassName,
    accessor: (item) => item.totalRevenue,
  };
  const cost: GroupColumn = {
    id: "cost",
    header: operational
      ? copy.aggregateTable.operationalCost
      : copy.aggregateTable.actualTotal,
    kind: "money",
    headerClassName,
    accessor: (item) => aggregateDisplayCost(item, operational),
  };
  const margin: GroupColumn = {
    id: "margin",
    header: operational
      ? copy.aggregateTable.operationalMargin
      : copy.aggregateTable.margin,
    kind: "money",
    className: "font-semibold",
    headerClassName: cn(headerClassName, narrow && "min-w-36"),
    accessor: (item) => aggregateDisplayMargin(item, operational),
  };
  const marginPct: GroupColumn = {
    id: "marginPct",
    header: copy.aggregateTable.marginPct,
    kind: "number",
    headerClassName,
    accessor: (item) => (
      <MarginPct
        margin={aggregateDisplayMargin(item, operational)}
        revenue={item.totalRevenue}
      />
    ),
  };

  if (narrow) {
    return [
      {
        id: "label",
        header,
        kind: "status",
        className: cn(PINNED_CELL, PINNED_WIDE),
        headerClassName: cn(PINNED_HEAD, PINNED_WIDE),
        accessor: (item) => (
          <PinnedCell action={renderExpandButton(item)}>
            <GroupName name={item.label} trips={item.tripCount} />
          </PinnedCell>
        ),
      },
      margin,
      revenue,
      cost,
      marginPct,
    ];
  }

  return [
    {
      id: "label",
      header,
      kind: "status",
      className: "first:pl-6",
      headerClassName: "first:pl-6",
      accessor: (item) => <GroupName name={item.label} />,
    },
    trips,
    revenue,
    cost,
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

export function buildGroupSummary(
  sums: GroupSums,
  narrow: boolean,
): EntityListSummaryRow {
  return {
    label: (
      <SummaryLabel narrow={narrow} trips={sums.trips}>
        {copy.groupTable.total}
      </SummaryLabel>
    ),
    cells: {
      trips: summaryPlain(sums.trips.toLocaleString("es-MX")),
      revenue: summaryPlain(summaryMoney(sums.revenue)),
      cost: summaryPlain(summaryMoney(sums.cost)),
      margin: summaryMoney(sums.margin),
      marginPct: summaryPlain(
        <MarginPct margin={sums.margin} revenue={sums.revenue} />,
      ),
    },
  };
}
