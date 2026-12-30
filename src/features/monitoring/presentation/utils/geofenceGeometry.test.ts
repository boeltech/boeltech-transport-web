import { describe, expect, it } from "vitest";
import { circleDiameterPx, circleRing } from "./geofenceGeometry";

const planta = { lng: -100.95, lat: 25.54, radiusM: 200 };

describe("geofenceGeometry", () => {
  it("200 m a zoom 16 miden 371 px (± 2 %)", () => {
    const px = circleDiameterPx(planta, 16);
    expect(px).toBeGreaterThan(371 * 0.98);
    expect(px).toBeLessThan(371 * 1.02);
  });

  it("anillo cerrado de 64 lados, todos a la distancia del radio", () => {
    const ring = circleRing(planta);
    expect(ring).toHaveLength(65);
    expect(ring[64]).toEqual(ring[0]);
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
