import { describe, expect, it } from "vitest";
import {
  centralToday,
  DEFAULT_VISIT_FILTERS,
  hasVisitFilters,
  readVisitFilters,
  readVisitPage,
  resolveVisitRange,
  visitFiltersSummary,
  visitRangeErrors,
  writeVisitFilters,
  type VisitFilters,
} from "./visitFilters";

const today = "2027-01-12";
const UNIT = "0b0e7a52-6d0c-4c7e-9a51-3f1f3c2d9e10";
const PLACE = "5f3b8c1e-2a47-4d3b-8e6f-7c9d0a1b2c3d";
const read = (search: string) =>
  readVisitFilters(new URLSearchParams(search), today);

describe("periodo", () => {
  it("«7 días» y «30 días» cuentan hoy", () => {
    expect(resolveVisitRange({ kind: "last7" }, today)).toEqual({
      from: "2027-01-06",
      to: today,
    });
    expect(resolveVisitRange({ kind: "last30" }, today)).toEqual({
      from: "2026-12-14",
      to: today,
    });
  });

  it("hoy es el día del Centro, no el de UTC", () => {
    expect(centralToday(Date.parse("2027-01-13T05:59:00Z"))).toBe(today);
    expect(centralToday(Date.parse("2027-01-13T06:00:00Z"))).toBe("2027-01-13");
  });

  it.each([
    ["mismo día", "2027-01-12", "2027-01-12"],
    ["31 días contando ambos", "2026-12-13", "2027-01-12"],
  ])("%s se puede consultar", (_, from, to) => {
    expect(visitRangeErrors({ from, to }, today)).toBeNull();
  });

  it("da un error a la vez, en orden y bajo su campo", () => {
    const errors = (from: string, to: string) =>
      visitRangeErrors({ from, to }, today);
    const missing = "Elige una fecha.";
    expect(errors("", "")).toEqual({ from: missing, to: missing });
    expect(errors("", "2027-02-01")).toEqual({ from: missing });
    expect(errors("2027-01-01", "")).toEqual({ to: missing });
    // Futura y con más de 31 días: manda la primera.
    expect(errors("2026-01-01", "2027-01-13")).toEqual({
      to: "La fecha no puede ser futura.",
    });
    expect(errors("2027-01-12", "2027-01-11")).toEqual({
      to: "La fecha final no puede ser anterior a la inicial.",
    });
    expect(errors("2026-12-12", "2027-01-12")).toEqual({
      to: "Elige 31 días o menos.",
    });
  });
});

describe("filtros en la dirección", () => {
  it("ida y vuelta", () => {
    const filters: VisitFilters = {
      vehicleId: UNIT,
      geofenceId: PLACE,
      type: "yard",
      period: { kind: "custom", from: "2026-12-13", to: today },
    };
    const params = writeVisitFilters(filters, 2);
    expect(params.toString()).toBe(
      `vehicle_id=${UNIT}&geofence_id=${PLACE}&type=yard&from=2026-12-13&to=2027-01-12&page=2`,
    );
    expect(readVisitFilters(params, today)).toEqual(filters);
    expect(writeVisitFilters(DEFAULT_VISIT_FILTERS).toString()).toBe("");
  });

  it.each([
    "from=2026-01-01&to=2027-01-12",
    "from=2027-01-01",
    "from=ayer&to=hoy",
    "from=2027-01-10&to=2027-02-01",
    "type=risk_zone",
    "vehicle_id=no-es-id",
    "geofence_id=123",
    `vehicle_id=${UNIT}x`,
    "vehicle_id=&geofence_id=",
  ])("%s abre en los valores iniciales", (search) => {
    expect(read(search)).toEqual(DEFAULT_VISIT_FILTERS);
    expect(hasVisitFilters(read(search))).toBe(false);
  });

  it("un id mal escrito no quita los demás filtros", () => {
    expect(read(`vehicle_id=no-es-id&geofence_id=${PLACE}&period=30`)).toEqual({
      ...DEFAULT_VISIT_FILTERS,
      geofenceId: PLACE,
      period: { kind: "last30" },
    });
  });

  it.each([
    ["", 1],
    ["page=2", 2],
    ["page=100000", 100_000],
    ["page=100001", 1],
    ["page=0", 1],
    ["page=-3", 1],
    ["page=abc", 1],
    ["page=Infinity", 1],
  ])("«%s» abre la página %i", (search, page) => {
    expect(readVisitPage(new URLSearchParams(search))).toBe(page);
  });

  it("cambiar solo el periodo ya cuenta como filtro", () => {
    expect(hasVisitFilters(read("period=30"))).toBe(true);
  });
});

describe("renglón de filtros", () => {
  const names = { unit: "V-14", place: "Planta Sur" };
  it.each([
    ["", "7 días · Todos los lugares"],
    [`vehicle_id=${UNIT}`, "7 días · V-14"],
    [`geofence_id=${PLACE}`, "7 días · Planta Sur"],
    ["type=client", "7 días · Tipo: Cliente"],
    [
      `period=30&vehicle_id=${UNIT}&geofence_id=${PLACE}&type=client`,
      "30 días · V-14 · Planta Sur · Tipo: Cliente",
    ],
    [
      "from=2026-12-13&to=2027-01-12",
      "13 dic 2026 a 12 ene 2027 · Todos los lugares",
    ],
  ])("%s", (search, text) => {
    expect(
      visitFiltersSummary(read(search), names).replaceAll("\u00a0", " "),
    ).toBe(text);
  });
});
