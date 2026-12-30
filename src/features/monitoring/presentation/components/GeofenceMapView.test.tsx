import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FleetVehiclePosition, Geofence } from "../../domain";
import { buildFleetUnits } from "../utils/fleetUnits";
import { GeofenceMapView, type GeofenceMapViewProps } from "./GeofenceMapView";

type Listener = () => void;
const { state, fitBounds, offsets } = vi.hoisted(() => ({
  state: { zoom: 5, fire: (_event: string): void => {} },
  fitBounds: vi.fn(),
  offsets: new WeakMap<HTMLElement, [number, number]>(),
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private readonly listeners = new Map<string, Set<Listener>>();
    readonly touchZoomRotate = { disableRotation: () => {} };
    readonly fitBounds = fitBounds;
    constructor() {
      state.fire = (event) =>
        [...(this.listeners.get(event) ?? [])].forEach((fn) => fn());
    }
    on(event: string, fn: Listener) {
      this.listeners.set(event, (this.listeners.get(event) ?? new Set()).add(fn));
    }
    once(event: string, fn: Listener) {
      this.on(event, fn);
    }
    off() {}
    addControl() {}
    getZoom() {
      return state.zoom;
    }
    getContainer() {
      return document.body;
    }
    remove() {}
  }
  class LngLatBounds {
    extend() {
      return this;
    }
  }
  class Marker {
    private readonly element: HTMLElement;
    constructor(options: { element: HTMLElement; offset?: [number, number] }) {
      this.element = options.element;
      offsets.set(options.element, options.offset ?? [0, 0]);
    }
    setLngLat() {
      return this;
    }
    setOffset(offset: [number, number]) {
      offsets.set(this.element, offset);
      return this;
    }
    addTo() {
      document.body.append(this.element);
      return this;
    }
    remove() {
      this.element.remove();
    }
    getElement() {
      return this.element;
    }
  }
  return {
    default: { Map: FakeMap, AttributionControl: class {}, LngLatBounds, Marker },
  };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));
vi.mock("@shared/geolocation/application/hooks/useMapboxStyle", () => ({
  useMapboxStyle: () => "mapbox://styles/test",
}));

const planta: Geofence = {
  id: "g1",
  name: "Planta Sur",
  type: "client",
  latitude: 25.54,
  longitude: -100.95,
  radiusM: 200,
  version: 1,
  sourceAddress: null,
  createdAt: "2027-01-11T18:00:00Z",
  createdByName: null,
  updatedAt: "2027-01-11T18:00:00Z",
  updatedByName: null,
};

const units = (points: Array<[string, number, number]>) =>
  buildFleetUnits({
    positions: points.map(
      ([id, longitude, latitude]) =>
        ({
          vehicleId: id,
          vehicleEconomicNumber: id,
          latitude,
          longitude,
          recordedAt: new Date().toISOString(),
          status: "online",
          movementStatus: "stopped",
          speedKmh: 0,
          courseDeg: null,
        }) as FleetVehiclePosition,
    ),
    alerts: [],
    trackingDown: false,
    nowMs: Date.now(),
  });
const one = units([["ECO-203", -100.95, 25.54]]);

const onSelect = vi.fn();
const props: GeofenceMapViewProps = {
  token: "pk.test",
  geofences: [planta],
  units: one,
  selection: null,
  compact: false,
  onSelect,
  onUnavailable: vi.fn(),
};
const all = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector));
const places = () => all(".geofence-map-marker");
const unitMarkers = () => all(".fleet-map-marker");
const z = (el: HTMLElement) => Number(el.style.zIndex);

