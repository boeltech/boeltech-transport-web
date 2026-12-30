import { describe, expect, it } from "vitest";
import {
  circleFramePadding,
  legendCorner,
  pointsFramePadding,
  touchesLegend,
} from "./geofenceFraming";
import { circleDiameterPx } from "./geofenceGeometry";

const MAX_ZOOM = 16;
const frame = { width: 880, height: 759, padding: 72 };
const legend = legendCorner(frame.height);
const planta = (radiusM: number) => ({ lng: -100.95, lat: 25.54, radiusM });
const even = { top: 72, right: 72, bottom: 72, left: 72 };

describe("encuadre con leyenda", () => {
  it("con 200 m no la toca y el margen queda parejo", () => {
    expect(circleFramePadding(frame, planta(200), MAX_ZOOM, legend)).toEqual(even);
  });

  it.each([300, 350, 1000])("con %i m el círculo queda libre de la leyenda", (radiusM) => {
    const padding = circleFramePadding(frame, planta(radiusM), MAX_ZOOM, legend);
    expect(padding.bottom).toBeGreaterThan(even.bottom);
    const free = frame.height - padding.top - padding.bottom;
    const radius = Math.min(circleDiameterPx(planta(radiusM), MAX_ZOOM), free) / 2;
    const y = padding.top + free / 2;
    expect(touchesLegend(frame.width / 2, y, radius, legend)).toBe(false);
  });

  it("solo deja margen a la leyenda si taparía un marcador", () => {
    const northEast = { lng: -99, lat: 26 };
    const southEast = { lng: -99, lat: 19 };
    const southWest = { lng: -104, lat: 19 };
    const padding = (points: (typeof northEast)[]) =>
      pointsFramePadding(frame, points, 14, legend).bottom;
    expect(padding([northEast, southWest])).toBeGreaterThan(even.bottom);
    expect(padding([{ lng: -104, lat: 26 }, southEast])).toBe(even.bottom);
    expect(pointsFramePadding(frame, [northEast, southWest], 14, null)).toEqual(even);
  });

  it("una leyenda más alta de lo previsto también cuenta, y nunca pide más de medio mapa", () => {
    const tall = legendCorner(759, { offsetWidth: 320, offsetHeight: 200 });
    expect(tall).toEqual({ right: 336, top: 515 });
    const low = { width: 500, height: 300, padding: 72 };
    const { bottom } = circleFramePadding(low, planta(1000), MAX_ZOOM, legendCorner(300));
    expect(bottom).toBe(150);
  });
});
