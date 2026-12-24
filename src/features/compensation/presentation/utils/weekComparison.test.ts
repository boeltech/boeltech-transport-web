import { describe, expect, it } from "vitest";
import type { RouteCorridorTariff } from "../../domain/entities";
import { GENERIC_SAMPLE_WEEK_TRIPS } from "./simulateCompensation";
import {
  buildComparisonTrips,
  buildWeekComparison,
  weekDelta,
  type WeekComparison,
  type WeekTemplate,
} from "./weekComparison";
import {
  allowance,
  corridor,
  deduction,
  LODGING,
  MERIDA_CANCUN,
  rule,
  VERSION_2,
  VERSION_3,
} from "./tariffVersionFixtures";

function compare(
  draftCorridors: RouteCorridorTariff[],
  activeCorridors: RouteCorridorTariff[],
  draft: Partial<WeekTemplate> = {},
  active: Partial<WeekTemplate> = {},
) {
  return buildWeekComparison(
    { ...VERSION_3, ...draft },
    { ...VERSION_2, ...active },
    buildComparisonTrips(draftCorridors, activeCorridors),
  );
}

const amounts = ({ rows }: WeekComparison) =>
  rows.map((row) => [row.label, row.activeAmount, row.draftAmount]);

function expectRowsToAddUp(week: WeekComparison) {
  const sum = (pick: "activeAmount" | "draftAmount") =>
    week.rows.reduce((acc, row) => acc + (row[pick] ?? 0), 0);
  expect(sum("activeAmount")).toBeCloseTo(week.active!.total, 2);
  expect(sum("draftAmount")).toBeCloseTo(week.draft.total, 2);
}

describe("buildComparisonTrips", () => {
  it("sin rutas solo usa los viajes genéricos (no inventa CDMX → Monterrey)", () => {
    expect(buildComparisonTrips([], null)).toEqual({
      draft: GENERIC_SAMPLE_WEEK_TRIPS,
      active: null,
    });
  });

  it("sin versión en uso usa la primera ruta activa con su importe", () => {
    const { draft, active } = buildComparisonTrips(
      [corridor("x", "Otra", "León", 1_000, { isActive: false }), corridor("g", "GDL", "León", 2_800)],
      null,
    );
    expect(active).toBeNull();
    expect(draft).toHaveLength(4);
    expect(draft[0]).toMatchObject({ label: "GDL → León", corridorFixedAmount: 2_800 });
  });

  it("las dos versiones comparten viajes; cada una lleva solo su ruta fija", () => {
    const { draft, active } = buildComparisonTrips([MERIDA_CANCUN], []);
    expect(active?.map(({ id, label }) => [id, label])).toEqual(
      draft.map(({ id, label }) => [id, label]),
    );
    expect(draft[0]?.corridorFixedAmount).toBe(1_800);
    expect(active?.[0]?.corridorFixedAmount).toBeUndefined();
  });

  it("máximo dos: la cambiada, luego la agregada, luego la quitada", () => {
    const added = corridor("add", "A", "B", 500);
    const removed = corridor("rem", "C", "D", 600);
    const { draft } = buildComparisonTrips(
      [added, { ...MERIDA_CANCUN, id: "otra", fixedAmount: 2_000 }],
      [MERIDA_CANCUN, removed],
    );
    expect(draft.slice(0, -3).map((trip) => trip.label)).toEqual(["Mérida → Cancún", "A → B"]);
  });

  it("una ruta que el API nunca aplica no genera viaje", () => {
    const branch = corridor("br", "Mérida", "suc-1", 1_800, { destinationRefType: "branch" });
    expect(buildComparisonTrips([branch], []).draft).toEqual(GENERIC_SAMPLE_WEEK_TRIPS);
  });
});

