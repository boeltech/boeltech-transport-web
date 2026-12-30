import { describe, expect, it } from "vitest";

import { StopType } from "@features/trips/domain";

import {
  buildEventMarkers,
  buildStopMarkers,
  collectMapBounds,
} from "./trackingMapHelpers";

describe("buildStopMarkers", () => {
  it("F9h: label = Lugar; sublabel no repite city comercial contaminada", () => {
    const markers = buildStopMarkers([
      {
        id: "d1",
        sequenceOrder: 2,
        stopType: [StopType.DESTINATION],
        locationName: "Vórtice",
        city: "Nissan Aguascalientes",
        address: "Calle Industrial 10",
        street: "Calle Industrial",
        exteriorNumber: "10",
        latitude: 21.88,
        longitude: -102.29,
      } as never,
    ]);

    expect(markers).toHaveLength(1);
    expect(markers[0]?.label).toBe("Vórtice");
    expect(markers[0]?.sublabel).toMatch(/Calle Industrial/);
    expect(markers[0]?.sublabel).not.toMatch(/Nissan/i);
  });
});

describe("buildEventMarkers — coordenadas por permiso", () => {
  it("null o ausente no generan punto; el mapa encuadra solo las paradas", () => {
    const markers = buildEventMarkers([
      { id: "e1", latitude: null, longitude: null },
      { id: "e2" },
    ] as never);
    expect(markers).toEqual([]);

    const stops = buildStopMarkers([
      { id: "a", locationName: "A", latitude: 21, longitude: -102 },
      { id: "b", locationName: "B", latitude: 25, longitude: -100 },
    ] as never);
    expect(collectMapBounds(stops, markers, null)).toEqual([
      [-102, 21],
      [-100, 25],
    ]);
  });

  it("con coordenadas, el punto se anuncia «Evento con ubicación»", () => {
    expect(
      buildEventMarkers([
        { id: "e1", eventType: "stop_arrived", latitude: 21, longitude: -102 },
      ] as never),
    ).toEqual([
      { id: "e1", latitude: 21, longitude: -102, label: "Evento con ubicación" },
    ]);
  });
});
