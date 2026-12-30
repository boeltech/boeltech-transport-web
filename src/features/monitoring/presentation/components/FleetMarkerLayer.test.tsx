import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Map as MapboxMap } from "mapbox-gl";
import type { FleetVehiclePosition } from "../../domain";
import { buildFleetUnits } from "../utils/fleetUnits";
import { FleetMarkerLayer } from "./FleetMarkerLayer";

vi.mock("mapbox-gl", () => {
  class LngLatBounds {
    private points: [number, number][] = [];
    extend(point: [number, number]) {
      this.points.push(point);
      return this;
    }
    getCenter() {
      return this.points[0];
    }
  }
  class Marker {
    private readonly element: HTMLElement;
    constructor({ element }: { element: HTMLElement }) {
      this.element = element;
    }
    setLngLat() {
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
  return { default: { LngLatBounds, Marker } };
});

let zoom = 5;
const easeTo = vi.fn();
const listeners = new Map<string, () => void>();
const map = {
  on: (event: string, fn: () => void) => listeners.set(event, fn),
  off: vi.fn(),
  getZoom: () => zoom,
  getContainer: () => document.body,
  cameraForBounds: () => ({ zoom: 11 }),
  easeTo,
} as unknown as MapboxMap;

function units(points: Array<[string, number, number]>) {
  return buildFleetUnits({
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
          unreadAlertCount: 0,
        }) as FleetVehiclePosition,
    ),
    alerts: [],
    trackingDown: false,
    nowMs: Date.now(),
  });
}

const buttons = () =>
  Array.from(document.querySelectorAll<HTMLElement>(".fleet-map-marker"));
const press = (el: HTMLElement, key: string) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

