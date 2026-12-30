import { describe, expect, it } from "vitest";
import {
  circleDiameterPx,
  circleRing,
  crossingCircles,
  isCircleVisible,
} from "./geofenceGeometry";

const planta = { lng: -100.95, lat: 25.54, radiusM: 200 };

describe("geofenceGeometry", () => {
  it("200 m a zoom 16 miden 371 px (± 2 %)", () => {
    const px = circleDiameterPx(planta, 16);
    expect(px).toBeGreaterThan(371 * 0.98);
    expect(px).toBeLessThan(371 * 1.02);
  });

  it("el círculo se dibuja desde 48 px; con 47.9, no", () => {
    const perMeter = circleDiameterPx({ ...planta, radiusM: 1 }, 12);
    const isDrawn = (px: number) =>
      isCircleVisible({ ...planta, radiusM: px / perMeter }, 12);
    expect([isDrawn(48), isDrawn(47.9)]).toEqual([true, false]);
  });

  it("se cruzan si la distancia es menor que la suma de radios; primero la más cercana", () => {
    // Un grado de latitud son 111,195 m.
    const at = (id: string, meters: number, radiusM = 200) => ({
      id,
      lng: planta.lng,
      lat: planta.lat + meters / 111_194.93,
      radiusM,
    });
    const others = [at("399", 399), at("401", 401), at("lejos", 1100, 1000), at("50", 50)];
    expect(crossingCircles(planta, others).map((c) => c.id)).toEqual([
      "50",
      "399",
      "lejos",
    ]);
  });

  it("anillo cerrado de 128 lados, todos a la distancia del radio", () => {
    const ring = circleRing(planta);
    expect(ring).toHaveLength(129);
    expect(ring[128]).toEqual(ring[0]);
    const rad = Math.PI / 180;
    for (const [lng, lat] of ring) {
      const h =
        Math.sin(((lat - planta.lat) * rad) / 2) ** 2 +
        Math.cos(lat * rad) *
          Math.cos(planta.lat * rad) *
          Math.sin(((lng - planta.lng) * rad) / 2) ** 2;
      expect(2 * 6_371_000 * Math.asin(Math.sqrt(h))).toBeCloseTo(200, 3);
    }
  });
});
