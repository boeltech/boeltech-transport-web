import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ProfitabilityAggregateItem,
  ProfitabilityTripItem,
} from "@features/finance/domain";
import { VEHICLE_TYPE_LABELS } from "@shared/constants/vehicleTypes";
import { financeCopy } from "../copy";
import {
  buildProfitabilityAggregateCsv,
  exportAgingByClientCsv,
  exportExpensesByDimensionCsv,
  exportProfitabilityTripsCsv,
} from "./financeExportHelpers";

const mockDownloadCsv = vi.fn();

vi.mock("@shared/utils/exportCsv", () => ({
  downloadCsv: (...args: unknown[]) => mockDownloadCsv(...args),
}));

function item(key: string, margin: number): ProfitabilityAggregateItem {
  return {
    key,
    label: `Cliente ${key}`,
    tripCount: 2,
    totalRevenue: margin * 2,
    totalActual: margin,
    blendedMargin: margin,
    blendedMarginPct: 50,
  };
}

describe("buildProfitabilityAggregateCsv", () => {
  it("adds cost columns at the end and keeps a missing km empty (ADR-0116)", () => {
    const unit: ProfitabilityAggregateItem = {
      ...item("u1", 100),
      totalOperationalCost: 100,
      blendedOperationalMargin: 100,
      vehicle: { unitNumber: "U-1", licensePlate: null, type: "truck" },
      km: {
        totalKm: null,
        avgKm: null,
        tripsCounted: 0,
        tripsTotal: 2,
        tripsEstimated: 0,
        tripsToReview: 0,
        lowCoverage: false,
        revenue: 0,
        operationalCost: 0,
        operationalMargin: 0,
      },
      perKm: null,
    };
    const context = { dimension: "vehicle", scope: "operational", operational: true } as const;
    const before = buildProfitabilityAggregateCsv([unit], context);
    const csv = buildProfitabilityAggregateCsv([unit], { ...context, costView: "vehicle" });
    expect(csv.headers.slice(0, before.headers.length)).toEqual(before.headers);
    expect(csv.headers.slice(before.headers.length)).toEqual([
      "Tipo de unidad",
      "Viajes completados",
      "Viajes que cuentan por km",
      "Viajes con km estimado",
      "Viajes por revisar",
      "Km",
      "Ingreso por km",
      "Costo operativo por km",
      "Margen por km",
    ]);
    expect(csv.rows[0]!.slice(before.headers.length)).toEqual([
      VEHICLE_TYPE_LABELS.truck ?? "truck", 2, 0, 0, 0, null, null, null, null,
    ]);
  });

  it("exports every visible group with its dimension and period, in screen order", () => {
    const items = Array.from({ length: 150 }, (_, index) => item(`c${index}`, 1000 - index));
    const csv = buildProfitabilityAggregateCsv(items, {
      dimension: "client",
      scope: "operational",
      from: "2025-10-01",
      to: "2026-09-30",
      operational: false,
    });
    expect(csv.headers).toEqual([
      "Agrupado por",
      "Alcance",
      "Desde",
      "Hasta",
      "Identificador",
      "Cliente",
      "Viajes",
      "Ingreso",
      "Gasto de viaje",
      "Margen",
      "Margen %",
    ]);
    expect(csv.rows).toHaveLength(150);
    expect(csv.rows[0]).toEqual([
      "Cliente",
      "Operativo",
      "2025-10-01",
      "2026-09-30",
      "c0",
      "Cliente c0",
      2,
      2000,
      1000,
      1000,
      50,
    ]);
  });

  it("uses the operational cost and margin of the table with operational basis", () => {
    const csv = buildProfitabilityAggregateCsv(
      [
        {
          ...item("c1", 100),
          totalTripCommission: 150,
          totalOperationalCost: 250,
          blendedOperationalMargin: -50,
          blendedOperationalMarginPct: -25,
        },
      ],
      { dimension: "client", scope: "operational", operational: true },
    );
    expect(csv.headers).toEqual([
      "Agrupado por",
      "Alcance",
      "Desde",
      "Hasta",
      "Identificador",
      "Cliente",
      "Viajes",
      "Ingreso",
      "Gasto de viaje",
      "Comisión a operador",
      "Costo operativo",
      "Margen operativo",
      "Margen operativo %",
    ]);
    expect(csv.rows).toEqual([
      ["Cliente", "Operativo", "", "", "c1", "Cliente c1", 2, 200, 100, 150, 250, -50, -25],
    ]);
  });
});