describe("FleetMarkerLayer", () => {
  beforeEach(() => {
    zoom = 5;
    easeTo.mockClear();
    listeners.clear();
    document.body.replaceChildren();
  });

  it("elige con teclado y conserva el foco cuando llegan datos nuevos", () => {
    const onSelect = vi.fn();
    const layer = new FleetMarkerLayer(map, onSelect);
    const state = { selectedId: null, touch: false };
    layer.update({ ...state, units: units([["A", -100, 25]]) });
    const [marker] = buttons();
    marker.focus();
    press(marker, "Enter");
    expect(onSelect).toHaveBeenCalledWith("A");

    layer.update({ selectedId: "A", touch: false, units: units([["A", -100.1, 25]]) });
    expect(buttons()).toEqual([marker]);
    expect(marker).toHaveFocus();
    expect(marker).toHaveAttribute("aria-current", "true");
  });

  it("abre el grupo, lo separa y pasa el foco a una de sus unidades", () => {
    const layer = new FleetMarkerLayer(map, vi.fn());
    layer.update({
      units: units([
        ["A", -99.18, 19.5],
        ["B", -99.05, 19.6],
      ]),
      selectedId: null,
      touch: false,
    });
    const [group] = buttons();
    expect(group).toHaveAccessibleName("Grupo de 2 unidades. Acercar");
    group.focus();
    press(group, " ");
    expect(easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 11 }));

    zoom = 11;
    listeners.get("zoomend")?.();
    expect(buttons()).toHaveLength(2);
    expect(document.activeElement).toHaveAccessibleName(/^A, Detenida/);
  });

  it("despliega las que comparten lugar y las vuelve a juntar al tocar el mapa", () => {
    const layer = new FleetMarkerLayer(map, vi.fn());
    layer.update({
      units: units([
        ["A", -99.18, 19.5],
        ["B", -99.18, 19.5],
      ]),
      selectedId: null,
      touch: false,
    });
    buttons()[0].click();
    expect(buttons()).toHaveLength(2);

    listeners.get("click")?.();
    expect(buttons()).toHaveLength(1);
  });

  it("con unidades fijas, abrir un grupo del mismo punto solo acerca", () => {
    const onLayout = vi.fn();
    const layer = new FleetMarkerLayer(map, null, undefined, {
      fixedUnits: true,
      onLayout,
    });
    layer.update({
      units: units([
        ["A", -99.18, 19.5],
        ["B", -99.18, 19.5],
      ]),
      selectedId: null,
      touch: false,
    });
    buttons()[0].click();

    expect(easeTo).toHaveBeenCalledTimes(1);
    expect(buttons()).toHaveLength(1);
    expect(document.querySelector(".fleet-map-leader")).toBeNull();
    for (const [items] of onLayout.mock.calls) {
      expect(items).toEqual([
        expect.objectContaining({ memberIds: ["A", "B"], offset: [0, 0] }),
      ]);
    }
  });

  describe("trazo hacia el lugar real", () => {
    const leaders = () =>
      Array.from(document.querySelectorAll<HTMLElement>(".fleet-map-leader"));
    /** Dos trazos por línea: franja y filo. */
    const lineCount = (el: HTMLElement) => el.querySelectorAll("line").length / 2;
    const yard = units([
      ["A", -99.18, 19.5],
      ["B", -99.18, 19.5],
    ]);

    it("no aparece si nada se recorre", () => {
      const layer = new FleetMarkerLayer(map, vi.fn());
      layer.update({ units: yard, selectedId: null, touch: false });
      expect(leaders()).toHaveLength(0);
    });

    it("unidades en el mismo lugar: un punto con una línea por unidad, y se limpia al juntarse", () => {
      const layer = new FleetMarkerLayer(map, vi.fn());
      layer.update({ units: yard, selectedId: null, touch: false });
      buttons()[0].click();

      const [leader] = leaders();
      expect(leaders()).toHaveLength(1);
      expect(lineCount(leader)).toBe(2);
      expect(leader).toHaveAttribute("aria-hidden", "true");
      expect(leader).not.toHaveAttribute("tabindex");
      expect(leader).toHaveClass("pointer-events-none!");
      expect(leader.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
      for (const marker of buttons()) {
        expect(Number(marker.style.zIndex)).toBeGreaterThan(
          Number(leader.style.zIndex),
        );
      }

      listeners.get("click")?.();
      expect(leaders()).toHaveLength(0);
    });

    it("lo que tapa la seleccionada: aparece, y se va al quitar la selección", () => {
      const layer = new FleetMarkerLayer(map, vi.fn());
      layer.update({ units: yard, selectedId: "A", touch: false });
      expect(leaders()).toHaveLength(1);
      expect(lineCount(leaders()[0])).toBe(1);

      layer.update({ units: yard, selectedId: null, touch: false });
      expect(leaders()).toHaveLength(0);
    });

    it("el punto va encima de la elegida, sin clics, y avisa a la leyenda", () => {
      const onLeadersChange = vi.fn();
      const layer = new FleetMarkerLayer(map, vi.fn(), onLeadersChange);
      layer.update({ units: yard, selectedId: "A", touch: false });

      const places = document.querySelectorAll<HTMLElement>(".fleet-map-place");
      expect(places).toHaveLength(1);
      expect(places[0]).toHaveClass("pointer-events-none!");
      expect(places[0]).toHaveAttribute("aria-hidden", "true");
      for (const marker of buttons()) {
        expect(Number(places[0].style.zIndex)).toBeGreaterThan(
          Number(marker.style.zIndex),
        );
      }
      layer.update({ units: yard, selectedId: "A", touch: false });
      expect(onLeadersChange.mock.calls).toEqual([[true]]);

      layer.update({ units: yard, selectedId: null, touch: false });
      expect(document.querySelector(".fleet-map-place")).toBeNull();
      expect(onLeadersChange.mock.calls).toEqual([[true], [false]]);
    });

    it("se quita la línea de la unidad que sale por búsqueda, y todo en destroy", () => {
      const layer = new FleetMarkerLayer(map, vi.fn());
      layer.update({ units: yard, selectedId: null, touch: false });
      buttons()[0].click();

      layer.update({ units: yard.slice(0, 1), selectedId: null, touch: false });
      expect(lineCount(leaders()[0])).toBe(1);

      layer.destroy();
      expect(leaders()).toHaveLength(0);
      expect(buttons()).toHaveLength(0);
    });
  });
});
