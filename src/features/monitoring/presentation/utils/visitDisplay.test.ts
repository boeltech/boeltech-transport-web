import { describe, expect, it } from "vitest";
import {
  central,
  EXIT_UNCONFIRMED_ROW,
  SERVICE_ENDED_ROW,
  VISIT_ROWS,
  visitsEnvelope,
  VISITS_NOW,
} from "../../infrastructure/geofenceVisits.fixture";
import {
  mapGeofenceVisitsList,
  type ApiGeofenceVisit,
} from "../../infrastructure/mappers";
import {
  describeRecentVisit,
  describeVisit,
  formatVisitDuration,
} from "./visitDisplay";

const nowMs = Date.parse(VISITS_NOW);
const toVisit = (raw: ApiGeofenceVisit) =>
  mapGeofenceVisitsList(visitsEnvelope([raw])).items[0]!;
const plain = (text: string) => text.replaceAll("\u00a0", " ");

/** Entró · Salió · Tiempo dentro · Notas, como se leen. */
function read(raw: ApiGeofenceVisit): string[] {
  const { entry, exit, duration, notes } = describeVisit(toVisit(raw), nowMs);
  const moment = (m: { time: string; range: string | null }) =>
    [m.time, m.range].filter(Boolean).join(" / ");
  let exitText = "Sin dato";
  if (exit.kind === "time") exitText = moment(exit);
  if (exit.kind === "inside") exitText = "Sigue dentro";
  return [
    entry ? moment(entry) : "Sin dato",
    exitText,
    duration ?? "Sin dato",
    ...notes.map((n) => (n.isDoubt ? `(i) ${n.text}` : n.text)),
  ].map(plain);
}

const EXPECTED: [string, string[]][] = [
  ["V-15", ["12 ene, aprox. 11:30 / entre 11:05 y 11:30", "Sigue dentro", "aprox. 2 h 45 min, al último dato"]],
  ["V-14", ["12 ene, 10:05", "Sigue dentro", "4 h 10 min, al último dato"]],
  ["V-03", ["12 ene, 09:20", "Sin dato", "2 h, al último dato", "(i) Último dato dentro, hace 3 h. No sabemos si sigue."]],
  ["V-11", ["3 ene, 08:15", "Sigue dentro", "9 días 6 h, al último dato"]],
  ["V-08", ["12 ene, 07:40", "12 ene, 09:15", "1 h 35 min"]],
  ["V-09", ["11 ene, 10:10", "Sin dato", "6 h, al último dato", "La geocerca se eliminó a las 16:20. No es una salida."]],
  ["V-05", ["11 ene, 10:05", "11 ene, aprox. 14:20 / entre 13:50 y 14:20", "aprox. 4 h 15 min"]],
  ["V-12", ["10 ene, 10:15", "Sin dato", "6 h, al último dato", "Equipo desvinculado a las 16:20. No es una salida."]],
  ["V-06", ["10 ene, 08:30", "10 ene, 15:00", "aprox. 6 h 30 min", "(i) Con hueco: hubo un tramo sin datos. Pudo salir y volver."]],
  ["V-04", ["9 ene, 10:18", "Sin dato", "6 h, al último dato", "La geocerca cambió a las 16:20. No es una salida."]],
  ["V-10", ["9 ene, 09:05", "9 ene, 12:40", "3 h 35 min", "Corregida con datos atrasados."]],
  ["V-02", ["Sin dato", "8 ene, 14:20", "Sin dato", "Ya estaba dentro cuando empezó el registro."]],
  ["V-08", ["7 ene, 22:30", "8 ene, 01:10", "2 h 40 min"]],
];