describe("buildWeekComparison", () => {
  it("Ejemplo 1: filas, explicaciones y totales; cada columna suma su total", () => {
    const week = compare([MERIDA_CANCUN], []);
    expect(amounts(week)).toEqual([
      ["Mérida → Cancún", 2_760, 1_800],
      ["Foráneo · 920 km", 2_760, 2_944],
      ["Foráneo · 380 km", 1_140, 1_216],
      ["Local", 300, 300],
      ["Hospedaje", 400, 400],
      ["Alimentos", 500, null],
      ["INFONAVIT", -250, null],
    ]);
    expect(week.rows.map((row) => row.why)).toEqual([
      "v2: Foráneo, 920 km × $3.00 · v3: Ruta con tarifa fija",
      "v2: 920 km × $3.00 · v3: 920 km × $3.20",
      "v2: 380 km × $3.00 · v3: 380 km × $3.20",
      "Importe fijo por viaje",
      "Una vez por periodo",
      "Solo en la v2",
      "Solo en la v2",
    ]);
    expect(week.active?.formattedTotal).toBe("$7,610.00");
    expect(week.draft.formattedTotal).toBe("$6,660.00");
    expect(weekDelta(week)).toBe(-950);
    expectRowsToAddUp(week);
  });

  it("Ejemplo 2: una ruta distinta en cada versión", () => {
    const week = compare(
      [corridor("b", "Mérida", "Campeche", 2_500)],
      [corridor("a", "Mérida", "Cancún", 1_800)],
    );
    expect(amounts(week).slice(0, 2)).toEqual([
      ["Mérida → Campeche", 2_760, 2_500],
      ["Mérida → Cancún", 1_800, 2_944],
    ]);
    expect(week.active?.formattedTotal).toBe("$9,410.00");
    expect(week.draft.formattedTotal).toBe("$10,304.00");
    expectRowsToAddUp(week);
  });

  it("Ejemplo 3: mismo origen y destino con otro importe es una sola fila", () => {
    const week = compare([corridor("new", "Mérida", "Cancún", 2_000)], [MERIDA_CANCUN]);
    expect(week.rows[0]).toMatchObject({
      activeAmount: 1_800,
      draftAmount: 2_000,
      why: "Ruta con tarifa fija",
      changed: true,
    });
    expect(week.rows).toHaveLength(7);
    expect(week.active?.formattedTotal).toBe("$6,650.00");
    expect(week.draft.formattedTotal).toBe("$6,860.00");
  });

  it("sin regla de Foráneo, la ruta que esa versión no tiene paga $0.00", () => {
    const week = compare([MERIDA_CANCUN], [], {}, { rules: [] });
    expect(week.rows[0]).toMatchObject({
      activeAmount: 0,
      why: "v2: Sin regla para esta clase · v3: Ruta con tarifa fija",
    });
  });

  it("nombra la clase y baja la primera letra del cálculo", () => {
    const week = compare([MERIDA_CANCUN], [], {}, {
      rules: [rule("long_haul", "fixed_per_trip", 900)],
    });
    expect(week.rows[0]?.why).toBe(
      "v2: Foráneo, importe fijo por viaje · v3: Ruta con tarifa fija",
    );
  });

  it("reordenar conceptos repetidos no cambia importes", () => {
    const bonos = [allowance("other", "Bono", 150), allowance("other", "Bono", 250)];
    const week = compare(
      [],
      [],
      { ...VERSION_2, version: 3, fixedAllowances: [...bonos].reverse() },
      { fixedAllowances: bonos },
    );
    expect(week.rows.some((row) => row.changed)).toBe(false);
    expect(weekDelta(week)).toBe(0);
  });

  it("renombrado: una fila con la etiqueta nueva y «Antes «…»»", () => {
    const week = compare(
      [],
      [],
      { fixedAllowances: [allowance("per_diem", "Comidas", 500)] },
      { fixedAllowances: [allowance("per_diem", "Viáticos", 500)] },
    );
    expect(week.rows.filter((row) => row.group === "allowances")).toMatchObject([
      { label: "Comidas", why: "Antes «Viáticos»", activeAmount: 500, draftAmount: 500 },
    ]);
  });

  it("sin monto en una versión es «—»; sin monto en ninguna no hay fila", () => {
    const empty = allowance("lodging", "Hospedaje", 0);
    const half = compare([], [], { fixedAllowances: [empty] }, { fixedAllowances: [LODGING] });
    expect(half.rows.find((row) => row.label === "Hospedaje")).toMatchObject({
      activeAmount: 400,
      draftAmount: null,
    });
    const none = compare([], [], { fixedAllowances: [empty] }, { fixedAllowances: [empty] });
    expect(none.rows.some((row) => row.label === "Hospedaje")).toBe(false);
  });

  it("«Sin pago» y clase ausente se explican igual", () => {
    const week = compare(
      [],
      [],
      { rules: [rule("local", "none", 0)] },
      { rules: [] },
    );
    expect(week.rows.find((row) => row.label === "Local")?.why).toBe("Sin regla para esta clase");
  });

  it("marca la versión cuyos descuentos no caben", () => {
    const week = compare([], [], { deductions: [deduction("union_dues", "Cuota", 90_000)] });
    expect(week.draft).toMatchObject({ formattedTotal: "$0.00", deductionsOverflow: true });
    expect(week.active?.deductionsOverflow).toBe(false);
  });
});
