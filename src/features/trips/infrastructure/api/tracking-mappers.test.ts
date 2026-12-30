import { describe, expect, it } from "vitest";

import { getFalseTripDeclaredTimelineMeta } from "../../presentation/components/trip-tracking/trackingEventDisplay";
import { mapApiTrackingEvent, mapApiTrackingTimeline } from "./tracking-mappers";
import type {
  ApiTrackingEventResponse,
  ApiTrackingTimelineResponse,
} from "./tracking-types";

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

describe("coordenadas recortadas por el API (sin permiso de ubicación)", () => {
  const baseEvent: ApiTrackingEventResponse = {
    id: "e1",
    tenant_id: "t",
    trip_id: "trip-1",
    stop_id: "s1",
    event_type: "stop_arrived",
    event_category: "operational",
    occurred_at: "2026-12-28T20:30:00Z",
    recorded_at: "2026-12-28T20:30:00Z",
    captured_via: "web",
    idempotency_key: null,
  };
  const timelineWith = (
    lastKnown: ApiTrackingTimelineResponse["map"]["last_known_position"],
  ) =>
    mapApiTrackingTimeline({
      trip: { id: "trip-1", trip_code: "TRP-1", status: "in_progress" },
      progress: {},
      stops: [],
      events: [baseEvent],
      status_history: [],
      map: { route_geojson: null, last_known_position: lastKnown },
    } as unknown as ApiTrackingTimelineResponse);

  it.each([
    ["null", { latitude: null, longitude: null, accuracy_meters: null }],
    ["ausente", {}],
  ])("evento con coordenadas en %s: queda en null", (_case, coords) => {
    expect(mapApiTrackingEvent({ ...baseEvent, ...coords })).toMatchObject({
      latitude: null,
      longitude: null,
      accuracyMeters: null,
    });
  });

  it.each([
    ["null", null],
    ["ausente", undefined],
    [
      "con coordenadas en null",
      {
        latitude: null,
        longitude: null,
        occurred_at: "2026-12-28T20:30:00Z",
        event_id: "e1",
      },
    ],
    [
      "sin los campos de coordenadas",
      { occurred_at: "2026-12-28T20:30:00Z", event_id: "e1" },
    ],
  ])("última posición %s: no hay posición", (_case, lastKnown) => {
    expect(timelineWith(lastKnown).map.lastKnownPosition).toBeNull();
  });

  it("con permiso conserva la última posición", () => {
    expect(
      timelineWith({
        latitude: 21.88,
        longitude: -102.29,
        occurred_at: "2026-12-28T20:30:00Z",
        accuracy_meters: 12,
        event_id: "e1",
      }).map.lastKnownPosition,
    ).toMatchObject({ latitude: 21.88, longitude: -102.29, accuracyMeters: 12 });
  });
});
