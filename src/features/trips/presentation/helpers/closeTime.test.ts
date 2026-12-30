import { describe, expect, it } from "vitest";

import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  proposeArrivalTimeLocal,
  resolveCloseTimeApiError,
  validateCloseTime,
} from "./closeTime";

/** 28 dic 2026 en Ciudad de México (UTC-6). */
const mx = (time: string, day = "28") =>
  new Date(`2026-12-${day}T${time}:00-06:00`);
const now = new Date("2026-12-28T20:30:42-06:00");
const check = (
  time: string,
  references: Parameters<typeof validateCloseTime>[1] = {},
) => validateCloseTime(mx(time).toISOString(), references, "false_trip", now);
const checkArrival = (
  time: string,
  references: Parameters<typeof validateCloseTime>[1] = {},
) => validateCloseTime(mx(time).toISOString(), references, "arrival", now);

const originArrival = {
  stops: [{ stopType: ["origin" as const], actualArrival: mx("20:10"), actualDeparture: null }],
};
const dispatch = {
  eventType: "trip_dispatched" as const,
  occurredAt: mx("19:00"),
};

describe("validateCloseTime · viaje en falso", () => {
  it("salida programada 21:00, llegada 20:10, son las 20:30", () => {
    expect(check("20:30", originArrival)).toBeNull();
    expect(check("20:40", originArrival)).toBeNull();
    expect(check("21:01", originArrival)).toBe(
      "La hora no puede ser futura. Escribe la hora en que ocurrió.",
    );
    expect(check("20:09", originArrival)).toMatch(
      /^La hora de cierre no puede ser anterior a lo último registrado en una parada \(28.*08:10.*\)\.$/,
    );
  });

  it("usa lo más reciente entre la salida real y las paradas", () => {
    const departed = { actualDeparture: mx("08:00") };
    expect(check("07:59", departed)).toMatch(/anterior a la salida real del viaje \(/);
    const withStop = {
      ...departed,
      stops: [{ stopType: ["pickup" as const], actualArrival: mx("12:00"), actualDeparture: null }],
    };
    expect(check("10:00", withStop)).toMatch(/lo último registrado en una parada/);
    expect(check("12:00", withStop)).toBeNull();
  });

  it("el despacho solo cuenta si no hay salida ni paradas", () => {
    expect(check("18:59", { events: [dispatch] })).toMatch(/anterior al despacho del viaje \(/);
    expect(
      check("18:30", { actualDeparture: mx("18:00"), events: [dispatch] }),
    ).toBeNull();
  });

  it("sin referencias no hay mínimo, e ignora una referencia futura", () => {
    expect(check("01:00")).toBeNull();
    expect(
      check("20:30", { stops: [{ stopType: ["pickup"], actualArrival: mx("23:00"), actualDeparture: null }] }),
    ).toBeNull();
  });

  it("compara al minuto", () => {
    const at = new Date("2026-12-28T20:10:45-06:00");
    expect(check("20:10", { actualDeparture: at })).toBeNull();
  });
});

describe("validateCloseTime · cierre rápido y llegada (QT-1)", () => {
  const stop = (time: string, type: "origin" | "pickup" = "pickup") => ({
    stopType: [type],
    actualArrival: mx(time),
    actualDeparture: null,
  });

  it("pide un minuto después de la salida real, comparado al minuto", () => {
    const departed = { actualDeparture: new Date("2026-12-28T20:10:45-06:00") };
    expect(checkArrival("20:10", departed)).toMatch(
      /^La hora de cierre debe ser al menos un minuto después de la salida real del viaje \(28.*\)\.$/,
    );
    expect(checkArrival("20:11", departed)).toBeNull();
  });

  it("sin salida real usa lo más reciente entre el despacho y la llegada al origen", () => {
    expect(checkArrival("19:00", { events: [dispatch] })).toMatch(
      /un minuto después del despacho del viaje \(/,
    );
    const both = { events: [dispatch], stops: [stop("20:10", "origin")] };
    expect(checkArrival("20:10", both)).toMatch(
      /un minuto después de la llegada al origen \(/,
    );
    expect(checkArrival("20:11", both)).toBeNull();
    expect(
      checkArrival("19:00", { events: [dispatch], stops: [stop("18:00", "origin")] }),
    ).toMatch(/despacho/);
  });

  it("acepta el mismo minuto que otra parada, no uno anterior", () => {
    const references = { actualDeparture: mx("19:00"), stops: [stop("20:10")] };
    expect(checkArrival("20:10", references)).toBeNull();
    expect(checkArrival("20:09", references)).toMatch(/lo último registrado en una parada/);
    expect(
      checkArrival("20:10", { ...references, actualDeparture: mx("20:10") }),
    ).toMatch(/salida real/);
  });
});

describe("proposeArrivalTimeLocal", () => {
  it.each([
    ["sin salida", undefined, now, "2026-12-28T20:30"],
    ["salida anterior", mx("20:29"), now, "2026-12-28T20:30"],
    ["mismo minuto", mx("20:30"), now, "2026-12-28T20:31"],
    ["fin del día", mx("23:59"), new Date(mx("23:59").getTime() + 5000), "2026-12-29T00:00"],
  ])("%s", (_name, actualDeparture, at, expected) => {
    expect(proposeArrivalTimeLocal({ actualDeparture }, at)).toBe(expected);
  });

  it("la propuesta siempre pasa la validación", () => {
    const references = { actualDeparture: mx("20:30") };
    expect(checkArrival("20:31", references)).toBeNull();
  });
});

describe("resolveCloseTimeApiError", () => {
  it("solo reconoce los dos códigos de la hora", () => {
    expect(
      resolveCloseTimeApiError(new ApiError("x", 400, "CLOSE_TIME_IN_FUTURE")),
    ).toMatch(/no puede ser futura/);
    expect(
      resolveCloseTimeApiError(new ApiError("Mínimo", 400, "CLOSE_TIME_BEFORE_FLOOR")),
    ).toBe("Mínimo");
    expect(
      resolveCloseTimeApiError(new ApiError("km", 400, "INVALID_FINISH_DATA")),
    ).toBeNull();
  });
});
