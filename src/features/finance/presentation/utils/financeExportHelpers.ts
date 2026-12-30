import type {
  AlignedPerformanceMonth,
  MarginAnalysisDimension,
} from "@features/finance/application";
import type {
  AgingByClientItem,
  ExpensesByDimensionItem,
  ProfitabilityAggregateItem,
  ProfitabilityScope,
  ProfitabilityTripItem,
} from "@features/finance/domain";
import { getTodayString } from "@shared/utils/dateUtils";
import { downloadCsv } from "@shared/utils/exportCsv";
import { financeCopy } from "../copy";
import { buildMonthlyPerformanceCsv } from "./monthlyPerformanceFormat";
import type { ProfitabilityCostView } from "./profitabilityCostView";
import {
  aggregateDisplayCost,
  aggregateDisplayMargin,
  aggregateDisplayMarginPct,
} from "./operationalMarginDisplay";

function nowDateKey(): string {
  return getTodayString();
}

export interface ProfitabilityAggregateCsvContext {
  dimension: MarginAnalysisDimension;
  scope: ProfitabilityScope;
  from?: string;
  to?: string;
  /** Base de la tabla en pantalla: el CSV usa el mismo costo y margen. */
  operational: boolean;
  /** Tabla con costo por km o por viaje: agrega sus columnas al final. */
  costView?: ProfitabilityCostView | null;
}

type CsvCell = string | number | null;

/** Columnas de ADR-0116, siempre al final para no mover las de antes. */
const COST_VIEW_COLUMNS: Record<
  ProfitabilityCostView,
  readonly [string, (item: ProfitabilityAggregateItem) => CsvCell | undefined][]
> = {
  vehicle: [
    ["vehicle_type", (item) => item.vehicle?.type],
    ["completed_trips", (item) => item.km?.tripsTotal],
    ["km_trips_counted", (item) => item.km?.tripsCounted],
    ["km_trips_estimated", (item) => item.km?.tripsEstimated],
    ["km_trips_to_review", (item) => item.km?.tripsToReview],
    ["total_km", (item) => item.km?.totalKm],
    ["revenue_per_km", (item) => item.perKm?.revenue],
    ["operational_cost_per_km", (item) => item.perKm?.operationalCost],
    ["operational_margin_per_km", (item) => item.perKm?.operationalMargin],
  ],
  route: [
    ["is_frequent", (item) => (item.route ? String(item.route.isFrequent) : null)],
    ["cost_trips_counted", (item) => item.perTrip?.tripsCounted],
    ["revenue_per_trip", (item) => item.perTrip?.revenue],
    ["operational_cost_per_trip", (item) => item.perTrip?.operationalCost],
    ["operational_margin_per_trip", (item) => item.perTrip?.operationalMargin],
    ["typical_cost", (item) => item.perTrip?.typicalCost],
    ["avg_km", (item) => item.km?.avgKm],
    ["operational_cost_per_km", (item) => item.perKm?.operationalCost],
  ],
};

/** Tabla agrupada visible (dimensión + periodo), completa y en el orden de pantalla. */
export function buildProfitabilityAggregateCsv(
  items: readonly ProfitabilityAggregateItem[],
  {
    dimension,
    scope,
    from = "",
    to = "",
    operational,
    costView = null,
  }: ProfitabilityAggregateCsvContext,
): { headers: string[]; rows: CsvCell[][] } {
  if (operational) {
    const costColumns = costView ? COST_VIEW_COLUMNS[costView] : [];
    return {
      headers: [
        "dimension",
        "scope",
        "from",
        "to",
        "key",
        "label",
        "trip_count",
        "total_revenue",
        "total_actual",
        "total_trip_commission",
        "total_operational_cost",
        "blended_operational_margin",
        "blended_operational_margin_pct",
        ...costColumns.map(([header]) => header),
      ],
      rows: items.map((item) => [
        dimension,
        scope,
        from,
        to,
        item.key,
        item.label,
        item.tripCount,
        item.totalRevenue,
        item.totalActual,
        item.totalTripCommission ?? null,
        aggregateDisplayCost(item, true),
        aggregateDisplayMargin(item, true),
        aggregateDisplayMarginPct(item, true),
        ...costColumns.map(([, pick]) => pick(item) ?? null),
      ]),
    };
  }
  return {
    headers: [
      "dimension",
      "scope",
      "from",
      "to",
      "key",
      "label",
      "trip_count",
      "total_revenue",
      "total_actual",
      "blended_margin",
      "blended_margin_pct",
    ],
    rows: items.map((item) => [
      dimension,
      scope,
      from,
      to,
      item.key,
      item.label,
      item.tripCount,
      item.totalRevenue,
      item.totalActual,
      item.blendedMargin,
      item.blendedMarginPct,
    ]),
  };
}

