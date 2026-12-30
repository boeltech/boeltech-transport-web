import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FleetVehiclePosition, Geofence } from "../../domain";
import { buildFleetUnits } from "../utils/fleetUnits";
import {
  GeofenceMapView,
  type GeofenceMapForm,
  type GeofenceMapViewProps,
} from "./GeofenceMapView";

interface FakeMarker {
  readonly fire: (event: string, at: { lng: number; lat: number }) => void;
}
const { state, fitBounds, easeTo, markers, positions, circles } = vi.hoisted(() => ({
  state: { zoom: 15, fire: (_event: string, _payload?: unknown): void => {} },
  fitBounds: vi.fn(),
  easeTo: vi.fn(),
  markers: new WeakMap<HTMLElement, unknown>(),
  positions: new WeakMap<HTMLElement, [number, number]>(),
  circles: vi.fn(),
}));

vi.mock("mapbox-gl", () => {
  type Listener = (payload?: unknown) => void;
  class FakeMap {
    private readonly listeners = new Map<string, Set<Listener>>();
    readonly touchZoomRotate = { disableRotation: () => {} };
    readonly fitBounds = fitBounds;
    readonly easeTo = easeTo;
    constructor() {
      state.fire = (event, payload) =>
        [...(this.listeners.get(event) ?? [])].forEach((fn) => fn(payload));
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
      return { clientWidth: 800, clientHeight: 600 };
    }
    project() {
      return { x: 400, y: 300 };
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
    private readonly listeners = new Map<string, () => void>();
    private at = { lng: 0, lat: 0 };
    constructor(options: { element: HTMLElement }) {
      this.element = options.element;
      markers.set(this.element, {
        fire: (event: string, at: { lng: number; lat: number }) => {
          this.at = at;
          this.listeners.get(event)?.();
        },
      });
    }
    on(event: string, fn: () => void) {
      this.listeners.set(event, fn);
      return this;
    }
    getLngLat() {
      return this.at;
    }
    setLngLat(at: [number, number]) {
      positions.set(this.element, at);
      return this;
    }
    setOffset() {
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
vi.mock("./GeofenceCircleLayer", () => ({
  GeofenceCircleLayer: class {
    update = circles;
    destroy() {}
  },
}));

const place = (id: string, name: string, latitude: number): Geofence => ({
  id,
  name,
  type: "client",
  latitude,
  longitude: -100.95,
  radiusM: 200,
  version: 1,
  sourceAddress: null,
  createdAt: "2027-01-11T18:00:00Z",
  createdByName: null,
  updatedAt: "2027-01-11T18:00:00Z",
  updatedByName: null,
});
const planta = place("g1", "Planta Sur", 25.54);
const bodega = place("g2", "Bodega Arroyo", 25.56);

const form: GeofenceMapForm = {
  geofenceId: "g1",
  name: "Planta Sur",
  point: { latitude: 25.541, longitude: -100.95 },
  radiusM: 250,
  isRadiusValid: true,
  previous: { lng: -100.95, lat: 25.54, radiusM: 200 },
  crossingIds: new Set(["g2"]),
  focus: null,
};
const unitsAtPin = (count: number) =>
  buildFleetUnits({
    positions: Array.from(
      { length: count },
      (_, i) =>
        ({
          vehicleId: `ECO-20${i}`,
          vehicleEconomicNumber: `ECO-20${i}`,
          ...form.point,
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
const onSelect = vi.fn();
const onPointChange = vi.fn();
const props: GeofenceMapViewProps = {
  token: "pk.test",
  geofences: [planta, bodega],
  units: [],
  selection: { geofenceId: "g1" },
  form,
  compact: false,
  onSelect,
  onPointChange,
  onUnavailable: vi.fn(),
};
const all = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector));
const pin = () => all(".geofence-map-pin")[0];
const drag = (event: string, at: { lng: number; lat: number }) =>
  act(() => (markers.get(pin()) as FakeMarker).fire(event, at));
const click = (lng: number, lat: number) =>
  act(() => state.fire("click", { lngLat: { lng, lat } }));
const states = () =>
  Object.fromEntries(
    (circles.mock.lastCall![0] as { id: string; state: string }[]).map((c) => [
      c.id,
      c.state,
    ]),
  );

describe("GeofenceMapView: crear y editar", () => {
  beforeEach(() => {
    state.zoom = 15;
    vi.useRealTimers();
    [fitBounds, easeTo, onSelect, onPointChange, circles].forEach((fn) =>
      fn.mockClear(),
    );
    document.body.replaceChildren();
  });

  it("dibuja el pin, el círculo anterior y el que se cruza; la que se edita no se repite", () => {
    const { rerender } = render(<GeofenceMapView {...props} />);
    expect(states()).toEqual({ g2: "crossing", previous: "previous", form: "editing" });
    expect(pin()).toHaveAccessibleName(
      "Punto de la geocerca Planta Sur. Arrástralo para moverlo",
    );
    expect(all(".geofence-map-previous")[0]).toHaveTextContent("Antes");
    expect(all(".geofence-map-crossing")[0]).toHaveTextContent("Bodega Arroyo");
    expect(all("[data-geofence-marker]").map((el) => el.dataset.geofenceMarker)).toEqual(
      ["g2"],
    );

    rerender(<GeofenceMapView {...props} form={{ ...form, isRadiusValid: false }} />);
    expect(states()).toMatchObject({ form: "invalid" });

    rerender(<GeofenceMapView {...props} form={null} />);
    expect(states()).toEqual({ g1: "selected", g2: "rest" });
    expect(pin()).toBeUndefined();
    expect(all(".geofence-map-previous, .geofence-map-crossing")).toHaveLength(0);
  });

  it("«Antes» va en el borde sur del círculo anterior", () => {
    render(<GeofenceMapView {...props} />);
    const [lng, lat] = positions.get(all(".geofence-map-previous")[0])!;
    expect(lng).toBeCloseTo(-100.95, 6);
    expect(lat).toBeCloseTo(25.5382, 4);
  });

  it.each([1, 2])("el pin queda encima de todo con %i unidades en su punto", (count) => {
    render(<GeofenceMapView {...props} units={unitsAtPin(count)} />);
    const others = all("[style*='z-index']").filter((el) => el !== pin());
    expect(all(".fleet-map-marker")).toHaveLength(1);
    expect(Number(pin().style.zIndex)).toBeGreaterThan(
      Math.max(...others.map((el) => Number(el.style.zIndex))),
    );
  });

  it("un clic pone el punto y un lugar no abre su ficha", () => {
    render(<GeofenceMapView {...props} />);
    click(-100.9512345678, 25.5423456789);
    expect(onPointChange).toHaveBeenCalledWith({
      latitude: 25.542346,
      longitude: -100.951235,
    });
    const marker = all("[data-geofence-marker]")[0];
    const reachedMap = vi.fn();
    document.body.addEventListener("click", reachedMap, { once: true });
    marker.click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(reachedMap).toHaveBeenCalled();
    expect(marker).toHaveAttribute("role", "img");
    expect(marker).not.toHaveAttribute("tabindex");
  });

  it("fuera del formulario un clic en el mapa no hace nada", () => {
    render(<GeofenceMapView {...props} form={null} />);
    click(-100.95, 25.54);
    expect(onPointChange).not.toHaveBeenCalled();
  });

  it("arrastrar mueve el punto; el clic que sigue no cuenta y el mapa no se mueve", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rerender } = render(<GeofenceMapView {...props} />);
    fitBounds.mockClear();
    drag("dragstart", { lng: -100.95, lat: 25.541 });
    drag("dragend", { lng: -100.94, lat: 25.55 });
    const moved = { latitude: 25.55, longitude: -100.94 };
    expect(onPointChange).toHaveBeenLastCalledWith(moved);
    state.zoom = 9;
    rerender(<GeofenceMapView {...props} form={{ ...form, point: moved }} />);
    expect(fitBounds).not.toHaveBeenCalled();

    onPointChange.mockClear();
    click(-100.9, 25.5);
    expect(onPointChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    click(-100.9, 25.5);
    expect(onPointChange).toHaveBeenCalledOnce();
  });

  it("encuadra lo buscado y, con un clic, solo si el círculo no se aprecia", () => {
    const { rerender } = render(<GeofenceMapView {...props} />);
    expect(fitBounds).toHaveBeenCalledTimes(1);
    const at = (latitude: number) => ({ latitude, longitude: -100.95 });
    rerender(<GeofenceMapView {...props} form={{ ...form, point: at(25.542) }} />);
    expect(fitBounds).toHaveBeenCalledTimes(1);

    state.zoom = 9;
    rerender(<GeofenceMapView {...props} form={{ ...form, point: at(25.543) }} />);
    expect(fitBounds).toHaveBeenCalledTimes(2);

    state.zoom = 15;
    const focus = { kind: "circle" } as const;
    rerender(
      <GeofenceMapView {...props} form={{ ...form, point: at(25.543), focus }} />,
    );
    expect(fitBounds).toHaveBeenCalledTimes(3);

    rerender(
      <GeofenceMapView
        {...props}
        form={{ ...form, point: null, focus: { kind: "area", point: at(25.4) } }}
      />,
    );
    expect(easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [-100.95, 25.4], zoom: 12 }),
    );
  });
});
