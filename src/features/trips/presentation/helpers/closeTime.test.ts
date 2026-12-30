import { describe, expect, it } from "vitest";

import { ApiError } from "@shared/api/interceptors/error-handler";
import { resolveCloseTimeApiError, validateCloseTime } from "./closeTime";

/** 28 dic 2026 en Ciudad de México (UTC-6). */
const mx = (time: string, day = "28") =>
  new Date(`2026-12-${day}T${time}:00-06:00`);
const now = new Date("2026-12-28T20:30:42-06:00");
const check = (
  time: string,
  references: Parameters<typeof validateCloseTime>[1] = {},
) => validateCloseTime(mx(time).toISOString(), references, now);

const originArrival = {
  stops: [{ actualArrival: mx("20:10"), actualDeparture: null }],
};
const dispatch = {
  eventType: "trip_dispatched" as const,
  occurredAt: mx("19:00"),
};

describe("validateCloseTime", () => {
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
      stops: [{ actualArrival: mx("12:00"), actualDeparture: null }],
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
      check("20:30", { stops: [{ actualArrival: mx("23:00"), actualDeparture: null }] }),
    ).toBeNull();
  });

  it("compara al minuto", () => {
    const at = new Date("2026-12-28T20:10:45-06:00");
    expect(check("20:10", { actualDeparture: at })).toBeNull();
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
