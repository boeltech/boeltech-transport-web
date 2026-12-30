import type { MarginAnalysisDimension } from "@features/finance/application";
import type {
  CostExclusionItem,
  CostKmBlock,
  ProfitabilityAggregateItem,
  ProfitabilityCostTotals,
  ProfitabilityScope,
} from "@features/finance/domain";
import type { EntityListSortState } from "@shared/ui/table";
import { financeCopy } from "../copy";
import {
  aggregateDisplayCost,
  aggregateDisplayMargin,
} from "./operationalMarginDisplay";
import { showsMarginForScope } from "./profitabilityScopeHelpers";

/** Tabla con costo por km (unidad) o por viaje (ruta), ADR-0116. */
export type ProfitabilityCostView = "vehicle" | "route";

export function resolveCostView(
  dimension: MarginAnalysisDimension,
  scope: ProfitabilityScope,
  costAnalysis: boolean,
): ProfitabilityCostView | null {
  if (!costAnalysis || !showsMarginForScope(scope)) return null;
  return dimension === "vehicle" || dimension === "route" ? dimension : null;
}

// ---------------------------------------------------------------------------
// Orden
// ---------------------------------------------------------------------------

export const COST_SORT_FIELDS = {
  costPerKm: "costPerKm",
  marginPerTrip: "marginPerTrip",
  margin: "margin",
} as const;

const SORT_FIELDS_BY_VIEW: Record<ProfitabilityCostView, readonly string[]> = {
  vehicle: [COST_SORT_FIELDS.costPerKm, COST_SORT_FIELDS.margin],
  route: [COST_SORT_FIELDS.marginPerTrip, COST_SORT_FIELDS.margin],
};

export const DEFAULT_COST_SORT: EntityListSortState = {
  field: COST_SORT_FIELDS.margin,
  direction: "desc",
};

/** Lee `sortBy` y `sortOrder` de la URL; lo que no aplica a la tabla se ignora. */
export function parseCostSort(
  view: ProfitabilityCostView | null,
  sortBy: string,
  sortOrder: string,
): EntityListSortState {
  if (!view || !SORT_FIELDS_BY_VIEW[view].includes(sortBy)) {
    return DEFAULT_COST_SORT;
  }
  return { field: sortBy, direction: sortOrder === "asc" ? "asc" : "desc" };
}

/** Al pasar a una columna de margen se empieza por el mayor; en costo, por el menor. */
export function nextCostSort(
  current: EntityListSortState,
  next: EntityListSortState,
): EntityListSortState {
  if (current.field === next.field) return next;
  return {
    field: next.field,
    direction: next.field === COST_SORT_FIELDS.costPerKm ? "asc" : "desc",
  };
}

/** 0 = comparable, 1 = cobertura baja, 2 = sin dato. */
function costPerKmRank(item: ProfitabilityAggregateItem): 0 | 1 | 2 {
  if (item.perKm == null) return 2;
  return item.km?.lowCoverage ? 1 : 0;
}

/**
 * Orden por columna sobre lo recibido (ADR-0116 §3). En cualquier sentido, lo que
 * no tiene dato va al final y, en costo por km, la cobertura baja justo antes.
 */
export function sortCostRows(
  items: readonly ProfitabilityAggregateItem[],
  sort: EntityListSortState,
): ProfitabilityAggregateItem[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  if (sort.field === COST_SORT_FIELDS.costPerKm) {
    return [...items].sort(
      (a, b) =>
        costPerKmRank(a) - costPerKmRank(b) ||
        sign *
          ((a.perKm?.operationalCost ?? 0) - (b.perKm?.operationalCost ?? 0)),
    );
  }
  if (sort.field === COST_SORT_FIELDS.marginPerTrip) {
    return [...items].sort(
      (a, b) =>
        Number(a.perTrip == null) - Number(b.perTrip == null) ||
        sign *
          ((a.perTrip?.operationalMargin ?? 0) -
            (b.perTrip?.operationalMargin ?? 0)),
    );
  }
  return [...items].sort(
    (a, b) =>
      sign * (aggregateDisplayMargin(a, true) - aggregateDisplayMargin(b, true)),
  );
}

// ---------------------------------------------------------------------------
// Rutas frecuentes
// ---------------------------------------------------------------------------

export interface HiddenRoutes {
  groups: number;
  trips: number;
  margin: number;
  /** Solo rutas con pocos viajes; `false` si hay locales o sin identificar. */
  onlyRoutes: boolean;
}

