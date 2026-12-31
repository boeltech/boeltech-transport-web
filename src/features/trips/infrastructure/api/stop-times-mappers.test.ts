import { describe, expect, it } from "vitest";

import {
  apiEvent,
  apiStop,
  EMPTY_TIME,
  mx,
  pendingReport,
  registeredTime,
  REPORT_IDS,
  STOP_IDS,
} from "../../test/stopTimesFixture";
import { mapApiStop } from "./mappers";
import { mapApiTrackingEvent } from "./tracking-mappers";

describe("mapApiStop · times", () => {
  it("sin times deja la parada como antes", () => {
    const stop = mapApiStop(
      apiStop({ actual_arrival: mx("09:25"), actual_departure: mx("10:30") }),
    );
    expect(stop).not.toHaveProperty("times");
    expect(stop.actualArrival).toEqual(new Date(mx("09:25")));
    expect(stop.actualDeparture).toEqual(new Date(mx("10:30")));
  });

  it("mapea el reporte por revisar con su choque y sus límites", () => {
    const stop = mapApiStop(
      apiStop({
        times: {
          arrival: { ...EMPTY_TIME, report: pendingReport() },
          departure: EMPTY_TIME,
        },
      }),
    );
    expect(stop.actualArrival).toBeNull();
    expect(stop.times?.arrival.report).toMatchObject({
      id: REPORT_IDS.pending,
      status: "pending",
      reportedAt: new Date(mx("10:15")),
      canResolve: true,
      canAccept: false,
      conflict: {
        reason: "before_previous",
        stopId: STOP_IDS.second,
        stopName: "Bodega Lindero",
        kind: "departure",
        at: new Date(mx("10:30")),
      },
      correction: { allowed: true, minAt: new Date(mx("10:30")), maxAt: null },
    });
  });

  it("la hora por revisar que el conductor recibe en actual_* no se toma como real", () => {
    const stop = mapApiStop(
      apiStop({
        actual_arrival: mx("10:15"),
        times: {
          arrival: {
            ...EMPTY_TIME,
            report: {
              id: REPORT_IDS.pending,
              status: "pending",
              reported_at: mx("10:15"),
            },
          },
          departure: EMPTY_TIME,
        },
      }),
    );
    expect(stop.actualArrival).toBeNull();
    expect(stop.times?.arrival.report).toMatchObject({
      canResolve: false,
      canAccept: false,
      conflict: null,
      correction: null,
    });
  });

  it("el cliente recibe solo el estado", () => {
    const stop = mapApiStop(
      apiStop({
        times: {
          arrival: { at: null, source: null, report: { status: "pending" } },
          departure: { at: mx("10:30"), source: "registered" },
        },
      }),
    );
    expect(stop.times?.arrival.report).toMatchObject({
      id: null,
      reportedAt: null,
    });
    expect(stop.times?.departure).toMatchObject({
      registeredByName: null,
      correction: null,
      report: null,
    });
  });

  it("conserva el origen de la hora", () => {
    const stop = mapApiStop(
      apiStop({
        times: {
          arrival: registeredTime("10:25", "", {
            source: "calculated_at_close",
          }),
          departure: EMPTY_TIME,
        },
      }),
    );
    expect(stop.times?.arrival.source).toBe("calculated_at_close");
  });
});

describe("mapApiTrackingEvent · corrección", () => {
  it("sin corrección no agrega campos", () => {
    const event = mapApiTrackingEvent(apiEvent());
    expect(event).not.toHaveProperty("correction");
    expect(event).not.toHaveProperty("replaced");
    expect(event).not.toHaveProperty("pendingReview");
  });

  it("mapea la corrección, el reemplazo y el acuse por revisar", () => {
    expect(
      mapApiTrackingEvent(
        apiEvent({
          correction: {
            previous_occurred_at: mx("09:25"),
            from: "event",
            reason: "Se capturó tarde",
          },
        }),
      ).correction,
    ).toEqual({
      previousOccurredAt: new Date(mx("09:25")),
      from: "event",
      reason: "Se capturó tarde",
    });
    expect(mapApiTrackingEvent(apiEvent({ replaced: true })).replaced).toBe(true);
    expect(
      mapApiTrackingEvent(apiEvent({ review: { status: "pending" } }))
        .pendingReview,
    ).toBe(true);
  });
});
