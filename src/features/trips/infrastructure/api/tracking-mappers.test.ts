import { describe, expect, it } from "vitest";

import { getFalseTripDeclaredTimelineMeta } from "../../presentation/components/trip-tracking/trackingEventDisplay";
import { mapApiTrackingEvent } from "./tracking-mappers";

describe("mapApiTrackingEvent — portal sin detalle del viaje en falso", () => {
  it("sin causa, kilometraje ni autor: conserva la hora y no muestra detalle", () => {
    const event = mapApiTrackingEvent({
      id: "e1",
      tenant_id: "t",
      trip_id: "trip-1",
      stop_id: null,
      event_type: "false_trip_declared",
      event_category: "operational",
      occurred_at: "2026-12-28T20:30:00Z",
      recorded_at: "2026-12-28T20:30:00Z",
      latitude: null,
      longitude: null,
      accuracy_meters: null,
      captured_via: "web",
      idempotency_key: null,
    });
    expect(event).toMatchObject({
      mileage: null,
      notes: null,
      capturedBy: null,
      capturedByName: null,
      payload: {},
    });
    expect(event.occurredAt.toISOString()).toBe("2026-12-28T20:30:00.000Z");
    expect(getFalseTripDeclaredTimelineMeta(event, null)).toEqual([]);
  });
});
