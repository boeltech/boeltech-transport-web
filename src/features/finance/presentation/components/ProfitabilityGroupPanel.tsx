/**
 * Fila abierta de Margen (ADR-0116; láminas A3, A5, A6 y A7): cuánto deja, en qué se
 * va el costo, qué viajes no cuentan y sus viajes. Cliente y Operador: solo viajes.
 */

import { useLocation } from "react-router-dom";
import { EntityListTable, type EntityListColumnDef } from "@shared/ui/table";
import { Progress } from "@shared/ui/progress";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { MarginAnalysisDimension } from "@features/finance/application";
import type {
  CostBreakdownItem,
  CostTotals,
  CostTripRef,
  ProfitabilityAggregateItem,
  ProfitabilityScope,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import {
  coverageText,
  formatKm,
  formatPct1,
  type ProfitabilityCostView,
} from "../utils/profitabilityCostView";
import { tripCountLabel } from "../utils/profitabilityScopeHelpers";
import { ProfitabilityTripsSection } from "./ProfitabilityTripsSection";
import { summaryMoney } from "./profitabilityCells";
import { PANEL_TABLE, PanelList, PanelListItem } from "./profitabilityPanelParts";
import { TripCodeLink } from "./profitabilityTripColumns";

const copy = financeCopy.profitability.groupPanel;

// ---------------------------------------------------------------------------
// Ingreso − costo = margen
// ---------------------------------------------------------------------------

interface EquationTerm {
  operator: "" | "−" | "=";
  label: string;
  amount: number;
  note?: string;
}

function buildEquation(
  item: ProfitabilityAggregateItem,
  view: ProfitabilityCostView,
): EquationTerm[] | null {
  if (view === "route") {
    const { perTrip } = item;
    if (!perTrip) return null;
    const note = copy.averageOf(perTrip.tripsCounted);
    return [
      { operator: "", label: copy.revenuePerTrip, amount: perTrip.revenue, note },
      { operator: "−", label: copy.costPerTrip, amount: perTrip.operationalCost, note },
      { operator: "=", label: copy.marginPerTrip, amount: perTrip.operationalMargin, note },
    ];
  }
  const { completed, perKm } = item;
  if (!completed || completed.trips === 0) return null;
  const note = (amount: number | undefined) =>
    amount == null ? undefined : copy.perKm(formatMxCurrency(amount));
  return [
    { operator: "", label: copy.revenue, amount: completed.revenue, note: note(perKm?.revenue) },
    {
      operator: "−",
      label: copy.cost,
      amount: completed.operationalCost,
      note: note(perKm?.operationalCost),
    },
    {
      operator: "=",
      label: copy.margin,
      amount: completed.operationalMargin,
      note: note(perKm?.operationalMargin),
    },
  ];
}

function CostEquation({
  terms,
  compact,
}: {
  terms: readonly EquationTerm[];
  compact: boolean;
}) {
  if (compact) {
    return (
      <dl className="divide-y text-sm">
        {terms.map((term) => {
          const total = term.operator === "=";
          return (
            <div
              key={term.label}
              className="flex items-center justify-between gap-3 py-2"
            >
              <dt>
                <span className={cn(total && "font-semibold")}>
                  {term.operator ? `${term.operator} ` : ""}
                  {term.label}
                </span>
                {term.note ? (
                  <span className="block text-xs text-muted-foreground">
                    {term.note}
                  </span>
                ) : null}
              </dt>
              <dd
                className={cn("font-mono tabular-nums", total && "font-semibold")}
              >
                {summaryMoney(term.amount)}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  }
  return (
    <dl className="flex flex-wrap items-start gap-x-6 gap-y-3">
      {terms.map((term) => (
        <div key={term.label} className="flex items-center gap-6">
          {term.operator ? (
            <span aria-hidden className="font-mono text-muted-foreground">
              {term.operator}
            </span>
          ) : null}
          <div>
            <dt className="text-xs text-muted-foreground">{term.label}</dt>
            <dd
              className={cn(
                "font-mono text-base tabular-nums",
                term.operator === "=" && "font-semibold",
              )}
            >
              {summaryMoney(term.amount)}
            </dd>
            {term.note ? (
              <dd className="text-xs text-muted-foreground">{term.note}</dd>
            ) : null}
          </div>
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------------------
// Viajes que no cuentan
// ---------------------------------------------------------------------------

interface ExclusionRow extends CostTotals {
  id: string;
  label: string;
  trips: number;
  km: number | null;
  sample: readonly CostTripRef[];
}

function buildExclusionRows(
  item: ProfitabilityAggregateItem,
  view: ProfitabilityCostView,
): ExclusionRow[] {
  const exclusions = item.exclusions ?? [];
  const excluded = exclusions.map((exclusion) => ({
    ...exclusion,
    id: exclusion.reason,
    label: financeCopy.profitability.exclusionReasons[exclusion.reason],
    km: null,
  }));
  const { completed, km } = item;
  if (!completed) return excluded;
  const less = (pick: (row: CostTotals & { trips: number }) => number) =>
    Math.round(
      (pick(completed) -
        exclusions.reduce((total, row) => total + pick(row), 0)) *
        100,
    ) / 100;
  const counted: ExclusionRow =
    view === "vehicle" && km
      ? {
          id: "counted",
          label: copy.exclusions.countedKm,
          trips: km.tripsCounted,
          km: km.totalKm,
          revenue: km.revenue,
          operationalCost: km.operationalCost,
          operationalMargin: km.operationalMargin,
          sample: [],
        }
      : {
          id: "counted",
          label: copy.exclusions.countedTrip,
          trips: less((row) => row.trips),
          km: null,
          revenue: less((row) => row.revenue),
          operationalCost: less((row) => row.operationalCost),
          operationalMargin: less((row) => row.operationalMargin),
          sample: [],
        };
  return counted.trips > 0 ? [counted, ...excluded] : excluded;
}

function ExclusionLabel({
  row,
  returnTo,
}: {
  row: ExclusionRow;
  returnTo: string;
}) {
  const more = row.trips - row.sample.length;
  return (
    <div>
      {row.label}
      {row.sample.length > 0 ? (
        <span className="flex flex-wrap gap-x-3 text-muted-foreground">
          {row.sample.map((trip) => (
            <TripCodeLink key={trip.tripId} {...trip} returnTo={returnTo} />
          ))}
          {more > 0 ? (
            <span className="text-xs">{copy.exclusions.more(more)}</span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

function ExclusionsSection({
  item,
  view,
  name,
  compact,
}: {
  item: ProfitabilityAggregateItem;
  view: ProfitabilityCostView;
  name: string;
  compact: boolean;
}) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const { completed } = item;
  if (!completed || !item.exclusions?.length) return null;

  const isUnit = view === "vehicle";
  const excluded = item.exclusions.reduce((total, row) => total + row.trips, 0);
  const counted = completed.trips - excluded;
  const rows = buildExclusionRows(item, view);
  const totalLabel = isUnit ? copy.exclusions.totalUnit : copy.exclusions.totalRoute;
  const title = isUnit
    ? copy.exclusions.summaryKm(counted, completed.trips)
    : copy.exclusions.summaryTrip(counted, completed.trips);

  if (compact) {
    const lines = (row: CostTotals & { trips: number; km?: number | null }) => [
      [
        tripCountLabel(row.trips),
        row.km == null ? null : copy.trips.kmValue(formatKm(row.km)),
      ]
        .filter(Boolean)
        .join(" · "),
      [
        copy.trips.revenueLine(formatMxCurrency(row.revenue)),
        copy.trips.costLine(formatMxCurrency(row.operationalCost)),
      ].join(" · "),
    ];
    return (
      <section>
        <h4 className="text-sm font-semibold">{title}</h4>
        <PanelList>
          {rows.map((row) => (
            <PanelListItem
              key={row.id}
              title={<ExclusionLabel row={row} returnTo={returnTo} />}
              amount={row.operationalMargin}
              lines={lines(row)}
            />
          ))}
          <PanelListItem
            strong
            title={totalLabel}
            amount={completed.operationalMargin}
            lines={lines(completed)}
          />
        </PanelList>
      </section>
    );
  }

  const columns: EntityListColumnDef<ExclusionRow>[] = [
    {
      id: "label",
      header: isUnit ? copy.trips.title(name) : copy.trips.titleRoute,
      kind: "status",
      accessor: (row) => <ExclusionLabel row={row} returnTo={returnTo} />,
    },
    {
      id: "trips",
      header: copy.exclusions.trips,
      kind: "number",
      accessor: (row) => row.trips,
    },
    ...(isUnit
      ? [
          {
            id: "km",
            header: copy.exclusions.km,
            kind: "number" as const,
            accessor: (row: ExclusionRow) => row.km,
          },
        ]
      : []),
    { id: "revenue", header: copy.revenue, kind: "money", accessor: (row) => row.revenue },
    { id: "cost", header: copy.cost, kind: "money", accessor: (row) => row.operationalCost },
    { id: "margin", header: copy.margin, kind: "money", accessor: (row) => row.operationalMargin },
  ];
  return (
    <section>
      <h4 className="text-sm font-semibold">{title}</h4>
      <EntityListTable
        framed={false}
        density="compact"
        className={PANEL_TABLE}
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        aria-label={title}
        summaryRow={{
          label: totalLabel,
          cells: {
            trips: completed.trips,
            revenue: completed.revenue,
            cost: completed.operationalCost,
            margin: completed.operationalMargin,
          },
        }}
      />
    </section>
  );
}

// ---------------------------------------------------------------------------
// En qué se va el costo
// ---------------------------------------------------------------------------

function ShareBar({ pct, wide }: { pct: number; wide: boolean }) {
  return (
    <span className="flex items-center justify-end gap-4">
      <Progress
        value={pct}
        aria-hidden
        className={cn("h-1.5 bg-primary/15", wide ? "w-44" : "w-20")}
      />
      <span className="w-12">{formatPct1(pct)}</span>
    </span>
  );
}

function BreakdownSection({
  item,
  view,
  compact,
}: {
  item: ProfitabilityAggregateItem;
  view: ProfitabilityCostView;
  compact: boolean;
}) {
  const breakdown = item.costBreakdown ?? [];
  if (breakdown.length === 0) return null;
  const isUnit = view === "vehicle";
  const labels = copy.breakdown;
  const perUnitTotal = isUnit
    ? item.perKm?.operationalCost
    : item.perTrip?.operationalCost;
  const share = (row: CostBreakdownItem) => (
    <span className="block whitespace-nowrap font-sans text-xs font-normal text-muted-foreground">
      {labels.shareOfCost(formatPct1(row.pct) ?? "")}
    </span>
  );

  const columns: EntityListColumnDef<CostBreakdownItem>[] = [
    {
      id: "concept",
      header: labels.concept,
      kind: "status",
      accessor: (row) => labels.categories[row.category],
    },
    {
      id: "perUnit",
      header: isUnit ? labels.perKm : labels.perTrip,
      kind: "money",
      accessor: (row) =>
        compact && !isUnit ? (
          <>
            {formatMxCurrency(row.perUnit)}
            {share(row)}
          </>
        ) : (
          row.perUnit
        ),
    },
  ];
  if (isUnit) {
    columns.push({
      id: "total",
      header: labels.total,
      kind: "money",
      accessor: (row) =>
        compact ? (
          <>
            {formatMxCurrency(row.total)}
            {share(row)}
          </>
        ) : (
          row.total
        ),
    });
  }
  if (!compact) {
    columns.push({
      id: "share",
      header: labels.share,
      kind: "number",
      accessor: (row) => <ShareBar pct={row.pct} wide={isUnit} />,
    });
  }

  return (
    <section>
      <h4 className="text-sm font-semibold">{labels.title}</h4>
      <EntityListTable
        framed={false}
        density="compact"
        className={PANEL_TABLE}
        columns={columns}
        rows={breakdown}
        getRowId={(row) => row.category}
        aria-label={labels.title}
        summaryRow={{
          label: copy.cost,
          cells: {
            perUnit: perUnitTotal,
            total: item.km?.operationalCost,
            share: "100.0%",
          },
        }}
      />
      <p className="pt-2 text-xs text-muted-foreground">{labels.note}</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cuánto cuesta normalmente (ruta)
// ---------------------------------------------------------------------------

function TypicalCostSection({ item }: { item: ProfitabilityAggregateItem }) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const { perTrip, km, perKm, route } = item;
  if (!perTrip) return null;
  const labels = copy.typical;
  const isSingleRoute =
    route?.kind === "municipality" || route?.kind === "address";
  const trip = (ref: CostTripRef) => (
    <TripCodeLink
      tripId={ref.tripId}
      tripCode={ref.tripCode}
      returnTo={returnTo}
    />
  );
  const rows = [
    {
      label: labels.typicalCost,
      value: summaryMoney(perTrip.typicalCost),
      strong: true,
      detail:
        perTrip.typicalCost != null
          ? null
          : isSingleRoute
            ? labels.needsTrips
            : labels.mixedRoutes,
    },
    ...(perTrip.mostExpensive
      ? [
          {
            label: labels.mostExpensive,
            value: formatMxCurrency(perTrip.mostExpensive.operationalCost),
            detail: trip(perTrip.mostExpensive),
          },
        ]
      : []),
    ...(perTrip.cheapest
      ? [
          {
            label: labels.cheapest,
            value: formatMxCurrency(perTrip.cheapest.operationalCost),
            detail: trip(perTrip.cheapest),
          },
        ]
      : []),
    { label: labels.costPerKm, value: summaryMoney(perKm?.operationalCost) },
    {
      label: labels.avgKm,
      value: km?.avgKm == null ? "—" : formatKm(km.avgKm),
      detail: km ? coverageText(km) : null,
    },
  ];
  return (
    <section>
      <h4 className="text-sm font-semibold">{labels.title}</h4>
      <dl className="divide-y text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex min-h-9 items-center justify-between gap-3 py-2"
          >
            <dt>
              {row.label}
              {"detail" in row && row.detail ? (
                <span className="block text-xs text-muted-foreground">
                  {row.detail}
                </span>
              ) : null}
            </dt>
            <dd
              className={cn(
                "shrink-0 font-mono tabular-nums",
                "strong" in row && row.strong && "font-semibold",
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

export function ProfitabilityGroupPanel({
  item,
  name,
  dimension,
  costView,
  filters,
  scope,
  lossOnly,
  compact,
  queriesEnabled,
}: {
  item: ProfitabilityAggregateItem;
  name: string;
  dimension: MarginAnalysisDimension;
  /** Sin cifras por km ni por viaje solo se ven los viajes. */
  costView: ProfitabilityCostView | null;
  filters: ProfitabilityTripsFilters;
  scope: ProfitabilityScope;
  lossOnly: boolean;
  /** Renglones en lugar de tablas anchas (lámina A7). */
  compact: boolean;
  queriesEnabled: boolean;
}) {
  // En unidad la tabla de viajes que no cuentan ya trae ingreso, costo y margen.
  const equation =
    costView === "route" || (costView && !item.exclusions?.length)
      ? buildEquation(item, costView)
      : null;
  return (
    <div className="space-y-6 px-4 pb-6 pt-2 proportional-nums lg:px-6">
      {costView ? (
        <>
          {equation ? <CostEquation terms={equation} compact={compact} /> : null}
          <ExclusionsSection
            item={item}
            view={costView}
            name={name}
            compact={compact}
          />
          {costView === "route" ? (
            <div
              className={cn(
                "grid gap-6",
                !compact && "grid-cols-[4fr_3fr] gap-x-10",
              )}
            >
              <BreakdownSection item={item} view={costView} compact={compact} />
              <TypicalCostSection item={item} />
            </div>
          ) : (
            <BreakdownSection item={item} view={costView} compact={compact} />
          )}
        </>
      ) : null}
      <ProfitabilityTripsSection
        dimension={dimension}
        groupKey={item.key}
        groupName={name}
        groupTrips={item.tripCount}
        filters={filters}
        scope={scope}
        lossOnly={lossOnly}
        compact={compact}
        queriesEnabled={queriesEnabled}
      />
    </div>
  );
}
