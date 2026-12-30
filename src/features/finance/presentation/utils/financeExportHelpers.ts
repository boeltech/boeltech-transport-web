import type {
  AlignedPerformanceMonth,
  MarginAnalysisDimension,
} from "@features/finance/application";
import type {
  AgingByClientItem,
  ExpensesByDimensionItem,
  ProfitabilityAggregateItem,
  ProfitabilityScope,
  ProfitabilityStatus,
  ProfitabilityTripItem,
} from "@features/finance/domain";
import {
  VEHICLE_TYPE_LABELS,
  type VehicleTypeValue,
} from "@shared/constants/vehicleTypes";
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

function vehicleTypeLabel(type: string | null | undefined): string | null {
  if (!type) return null;
  return VEHICLE_TYPE_LABELS[type as VehicleTypeValue] ?? type;
}

function marginLevelLabel(status: ProfitabilityStatus | null | undefined): string {
  return status ? financeCopy.profitability.statuses[status] : "";
}

/** Columnas de ADR-0116, siempre al final para no mover las de antes. */
const COST_VIEW_COLUMNS: Record<
  ProfitabilityCostView,
  readonly [string, (item: ProfitabilityAggregateItem) => CsvCell | undefined][]
> = {
  vehicle: [
    ["Tipo de unidad", (item) => vehicleTypeLabel(item.vehicle?.type)],
    ["Viajes completados", (item) => item.km?.tripsTotal],
    ["Viajes que cuentan por km", (item) => item.km?.tripsCounted],
    ["Viajes con km estimado", (item) => item.km?.tripsEstimated],
    ["Viajes por revisar", (item) => item.km?.tripsToReview],
    ["Km", (item) => item.km?.totalKm],
    ["Ingreso por km", (item) => item.perKm?.revenue],
    ["Costo operativo por km", (item) => item.perKm?.operationalCost],
    ["Margen por km", (item) => item.perKm?.operationalMargin],
  ],
  route: [
    ["Ruta frecuente", (item) => (item.route ? (item.route.isFrequent ? "Sí" : "No") : null)],
    ["Viajes que cuentan para el costo", (item) => item.perTrip?.tripsCounted],
    ["Ingreso por viaje", (item) => item.perTrip?.revenue],
    ["Costo operativo por viaje", (item) => item.perTrip?.operationalCost],
    ["Margen por viaje", (item) => item.perTrip?.operationalMargin],
    ["Costo típico", (item) => item.perTrip?.typicalCost],
    ["Km promedio", (item) => item.km?.avgKm],
    ["Costo operativo por km", (item) => item.perKm?.operationalCost],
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
  const group = financeCopy.expenses.filters.dimensionValues[dimension];
  const scopeLabel = financeCopy.profitability.scope[scope];
  if (operational) {
    const costColumns = costView ? COST_VIEW_COLUMNS[costView] : [];
    return {
      headers: [
        "Agrupado por",
        "Alcance",
        "Desde",
        "Hasta",
        "Identificador",
        group,
        "Viajes",
        "Ingreso",
        "Gasto de viaje",
        "Comisión a operador",
        "Costo operativo",
        "Margen operativo",
        "Margen operativo %",
        ...costColumns.map(([header]) => header),
      ],
      rows: items.map((item) => [
        group,
        scopeLabel,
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
      "Agrupado por",
      "Alcance",
      "Desde",
      "Hasta",
      "Identificador",
      group,
      "Viajes",
      "Ingreso",
      "Gasto de viaje",
      "Margen",
      "Margen %",
    ],
    rows: items.map((item) => [
      group,
      scopeLabel,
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
    marginLevelLabel(row.profitabilityStatus),
    operational ? marginLevelLabel(row.operationalProfitabilityStatus) : "",
  ]);
  downloadCsv(
    `${financeCopy.exports.files.profitability}-${nowDateKey()}.csv`,
    [
      "Viaje",
      "Cliente",
      "Ingreso",
      "Gasto de viaje",
      "Comisión a operador",
      "Costo operativo",
      "Margen",
      "Margen operativo",
      "Margen %",
      "Margen operativo %",
      "Nivel de margen",
      "Nivel de margen operativo",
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
      "RFC",
      "Cliente",
      "Saldo total",
      "Facturas",
      "0–30 días",
      "31–60 días",
      "61–90 días",
      "Más de 90 días",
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
    [
      "Identificador",
      financeCopy.expenses.filters.dimensionValues[dimension],
      "Viajes",
      "Gasto de viaje",
      "Promedio por viaje",
    ],
    rows,
  );
}
