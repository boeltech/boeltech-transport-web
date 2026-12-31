import { describe, expect, it } from "vitest";

import { TripStatus, type Trip } from "@features/trips/domain";
import { mapApiStop } from "@features/trips/infrastructure/api/mappers";
import type { ApiStopTime } from "@features/trips/infrastructure/api/stop-times-mappers";
import {
  apiStops,
  EMPTY_TIME,
  inRouteTimes,
  mx,
  pendingReport,
  registeredTime,
} from "@features/trips/test/stopTimesFixture";

import {
  buildScheduleComparisonRows,
  buildScheduleFooterText,
  formatScheduleDifference,
} from "./buildScheduleComparisonRows";

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "t1",
    status: TripStatus.IN_PROGRESS,
    scheduledDeparture: new Date("2026-05-28T12:00:00.000Z"),
    scheduledArrival: new Date("2026-05-28T20:00:00.000Z"),
    actualDeparture: new Date("2026-05-28T12:05:00.000Z"),
    actualArrival: null,
    mileage: { start: 72315, end: null },
    totalDistRec: 352,
    ...overrides,
  } as Trip;
}

/** Viaje cerrado a las 18:30; la hora del viaje es la del cierre. */
function closedTrip(
  arrival: ApiStopTime,
  departure: ApiStopTime = registeredTime("07:30", "Tomás Vega"),
): Trip {
  const times = inRouteTimes();
  return makeTrip({
    status: TripStatus.COMPLETED,
    scheduledDeparture: new Date(mx("07:00")),
    scheduledArrival: new Date(mx("15:20")),
    actualDeparture: new Date(mx("07:10")),
    actualArrival: new Date(mx("18:30")),
    stops: apiStops(
      {
        ...times,
        origin: { ...times.origin, departure },
        destination: { arrival, departure: EMPTY_TIME },
      },
      "completed",
    ).map(mapApiStop),
  });
}

const atClose = (source: ApiStopTime["source"]): ApiStopTime => ({
  ...EMPTY_TIME,
  at: mx("18:30"),
  source,
});

describe("con el origen de la hora", () => {
  it("registrada: usa la de la parada, con diferencia y duración", () => {
    const trip = closedTrip(registeredTime("15:30", "Irene Salas"));
    const [departure, arrival] = buildScheduleComparisonRows(trip);
    expect(departure.actual).toMatch(/^12 ene 2027, 07:30$/);
    expect(departure.difference).toMatch(/30 min después/);
    expect(arrival.actual).toMatch(/^12 ene 2027, 15:30$/);
    expect(arrival.difference).toMatch(/10 min después/);
    expect(buildScheduleFooterText(trip)).toMatch(/Duración.* 8 h/);
  });

  it.each([
    ["del cierre", atClose("trip_close"), /^Hora del cierre 12 ene 2027, 18:30$/],
    [
      "calculada",
      atClose("calculated_at_close"),
      /^Calculada al cerrar 12 ene 2027, 18:30$/,
    ],
    [
      "sin confirmar",
      {
        ...atClose("trip_close"),
        report: pendingReport({ status: "unconfirmed" }),
      },
      /^Llegada sin confirmar 12 ene 2027, 10:15$/,
    ],
    [
      "por revisar",
      { ...EMPTY_TIME, report: pendingReport() },
      /^Llegada por revisar 12 ene 2027, 10:15$/,
    ],
    [
      "por confirmar, sin hora",
      { at: null, source: null, report: { status: "unconfirmed" } } as ApiStopTime,
      /^Llegada por confirmar$/,
    ],
    ["sin hora", EMPTY_TIME, /^—$/],
  ])("llegada %s: no pasa por real", (_name, time, expected) => {
    const trip = closedTrip(time);
    const arrival = buildScheduleComparisonRows(trip)[1];
    expect(
      [arrival.actualSource, arrival.actual].filter(Boolean).join(" "),
    ).toMatch(expected);
    expect(arrival.difference).toBe("—");
    expect(buildScheduleFooterText(trip) ?? "").not.toMatch(/Duración/);
  });

  it("salida del origen sin registrar: no usa la del viaje ni la programada", () => {
    const trip = closedTrip(
      registeredTime("15:30", "Irene Salas"),
      EMPTY_TIME,
    );
    const departure = buildScheduleComparisonRows(trip)[0];
    expect(departure.actual).toBe("—");
    expect(departure.difference).toBe("—");
    expect(buildScheduleFooterText(trip) ?? "").not.toMatch(/Duración/);
  });

  it("paradas sin `times`: la hora del viaje, como antes", () => {
    const closed = closedTrip(atClose("trip_close"));
    const trip = {
      ...closed,
      stops: closed.stops?.map((stop) => ({ ...stop, times: undefined })),
    } as Trip;
    const [departure, arrival] = buildScheduleComparisonRows(trip);
    expect(departure.actual).toMatch(/07:10$/);
    expect(arrival.actual).toMatch(/^12 ene 2027, 18:30$/);
    expect(arrival.difference).toMatch(/después/);
    expect(buildScheduleFooterText(trip)).toMatch(/Duración/);
  });
});

describe("buildScheduleComparisonRows", () => {
  it("arma filas Salida/Llegada con diferencia y odómetro", () => {
    const rows = buildScheduleComparisonRows(makeTrip());
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe("departure");
    expect(rows[0].difference).toMatch(/5 min después/);
    expect(rows[0].mileageKm).toBe("72,315");
    expect(rows[1].id).toBe("arrival");
    expect(rows[1].actual).toBe("—");
    expect(rows[1].mileageKm).toBe("—");
  });

  it("formatScheduleDifference: a tiempo / antes / vacío", () => {
    const base = new Date("2026-05-28T12:00:00.000Z");
    expect(formatScheduleDifference(base, base)).toBe("A tiempo");
    expect(
      formatScheduleDifference(base, new Date("2026-05-28T11:50:00.000Z")),
    ).toMatch(/antes/);
    expect(formatScheduleDifference(base, null)).toBe("—");
  });

  it("footer con recorrido real y duración; sin Planeado (RP-7)", () => {
    const footer = buildScheduleFooterText(
      makeTrip({
        actualArrival: new Date("2026-05-28T20:20:00.000Z"),
        mileage: { start: 1000, end: 1358 },
      }),
    );
    expect(footer).toMatch(/Recorrido real 358 km/);
    expect(footer).not.toMatch(/Planeado/);
    expect(footer).toMatch(/Duración/);
  });
});