/** Un API anterior no dice qué rutas son frecuentes: sin ese dato no hay filtro. */
export function hasRouteFrequency(
  items: readonly ProfitabilityAggregateItem[] | undefined,
): boolean {
  return items?.some((item) => item.route != null) === true;
}

export function splitFrequentRoutes(
  items: readonly ProfitabilityAggregateItem[],
  operational: boolean,
  otherTotals?: ProfitabilityCostTotals | null,
): { visible: ProfitabilityAggregateItem[]; hidden: HiddenRoutes | null } {
  const visible = items.filter((item) => item.route?.isFrequent);
  const others = items.filter((item) => !item.route?.isFrequent);
  if (others.length === 0) return { visible, hidden: null };
  const sums = sumGroups(others, operational);
  return {
    visible,
    hidden: {
      groups: others.length,
      trips: otherTotals?.tripCount ?? sums.trips,
      margin: otherTotals?.blendedOperationalMargin ?? sums.margin,
      onlyRoutes: others.every(
        (item) =>
          item.route?.kind === "municipality" || item.route?.kind === "address",
      ),
    },
  };
}

// ---------------------------------------------------------------------------
// Cifras
// ---------------------------------------------------------------------------

function toCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface GroupSums {
  trips: number;
  revenue: number;
  cost: number;
  margin: number;
}

/** Total de Cliente y Operador: el API no lo manda y es la suma de los renglones. */
export function sumGroups(
  items: readonly ProfitabilityAggregateItem[],
  operational: boolean,
): GroupSums {
  const sum = (pick: (item: ProfitabilityAggregateItem) => number) =>
    toCents(items.reduce((total, item) => total + pick(item), 0));
  return {
    trips: sum((item) => item.tripCount),
    revenue: sum((item) => item.totalRevenue),
    cost: sum((item) => aggregateDisplayCost(item, operational)),
    margin: sum((item) => aggregateDisplayMargin(item, operational)),
  };
}

export function formatPct1(pct: number | null | undefined): string | null {
  if (pct == null) return null;
  const text = pct.toFixed(1);
  return `${text === "-0.0" ? "0.0" : text}%`;
}

/**
 * Margen % con 1 decimal desde los importes. El API lo manda con 2 decimales y
 * redondear otra vez da 60.9 % donde es 60.845 %.
 */
export function formatMarginPct(margin: number, revenue: number): string | null {
  return revenue === 0 ? null : formatPct1((margin / revenue) * 100);
}

const kmFormatter = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

export function formatKm(km: number): string {
  return kmFormatter.format(km);
}

/** «8 de 8 viajes · 2 estimados»; sin km, «0 de 2 viajes · Falta una lectura de km». */
export function coverageText(
  km: CostKmBlock,
  exclusions?: readonly CostExclusionItem[] | null,
): string {
  const copy = financeCopy.profitability.vehicleTable;
  if (km.tripsTotal === 0) return copy.noCompletedTrips;
  const parts = [copy.coverage(km.tripsCounted, km.tripsTotal)];
  if (km.totalKm == null) {
    for (const { reason } of exclusions ?? []) {
      parts.push(financeCopy.profitability.exclusionReasons[reason]);
    }
  } else {
    if (km.tripsEstimated > 0) parts.push(copy.estimated(km.tripsEstimated));
    if (km.tripsToReview > 0) parts.push(copy.toReview(km.tripsToReview));
  }
  return parts.join(" · ");
}

/** Por qué un grupo no tiene cifra por km o por viaje: «Falta una lectura de km». */
export function missingCostReason(
  item: Pick<ProfitabilityAggregateItem, "completed" | "exclusions">,
): string | null {
  const copy = financeCopy.profitability;
  if (item.completed?.trips === 0) return copy.vehicleTable.noCompletedTrips;
  const reasons = (item.exclusions ?? []).map(
    ({ reason }) => copy.exclusionReasons[reason],
  );
  return reasons.length > 0 ? reasons.join(" · ") : null;
}

export function provisionalText(
  pending: ProfitabilityCostTotals["pending"] | undefined,
): string | null {
  const withoutCommission = pending?.tripsWithoutCommission ?? 0;
  const pendingExpenses = pending?.tripsWithPendingExpenses ?? 0;
  if (withoutCommission === 0 && pendingExpenses === 0) return null;
  return financeCopy.profitability.vehicleTable.provisionalNote(
    withoutCommission,
    pendingExpenses,
  );
}