export function exportProfitabilityAggregateCsv(
  items: readonly ProfitabilityAggregateItem[],
  context: ProfitabilityAggregateCsvContext,
): void {
  const slug = financeCopy.expenses.filters.exportFileSlug[context.dimension];
  const periodKey =
    context.from && context.to ? `${context.from}_${context.to}` : nowDateKey();
  const { headers, rows } = buildProfitabilityAggregateCsv(items, context);
  downloadCsv(
    `${financeCopy.exports.files.profitabilityGroupedPrefix}-${slug}-${periodKey}.csv`,
    headers,
    rows,
  );
}

/** Mismas columnas en ambas bases; sin base operativa, las que incluyen comisión van vacías. */
export function exportProfitabilityTripsCsv(
  trips: readonly ProfitabilityTripItem[],
  { operational }: { operational: boolean },
): void {
  const rows = trips.map((row) => [
    row.tripCode,
    row.clientName ?? "",
    row.revenue,
    row.actualTotal,
    operational ? (row.tripCommissionTotal ?? "") : "",
    operational ? (row.operationalCost ?? "") : "",
    row.grossMargin,
    operational ? (row.operationalMargin ?? "") : "",
    row.grossMarginPct,
    operational ? (row.operationalMarginPct ?? "") : "",
    row.profitabilityStatus,
    operational ? (row.operationalProfitabilityStatus ?? "") : "",
  ]);
  downloadCsv(
    `${financeCopy.exports.files.profitability}-${nowDateKey()}.csv`,
    [
      "trip_code",
      "client_name",
      "revenue",
      "actual_total",
      "trip_commission_total",
      "operational_cost",
      "gross_margin",
      "operational_margin",
      "gross_margin_pct",
      "operational_margin_pct",
      "profitability_status",
      "operational_profitability_status",
    ],
    rows,
  );
}

export function exportMonthlyPerformanceCsv(
  months: readonly AlignedPerformanceMonth[],
  options: { compare: boolean },
): void {
  const { headers, rows } = buildMonthlyPerformanceCsv(months, options);
  downloadCsv(
    `${financeCopy.exports.files.performance}-${nowDateKey()}.csv`,
    headers,
    rows,
  );
}

export function exportAgingByClientCsv(
  items: readonly AgingByClientItem[],
): void {
  const rows = items.map((row) => [
    row.clientRfc,
    row.clientName,
    row.totalBalance,
    row.invoiceCount,
    row.bucket030,
    row.bucket3160,
    row.bucket6190,
    row.bucket90Plus,
  ]);
  downloadCsv(
    `${financeCopy.exports.files.aging}-${nowDateKey()}.csv`,
    [
      "client_rfc",
      "client_name",
      "total_balance",
      "invoice_count",
      "bucket_0_30",
      "bucket_31_60",
      "bucket_61_90",
      "bucket_90_plus",
    ],
    rows,
  );
}

type ExpenseExportDimension = "vehicle" | "driver" | "client" | "route";

export function exportExpensesByDimensionCsv(
  items: readonly ExpensesByDimensionItem[],
  dimension: ExpenseExportDimension,
): void {
  const slug = financeCopy.expenses.filters.exportFileSlug[dimension];
  const rows = items.map((row) => [
    row.key,
    row.label,
    row.tripCount,
    row.totalExpenses,
    row.avgExpensePerTrip,
  ]);
  downloadCsv(
    `${financeCopy.exports.files.expensesPrefix}-${slug}-${nowDateKey()}.csv`,
    ["key", "label", "trip_count", "total_expenses", "avg_expense_per_trip"],
    rows,
  );
}