describe("exportProfitabilityTripsCsv", () => {
  const trip: ProfitabilityTripItem = {
    tripId: "t1",
    tripCode: "V-001",
    clientName: "ACME",
    vehicleId: "v1",
    driverId: "d1",
    originCity: "León",
    destinationCity: "Celaya",
    scheduledDeparture: "2026-10-01T10:00:00.000Z",
    revenue: 1000,
    actualTotal: 900,
    grossMargin: 100,
    grossMarginPct: 10,
    profitabilityStatus: "low",
    tripCommissionTotal: 200,
    operationalCost: 1100,
    operationalMargin: -100,
    operationalMarginPct: -10,
    operationalProfitabilityStatus: "loss",
    hasPendingExpenses: false,
  };

  beforeEach(() => mockDownloadCsv.mockClear());

  it("includes the operational figures with operational basis", () => {
    exportProfitabilityTripsCsv([trip], { operational: true });
    expect(mockDownloadCsv.mock.calls[0]?.[2]).toEqual([
      ["V-001", "ACME", 1000, 900, 200, 1100, 100, -100, 10, -10, "Baja", "Pérdida"],
    ]);
  });

  it("leaves every figure with commission empty with trip_expenses basis", () => {
    exportProfitabilityTripsCsv([trip], { operational: false });
    expect(mockDownloadCsv.mock.calls[0]?.[2]).toEqual([
      ["V-001", "ACME", 1000, 900, "", "", 100, "", 10, "", "Baja", ""],
    ]);
  });
});

describe("export filename date (día civil CDMX)", () => {
  beforeEach(() => {
    mockDownloadCsv.mockClear();
    vi.useFakeTimers();
    // 2026-10-11 23:30 CDMX — en UTC ya es 12 de octubre.
    vi.setSystemTime(new Date("2026-10-12T05:30:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("names profitability CSV with Mexico civil day, not UTC", () => {
    exportProfitabilityTripsCsv([], { operational: true });
    expect(mockDownloadCsv.mock.calls[0]?.[0]).toBe(
      `${financeCopy.exports.files.profitability}-2026-10-11.csv`,
    );
  });
});

describe("encabezados en español (HS-79)", () => {
  beforeEach(() => mockDownloadCsv.mockClear());
  const headers = () => mockDownloadCsv.mock.calls[0]?.[1];

  it("antigüedad de saldos", () => {
    exportAgingByClientCsv([]);
    expect(headers()).toEqual([
      "RFC",
      "Cliente",
      "Saldo total",
      "Facturas",
      "0–30 días",
      "31–60 días",
      "61–90 días",
      "Más de 90 días",
    ]);
  });

  it.each([
    ["vehicle", "Unidad"],
    ["driver", "Operador"],
    ["client", "Cliente"],
    ["route", "Ruta"],
  ] as const)("gastos y análisis por %s", (dimension, group) => {
    exportExpensesByDimensionCsv([], dimension);
    expect(headers()).toEqual([
      "Identificador",
      group,
      "Viajes",
      "Gasto de viaje",
      "Promedio por viaje",
    ]);
    const { headers: analysis } = buildProfitabilityAggregateCsv([], {
      dimension,
      scope: "operational",
      operational: true,
      costView: dimension === "route" ? "route" : null,
    });
    expect(analysis[5]).toBe(group);
    expect(analysis.join()).not.toMatch(/_/);
  });
});