describe("GeofenceMapView", () => {
  beforeEach(() => {
    state.zoom = 5;
    fitBounds.mockClear();
    onSelect.mockClear();
    document.body.replaceChildren();
  });

  it("de lejos el lugar se recorre con su línea y su punto; de cerca vuelve al centro", () => {
    render(<GeofenceMapView {...props} />);
    const [place] = places();
    const [unit] = unitMarkers();
    expect(offsets.get(place)).toEqual([-44, 0]);
    expect(offsets.get(unit)).toEqual([0, 0]);
    expect(all(".fleet-map-leader")).toHaveLength(1);
    // Orden: línea, lugar, unidad y, encima de todo, el punto real.
    const order = [all(".fleet-map-leader")[0], place, unit, all(".fleet-map-place")[0]].map(z);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(4);

    state.zoom = 16;
    act(() => state.fire("zoomend"));
    expect(places()).toEqual([place]);
    expect(offsets.get(place)).toEqual([0, 0]);
    expect(all(".fleet-map-leader")).toHaveLength(0);
    expect(all(".fleet-map-place")).toHaveLength(0);
  });

  it("el punto real no tapa el número de un grupo de unidades", () => {
    const pair = units([
      ["ECO-203", -100.95, 25.54],
      ["ECO-205", -100.95, 25.54],
    ]);
    render(<GeofenceMapView {...props} units={pair} />);
    const [group] = unitMarkers();
    expect(unitMarkers()).toHaveLength(1);
    expect(z(all(".fleet-map-place")[0])).toBeLessThan(z(group));
  });

  it("con el rastreo caído, sin unidades, el lugar vuelve a su punto", () => {
    const { rerender } = render(<GeofenceMapView {...props} />);
    expect(offsets.get(places()[0])).toEqual([-44, 0]);
    rerender(<GeofenceMapView {...props} units={[]} />);
    expect(unitMarkers()).toHaveLength(0);
    expect(offsets.get(places()[0])).toEqual([0, 0]);
  });

  it("la unidad solo se consulta; el lugar se elige y su nombre va encima de ella", () => {
    const { rerender } = render(<GeofenceMapView {...props} />);
    expect(unitMarkers()[0]).toHaveAttribute("role", "img");
    expect(unitMarkers()[0]).not.toHaveAttribute("tabindex");
    expect(places()[0]).toHaveAccessibleName("Planta Sur, cliente, 200 m");
    places()[0].click();
    expect(onSelect).toHaveBeenCalledWith("g1");

    rerender(<GeofenceMapView {...props} selection={{ geofenceId: "g1" }} />);
    expect(places()[0]).toHaveAttribute("aria-current", "true");
    const [name] = all(".geofence-map-name");
    expect(name).toHaveTextContent("Planta Sur");
    expect(z(name)).toBeGreaterThan(z(unitMarkers()[0]));
  });

  it("en celular con la ficha completa no hay nombres de lugares sobre el mapa", () => {
    state.zoom = 16;
    const selected = { ...props, compact: true, selection: { geofenceId: "g1" } };
    const far = { ...planta, id: "g2", name: "Bodega Arroyo", latitude: 25.6 };
    const geofences = [planta, far];
    const fixedNames = () =>
      all(".geofence-map-marker [data-fleet-marker-tag='always'], .geofence-map-name").map(
        (el) => el.textContent,
      );
    const { rerender } = render(<GeofenceMapView {...selected} geofences={geofences} />);
    expect(fixedNames().sort()).toEqual(["Bodega Arroyo", "Planta Sur"]);
    rerender(<GeofenceMapView {...selected} geofences={geofences} hideNames />);
    expect(fixedNames()).toEqual([]);
    rerender(<GeofenceMapView {...selected} geofences={geofences} />);
    expect(fixedNames()).toHaveLength(2);
  });

  it("encuadra al cargar y al elegir, no con cada consulta", () => {
    const { rerender } = render(<GeofenceMapView {...props} geofences={null} />);
    expect(fitBounds).not.toHaveBeenCalled();
    rerender(<GeofenceMapView {...props} />);
    rerender(<GeofenceMapView {...props} units={[...one]} />);
    expect(fitBounds).toHaveBeenCalledTimes(1);

    const selection = { geofenceId: "g1" };
    rerender(<GeofenceMapView {...props} selection={selection} />);
    rerender(
      <GeofenceMapView {...props} geofences={[{ ...planta }]} selection={selection} />,
    );
    expect(fitBounds).toHaveBeenCalledTimes(2);
  });

  it("agrupa lugares en un cuadrado con su propio número", () => {
    render(
      <GeofenceMapView
        {...props}
        geofences={[planta, { ...planta, id: "g2", name: "Bodega Arroyo" }]}
      />,
    );
    expect(places()).toHaveLength(1);
    expect(places()[0]).toHaveAccessibleName("Grupo de 2 lugares. Acercar");
    expect(unitMarkers()[0]).toHaveAccessibleName(/^ECO-203/);
  });
});
