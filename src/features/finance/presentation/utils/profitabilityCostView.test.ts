import { describe, expect, it } from "vitest";
import type { ProfitabilityAggregateItem } from "@features/finance/domain";
import {
  DEFAULT_COST_SORT,
  formatMarginPct,
  nextCostSort,
  parseCostSort,
  provisionalText,
  resolveCostView,
  sortCostRows,
  splitFrequentRoutes,
} from "./profitabilityCostView";

function unit(
  key: string,
  margin: number,
  cost: number | null,
  lowCoverage = false,
): ProfitabilityAggregateItem {
  return {
    key,
    label: key,
    tripCount: 1,
    totalRevenue: 0,
    totalActual: 0,
    blendedMargin: 0,
    blendedMarginPct: null,
    totalOperationalCost: 1,
    blendedOperationalMargin: margin,
    km: {
      totalKm: 1,
      avgKm: 1,
      tripsCounted: 1,
      tripsTotal: 1,
      tripsEstimated: 0,
      tripsToReview: 0,
      lowCoverage,
      revenue: 0,
      operationalCost: 0,
      operationalMargin: 0,
    },
    perKm:
      cost == null
        ? null
        : { revenue: 0, operationalCost: cost, operationalMargin: 0 },
  };
}

const keys = (items: ProfitabilityAggregateItem[]) => items.map((item) => item.key);

describe("profitabilityCostView", () => {
  it("solo hay vista de costo en unidad y ruta, con margen y cifras del API", () => {
    expect(resolveCostView("vehicle", "operational", true)).toBe("vehicle");
    expect(resolveCostView("client", "operational", true)).toBeNull();
    expect(resolveCostView("route", "pipeline", true)).toBeNull();
    expect(resolveCostView("route", "operational", false)).toBeNull();
  });

  it("en ambos sentidos la cobertura baja va antes que lo que no tiene dato, al final", () => {
    const items = [
      unit("sin-dato", 1, null),
      unit("baja", 2, 17.72, true),
      unit("cara", 3, 19.74),
      unit("barata", 4, 19.46),
    ];
    const sort = (direction: "asc" | "desc") =>
      keys(sortCostRows(items, { field: "costPerKm", direction }));
    expect(sort("asc")).toEqual(["barata", "cara", "baja", "sin-dato"]);
    expect(sort("desc")).toEqual(["cara", "barata", "baja", "sin-dato"]);
    expect(keys(sortCostRows(items, DEFAULT_COST_SORT))).toEqual([
      "barata",
      "cara",
      "baja",
      "sin-dato",
    ]);
  });

  it("la URL solo acepta columnas de la tabla; al cambiar de columna, costo empieza por el menor", () => {
    expect(parseCostSort("route", "costPerKm", "asc")).toEqual(DEFAULT_COST_SORT);
    expect(parseCostSort("vehicle", "costPerKm", "asc")).toEqual({
      field: "costPerKm",
      direction: "asc",
    });
    expect(
      nextCostSort(DEFAULT_COST_SORT, { field: "costPerKm", direction: "desc" }),
    ).toEqual({ field: "costPerKm", direction: "asc" });
  });

  it("separa las rutas frecuentes y dice si lo que queda fuera son solo rutas", () => {
    const route = (key: string, isFrequent: boolean, kind: "municipality" | "local") => ({
      ...unit(key, 10, 1),
      route: { kind, origin: null, destination: null, isFrequent, frequencyTrips: 1 },
    });
    const { visible, hidden } = splitFrequentRoutes(
      [route("a", true, "municipality"), route("b", false, "municipality"), route("c", false, "local")],
      true,
    );
    expect(keys(visible)).toEqual(["a"]);
    expect(hidden).toEqual({ groups: 2, trips: 2, margin: 20, onlyRoutes: false });
  });

  it("el porcentaje sale de los importes, sin redondear dos veces (E2)", () => {
    // 60.845 %: el API manda 60.85 y otro redondeo daría 60.9 %.
    expect(formatMarginPct(8640, 14200)).toBe("60.8%");
    expect(formatMarginPct(1, 0)).toBeNull();
  });

  it("dice qué falta para que el costo sea definitivo", () => {
    const pending = (tripsWithoutCommission: number, tripsWithPendingExpenses: number) => ({
      tripsWithoutCommission,
      tripsWithPendingExpenses,
      tripsProvisional: 1,
    });
    expect(provisionalText(pending(0, 0))).toBeNull();
    expect(provisionalText(null)).toBeNull();
    expect(provisionalText(pending(1, 2))).toBe(
      "1 viaje sin comisión liquidada y 2 viajes con gastos por aprobar. El costo puede subir.",
    );
  });
});