describe("describeVisit", () => {
  it.each(EXPECTED.map(([unit, text], i) => ({ row: i + 1, unit, text })))(
    "fila $row, $unit",
    ({ row, unit, text }) => {
      const raw = VISIT_ROWS[row - 1]!;
      expect(raw.vehicle.economic_number).toBe(unit);
      expect(read(raw)).toEqual(text);
    },
  );

  it("servicio cancelado", () => {
    expect(read(SERVICE_ENDED_ROW)).toEqual([
      "5 ene, 10:12",
      "Sin dato",
      "6 h, al último dato",
      "Se canceló el servicio GPS. No es una salida.",
    ]);
  });

  it("salida sin confirmar: ni «Sigue dentro» ni hora de salida", () => {
    expect(read(EXIT_UNCONFIRMED_ROW)).toEqual([
      "12 ene, 09:20",
      "Sin dato",
      "2 h, al último dato",
      "(i) El último dato fue fuera. Falta confirmar la salida.",
    ]);
  });

  it("un rango que cruza la medianoche dice los dos días", () => {
    const [entry] = read({
      ...VISIT_ROWS[0]!,
      entry: {
        at: central(12, "00:10"),
        approximate: true,
        not_before: central(11, "23:50"),
      },
    });
    expect(entry).toBe(
      "12 ene, aprox. 00:10 / entre 11 ene, 23:50 y 12 ene, 00:10",
    );
  });

  it("el rango solo se puede cortar antes de la «y»", () => {
    const range = describeVisit(
      toVisit({
        ...VISIT_ROWS[0]!,
        entry: {
          at: central(12, "00:10"),
          approximate: true,
          not_before: central(11, "23:50"),
        },
      }),
      nowMs,
    ).entry?.range;
    expect(range?.split(" ").map(plain)).toEqual([
      "entre 11 ene, 23:50",
      "y 12 ene, 00:10",
    ]);
  });

  it("si cerró otro día que la entrada, la nota dice cuál", () => {
    const text = read({ ...VISIT_ROWS[7]!, entry: { at: central(8, "10:15"), approximate: false, not_before: null } });
    expect(text[3]).toBe(
      "Equipo desvinculado el 10 ene, 16:20. No es una salida.",
    );
  });

  it("«aprox.» no se puede separar de su hora", () => {
    expect(describeVisit(toVisit(VISIT_ROWS[0]!), nowMs).entry?.time).toContain(
      "aprox.\u00a011:30",
    );
  });
});

describe("formatVisitDuration", () => {
  it.each([
    [6, "6 min"],
    [60, "1 h"],
    [1439, "23 h 59 min"],
    [1440, "1 día"],
    [1500, "1 día 1 h"],
    [2880, "2 días"],
  ])("%i min", (minutes, text) => {
    expect(plain(formatVisitDuration(minutes))).toBe(text);
  });
});

describe("describeRecentVisit", () => {
  const recent = (index: number, overrides: Partial<ApiGeofenceVisit> = {}) =>
    plain(
      describeRecentVisit(
        toVisit({ ...VISIT_ROWS[index]!, ...overrides }),
        nowMs,
      ),
    );

  it("usa los renglones firmados", () => {
    expect(recent(1)).toBe("entró 10:05 · sigue dentro");
    expect(recent(4)).toBe("entró 07:40 · salió 09:15");
    expect(recent(8)).toBe("entró 10 ene, 08:30 · salió 15:00 · con hueco");
    expect(recent(2)).toBe("entró 09:20 · sin dato");
    expect(recent(2, { status: "exit_unconfirmed" })).toBe(
      "entró 09:20 · sin dato",
    );
    expect(recent(11)).toBe("sin dato · salió 8 ene, 14:20");
    expect(recent(0)).toBe("entró aprox. 11:30 · sigue dentro");
    expect(recent(6)).toBe("entró 11 ene, 10:05 · salió aprox. 14:20");
  });

  it("la salida lleva fecha si no fue el día de la entrada", () => {
    expect(recent(12)).toBe("entró 7 ene, 22:30 · salió 8 ene, 01:10");
  });

  it("un cierre sin salida nunca dice «salió»", () => {
    expect(recent(7)).toBe("entró 10 ene, 10:15 · sin dato");
    expect(recent(7, { entry: null })).toBe("sin dato");
  });
});
