import { describe, expect, it } from "vitest";

import {
  buildOpsDayAllHref,
  buildOpsDayBucketHref,
  formatOpsDayDelaySubtext,
  formatOpsDayHour,
  opsDayApproximateTotal,
  opsDayStatusLabel,
  resolveOpsDayHour,
  resolveOpsDayRowBucket,
} from "./opsDayDisplay";
import type { TripOpsDayItem } from "@features/trips/domain";

const baseItem: TripOpsDayItem = {
  id: "1",
  tripCode: "V-1",
  originCity: "Qro",
  destinationCity: "CDMX",
  status: "scheduled",
  scheduledDeparture: "2026-11-17T17:00:00.000Z",
  scheduledArrival: null,
  actualDeparture: null,
  actualArrival: null,
  delayKind: null,
  delayMs: null,
  driverFullName: null,
  vehicleUnitNumber: null,
};

describe("opsDayDisplay", () => {
  it("formatOpsDayDelaySubtext D33", () => {
    expect(formatOpsDayDelaySubtext("departure", 0)).toBe(
      "salida · no ha salido",
    );
    expect(formatOpsDayDelaySubtext("arrival", 30 * 60_000)).toBe(
      "llegada · <1 h tarde",
    );
    expect(formatOpsDayDelaySubtext("arrival", 2 * 3_600_000)).toBe(
      "llegada · 2 h tarde",
    );
  });

  it("resolveOpsDayRowBucket prioriza retraso", () => {
    expect(
      resolveOpsDayRowBucket({
        ...baseItem,
        status: "in_progress",
        delayKind: "arrival",
        delayMs: 3_600_000,
      }),
    ).toBe("overdue");
    expect(resolveOpsDayRowBucket(baseItem)).toBe("departing");
  });

  describe("viaje cerrado: de dónde salió la llegada", () => {
    const at = "2026-11-18T00:30:00.000Z";
    const closed: TripOpsDayItem = {
      ...baseItem,
      status: "completed",
      scheduledArrival: "2026-11-17T21:20:00.000Z",
      actualArrival: at,
    };

    it.each([
      ["registrada", "registered", at, "llegó", "Llegó"],
      ["del cierre", "trip_close", at, "Hora del cierre", "Completado"],
      [
        "calculada",
        "calculated_at_close",
        at,
        "Calculada al cerrar",
        "Completado",
      ],
      [
        "sin confirmar, sin la hora del cierre",
        "unconfirmed",
        null,
        "Llegada sin confirmar",
        "Completado",
      ],
      ["sin hora", null, null, null, "Completado"],
      ["API anterior", undefined, at, "llegó", "Llegó"],
    ] as const)("%s", (_name, actualArrivalSource, iso, hint, status) => {
      const item = { ...closed, actualArrivalSource };
      expect(resolveOpsDayHour(item, "arrived")).toEqual({ iso, hint });
      expect(opsDayStatusLabel(item, "arrived")).toBe(status);
    });

    it("lleva fecha solo si llegó otro día, según el día de México", () => {
      const nextDay = "2026-11-18";
      expect(formatOpsDayHour(at, "arrived", "2026-11-17")).toMatch(
        /^06:30\sp\.\s?m\.$/,
      );
      expect(formatOpsDayHour(at, "arrived", nextDay)).toMatch(
        /^17 nov, 06:30\sp\.\s?m\.$/,
      );
      expect(formatOpsDayHour(at, "in_progress", nextDay)).toMatch(/^06:30/);
      expect(formatOpsDayHour(null, "arrived", nextDay)).toBe("—");
    });

    it("API anterior sin llegada: la programada, como hoy", () => {
      expect(
        resolveOpsDayHour({ ...closed, actualArrival: null }, "arrived"),
      ).toEqual({ iso: closed.scheduledArrival, hint: "llegó" });
    });

    it("en los demás estados el origen no cambia la hora ni el estado", () => {
      const running: TripOpsDayItem = {
        ...closed,
        status: "in_progress",
        actualArrival: null,
        actualDepartureSource: "registered",
        actualArrivalSource: null,
      };
      expect(resolveOpsDayHour(running, "in_progress")).toEqual({
        iso: closed.scheduledArrival,
        hint: "llegada estimada",
      });
      expect(opsDayStatusLabel(running, "in_progress")).toBe("En ruta");
    });
  });

  it("hrefs de franja y total aproximado", () => {
    expect(buildOpsDayAllHref("2026-11-17")).toBe("/trips?opsDay=2026-11-17");
    expect(buildOpsDayBucketHref("overdue", "2026-11-17")).toBe(
      "/trips?overdue=1",
    );
    expect(opsDayApproximateTotal({ departing: 5, inProgress: 7, overdue: 2, arrived: 3 })).toBe(
      15,
    );
  });
});
