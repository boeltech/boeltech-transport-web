/* eslint-disable react-refresh/only-export-components */
/**
 * Columnas de Margen por unidad con costo por km (ADR-0116, lámina A1; A7 en angosto).
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@shared/ui/badge";
import type {
  EntityListColumnDef,
  EntityListSummaryRow,
} from "@shared/ui/table";
import {
  VEHICLE_TYPE_LABELS,
  type VehicleTypeValue,
} from "@shared/constants/vehicleTypes";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type {
  CostKmBlock,
  ProfitabilityAggregateItem,
  ProfitabilityCostTotals,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { tripCountLabel } from "../utils/profitabilityScopeHelpers";
import {
  COST_SORT_FIELDS,
  coverageText,
  formatKm,
  missingCostReason,
} from "../utils/profitabilityCostView";
import {
  MarginPct,
  MissingValue,
  PINNED_CELL,
  PINNED_HEAD,
  PinnedCell,
  SummaryLabel,
  headerClass,
  summaryMoney,
  summaryPlain,
} from "./profitabilityCells";

const copy = financeCopy.profitability.vehicleTable;

function LowCoverageBadge() {
  return (
    <Badge variant="warning" tone="soft">
      {copy.lowCoverage}
    </Badge>
  );
}

function KmValue({
  km,
  coverage,
}: {
  km: CostKmBlock | null | undefined;
  coverage: string | null;
}) {
  return (
    <div className="flex min-w-40 flex-col items-end">
      {km?.totalKm == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span>{formatKm(km.totalKm)}</span>
      )}
      {coverage ? (
        <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 font-sans text-xs text-muted-foreground">
          {km?.lowCoverage ? <LowCoverageBadge /> : null}
          <span className="whitespace-normal text-balance text-right">
            {coverage}
          </span>
        </span>
      ) : null}
    </div>
  );
}

/** En angosto la columna Km queda fuera de vista: el aviso va junto a la cifra. */
function CostWithCoverage({
  cost,
  showBadge,
}: {
  cost: ReactNode;
  showBadge: boolean;
}) {
  if (!showBadge) return <>{cost}</>;
  return (
    <div className="flex flex-col items-end gap-1">
      {cost}
      <span className="font-sans">
        <LowCoverageBadge />
      </span>
    </div>
  );
}

function vehicleTypeLabel(type: string | null | undefined): string | null {
  if (!type) return null;
  return VEHICLE_TYPE_LABELS[type as VehicleTypeValue] ?? type;
}

function UnitCell({
  item,
  returnTo,
  showTrips,
}: {
  item: ProfitabilityAggregateItem;
  returnTo: string;
  showTrips: boolean;
}) {
  const type = vehicleTypeLabel(item.vehicle?.type);
  return (
    <div className="min-w-0">
      {item.vehicle ? (
        <Link
          to={`/vehicles/${item.key}`}
          state={{ from: returnTo }}
          className="rounded-sm font-medium proportional-nums text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {item.vehicle.unitNumber}
        </Link>
      ) : (
        <span className="font-medium">{item.label}</span>
      )}
      {type ? <p className="text-xs text-muted-foreground">{type}</p> : null}
      {showTrips ? (
        <p className="text-xs text-muted-foreground">
          {tripCountLabel(item.tripCount)}
        </p>
      ) : null}
    </div>
  );
}

export function buildVehicleCostColumns({
  narrow,
  returnTo,
  renderExpandButton,
}: {
  /** Orden de la lámina A7: cifra protagonista junto a la unidad y viajes en ella. */
  narrow: boolean;
  /** Regreso desde la ficha de la unidad. */
  returnTo: string;
  renderExpandButton: (item: ProfitabilityAggregateItem) => ReactNode;
}): EntityListColumnDef<ProfitabilityAggregateItem>[] {
  const headerClassName = headerClass(narrow);

  const trips: EntityListColumnDef<ProfitabilityAggregateItem> = {
    id: "trips",
    header: copy.columns.trips,
    kind: "number",
    headerClassName,
    accessor: (item) => item.tripCount,
  };
  const km: EntityListColumnDef<ProfitabilityAggregateItem> = {
    id: "km",
    header: copy.columns.km,
    kind: "number",
    headerClassName,
    accessor: (item) => (
      <KmValue
        km={item.km}
        coverage={item.km ? coverageText(item.km, item.exclusions) : null}
      />
    ),
  };
  const revenuePerKm: EntityListColumnDef<ProfitabilityAggregateItem> = {
    id: "revenuePerKm",
    header: copy.columns.revenuePerKm,
    kind: "money",
    headerClassName,
    accessor: (item) => item.perKm?.revenue,
  };
  const costPerKm: EntityListColumnDef<ProfitabilityAggregateItem> = {
    id: "costPerKm",
    header: copy.columns.costPerKm,
    kind: "money",
    sortable: true,
    sortField: COST_SORT_FIELDS.costPerKm,
    className: "font-semibold",
    headerClassName: cn(headerClassName, narrow && "min-w-36"),
    accessor: (item) => {
      if (!narrow) return item.perKm?.operationalCost;
      if (!item.perKm) return <MissingValue reason={missingCostReason(item)} />;
      return (
        <CostWithCoverage
          cost={formatMxCurrency(item.perKm.operationalCost)}
          showBadge={Boolean(item.km?.lowCoverage)}
        />
      );
    },
  };
  const margin: EntityListColumnDef<ProfitabilityAggregateItem> = {
    id: "margin",
    header: copy.columns.margin,
    kind: "money",
    sortable: true,
    sortField: COST_SORT_FIELDS.margin,
    headerClassName,
    accessor: (item) => item.blendedOperationalMargin,
  };
  const marginPct: EntityListColumnDef<ProfitabilityAggregateItem> = {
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
        id: "unit",
        header: copy.columns.unit,
        kind: "status",
        className: PINNED_CELL,
        headerClassName: PINNED_HEAD,
        accessor: (item) => (
          <PinnedCell action={renderExpandButton(item)}>
            <UnitCell item={item} returnTo={returnTo} showTrips />
          </PinnedCell>
        ),
      },
      costPerKm,
      revenuePerKm,
      km,
      margin,
      marginPct,
    ];
  }

  return [
    {
      id: "unit",
      header: copy.columns.unit,
      kind: "status",
      className: "first:pl-6",
      headerClassName: "first:pl-6",
      accessor: (item) => (
        <UnitCell item={item} returnTo={returnTo} showTrips={false} />
      ),
    },
    trips,
    km,
    revenuePerKm,
    costPerKm,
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

/** «Total de la flota»: solo el costo por km va en semibold, como en las filas. */
export function buildVehicleCostSummary(
  totals: ProfitabilityCostTotals,
  narrow: boolean,
): EntityListSummaryRow {
  return {
    label: (
      <SummaryLabel narrow={narrow} trips={totals.tripCount}>
        {copy.total}
      </SummaryLabel>
    ),
    cells: {
      trips: summaryPlain(totals.tripCount.toLocaleString("es-MX")),
      km: summaryPlain(
        <KmValue
          km={totals.km}
          coverage={
            totals.km
              ? copy.coverage(totals.km.tripsCounted, totals.km.tripsTotal)
              : null
          }
        />,
      ),
      revenuePerKm: summaryPlain(summaryMoney(totals.perKm?.revenue)),
      costPerKm: (
        <CostWithCoverage
          cost={summaryMoney(totals.perKm?.operationalCost)}
          showBadge={narrow && totals.perKm != null && Boolean(totals.km?.lowCoverage)}
        />
      ),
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
