import { describe, expect, it } from "vitest";

import { TripStatus, type Trip } from "@features/trips/domain";
import type { ApiStopTime } from "@features/trips/infrastructure/api/stop-times-mappers";
import {
  EMPTY_TIME,
  pendingReport,
  registeredTime,
} from "@features/trips/test/stopTimesFixture";
import {
  atClose,
  closedTripFields,
  switchOffClosedFields,
} from "@features/trips/test/closedTripFixture";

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

const closedTrip = (...times: Parameters<typeof closedTripFields>) =>
  makeTrip(closedTripFields(...times));
const switchOffClosedTrip = () => makeTrip(switchOffClosedFields());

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

  it("del cierre: conserva la etiqueta y calcula, como antes", () => {
    const trip = closedTrip(atClose("trip_close"));
    const arrival = buildScheduleComparisonRows(trip)[1];
    expect(arrival.actualSource).toBe("Hora del cierre");
    expect(arrival.actual).toBe("12 ene 2027, 18:30");
    expect(arrival.difference).toMatch(/3 h 10 min después/);
    expect(buildScheduleFooterText(trip)).toMatch(/Duración.* 11 h/);
  });

  it("cerrado con el interruptor apagado: sin horas por revisar, igual que del cierre", () => {
    const trip = switchOffClosedTrip();
    const [departure, arrival] = buildScheduleComparisonRows(trip);
    expect(departure).toMatchObject({
      actualSource: null,
      difference: "30 min después",
    });
    expect(arrival).toMatchObject({
      actualSource: "Hora del cierre",
      difference: "3 h 10 min después",
    });
    expect(buildScheduleFooterText(trip)).toMatch(/Duración.* 11 h/);
  });

  it.each([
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
  ])("llegada %s: no se calcula", (_name, time, expected) => {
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
