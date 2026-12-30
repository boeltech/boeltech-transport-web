import { describe, expect, it, vi } from "vitest";
import type { Map as MapboxMap } from "mapbox-gl";
import { GeofenceCircleLayer, type GeofenceCircle } from "./GeofenceCircleLayer";

let theme = "claro";
vi.mock("@shared/geolocation/mapboxThemeColors", () => ({
  getMapThemeColor: (token: string) => `${theme}${token}`,
}));

function fakeMap() {
  const sources = new Map<
    string,
    { data: GeoJSON.FeatureCollection; setData: (d: GeoJSON.FeatureCollection) => void }
  >();
  const layers: { id: string; paint: Record<string, unknown> }[] = [];
  let onStyle = () => {};
  const setData = vi.fn();
  const addSource = vi.fn(
    (id: string, source: { data: GeoJSON.FeatureCollection }) =>
      sources.set(id, { data: source.data, setData }),
  );
  return {
    layers,
    setData,
    addSource,
    data: () => sources.get("geofence-circles")?.data,
    /** Mapbox borra fuentes y capas propias al cambiar de estilo. */
    loadStyle: () => {
      sources.clear();
      layers.length = 0;
      onStyle();
    },
    map: {
      on: (_: string, fn: () => void) => (onStyle = fn),
      off: vi.fn(),
      getSource: (id: string) => sources.get(id),
      addSource,
      addLayer: (layer: (typeof layers)[number]) => layers.push(layer),
    } as unknown as MapboxMap,
  };
}

const circle = (
  id: string,
  state: GeofenceCircle["state"],
  unfilled?: boolean,
): GeofenceCircle => ({ id, state, unfilled, lng: -100.95, lat: 25.54, radiusM: 200 });

describe("GeofenceCircleLayer", () => {
  it("cambiar de tema repone los círculos con los colores nuevos", () => {
    theme = "claro";
    const fake = fakeMap();
    const layer = new GeofenceCircleLayer(fake.map);
    layer.update([circle("a", "selected"), circle("b", "rest", true)]);
    expect(fake.data()).toBeUndefined();

    fake.loadStyle();
    const count = fake.layers.length;
    expect(fake.data()?.features.map((f) => f.properties)).toEqual([
      { state: "selected", fillOpacity: 0.14 },
      { state: "rest", fillOpacity: 0 },
    ]);

    theme = "oscuro";
    fake.loadStyle();
    expect(fake.layers).toHaveLength(count);
    expect(fake.data()?.features).toHaveLength(2);
    expect(JSON.stringify(fake.layers)).toContain("oscuro--primary");
    expect(JSON.stringify(fake.layers)).not.toContain("claro--");
  });

  it("Mapbox no simplifica el anillo: el círculo se ve redondo", () => {
    const fake = fakeMap();
    new GeofenceCircleLayer(fake.map);
    fake.loadStyle();
    expect(fake.addSource.mock.lastCall?.[1]).toMatchObject({ tolerance: 0 });
  });

  it("solo manda datos cuando cambian los círculos", () => {
    const fake = fakeMap();
    const layer = new GeofenceCircleLayer(fake.map);
    fake.loadStyle();
    layer.update([circle("a", "rest")]);
    layer.update([circle("a", "rest")]);
    expect(fake.setData).toHaveBeenCalledTimes(1);
  });

  it("el relleno va debajo de los trazos; anterior e inválido no llevan relleno", () => {
    const fake = fakeMap();
    const layer = new GeofenceCircleLayer(fake.map);
    layer.update([
      circle("a", "previous"),
      circle("b", "invalid"),
      circle("c", "crossing"),
    ]);
    fake.loadStyle();
    expect(fake.layers[0].id).toBe("geofence-circles-fill");
    expect(
      fake.data()?.features.map((f) => f.properties?.fillOpacity),
    ).toEqual([0, 0, 0.08]);
    expect(
      fake.layers.find((l) => l.id === "geofence-circles-previous-2")?.paint,
    ).toMatchObject({ "line-dasharray": [3, 2.5] });
  });
});
