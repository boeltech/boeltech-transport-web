import { describe, expect, it } from "vitest";
import { circleDiameterPx } from "./geofenceGeometry";
import {
  layoutFleetMarkers,
  toPixel,
  type FleetPoint,
} from "./layoutFleetMarkers";
import { layoutGeofenceMarkers, type GeofencePoint } from "./layoutGeofenceMarkers";

const ZOOM = 10;
const ORIGIN = { lng: -100.95, lat: 25.54 };
const WORLD = 512 * 2 ** ZOOM;
const LEFT = [-44, 0];
const RIGHT = [44, 0];
const UP = [0, -44];
const DOWN = [0, 44];
const STAY = [0, 0];

/** Punto a tantos píxeles del origen: x a la derecha, y hacia abajo. */
function at(dx: number, dy: number) {
  const [x, y] = toPixel(ORIGIN, ZOOM);
  const mercator = Math.PI * (1 - (2 * (y + dy)) / WORLD);
  return {
    lng: ((x + dx) / WORLD) * 360 - 180,
    lat: (Math.atan(Math.sinh(mercator)) * 180) / Math.PI,
  };
}
const unit = (id: string, dx: number, dy: number): FleetPoint => ({
  id,
  ...at(dx, dy),
});
/** `diameter`: lo que mide su círculo en este zoom. Por defecto no se dibuja. */
function place(id: string, dx: number, dy: number, diameter = 5): GeofencePoint {
  const point = at(dx, dy);
  const perMeter = circleDiameterPx({ ...point, radiusM: 1 }, ZOOM);
  return { id, ...point, radiusM: diameter / perMeter };
}
function layout(places: GeofencePoint[], units: FleetPoint[]) {
  const items = layoutGeofenceMarkers(
    places,
    layoutFleetMarkers(units, ZOOM),
    ZOOM,
  );
  return Object.fromEntries(
    items.map((item) => [item.memberIds.join("+"), [...item.offset]]),
  );
}

describe("layoutGeofenceMarkers", () => {
  it("con círculo de 24 px queda en su centro; con 23.9 se recorre", () => {
    const units = [unit("u", 0, 0)];
    expect(layout([place("p", 0, 0, 24)], units)).toEqual({ p: STAY });
    expect(layout([place("p", 0, 0, 23.9)], units)).toEqual({ p: LEFT });
  });

  it("un grupo con algún círculo a la vista no se mueve", () => {
    const units = [unit("u", 0, 0)];
    expect(
      layout([place("a", 0, 0), place("b", 0, 0, 30)], units),
    ).toEqual({ "a+b": STAY });
  });

  it("en el mismo punto que una unidad va a la izquierda", () => {
    expect(layout([place("p", 0, 0)], [unit("u", 0, 0)])).toEqual({ p: LEFT });
  });

  it("30 px a la derecha de la unidad va a la derecha", () => {
    expect(layout([place("p", 30, 0)], [unit("u", 0, 0)])).toEqual({
      p: RIGHT,
    });
  });

  it("a 43.9 px se mueve; a 44 y 44.1, no", () => {
    const units = [unit("u", 0, 0)];
    expect(layout([place("p", 43.9, 0)], units)).toEqual({ p: RIGHT });
    expect(layout([place("p", 44, 0)], units)).toEqual({ p: STAY });
    expect(layout([place("p", 44.1, 0)], units)).toEqual({ p: STAY });
  });

  it("recorre los lados en orden: derecha, arriba y abajo según se ocupan", () => {
    const center = unit("u", 0, 0);
    const left = unit("l", -60, 0);
    const right = unit("r", 60, 0);
    const up = unit("t", 0, -60);
    const places = [place("p", 0, 0)];
    expect(layout(places, [center, left])).toEqual({ p: RIGHT });
    expect(layout(places, [center, left, right])).toEqual({ p: UP });
    expect(layout(places, [center, left, right, up])).toEqual({ p: DOWN });
  });

  it("sin lado libre, el que deja más distancia; en empate, la izquierda", () => {
    const center = unit("u", 0, 0);
    const around = (down: number) => [
      center,
      unit("l", -60, 0),
      unit("r", 60, 0),
      unit("t", 0, -60),
      unit("b", 0, down),
    ];
    const places = [place("p", 0, 0)];
    // Abajo queda a 26 px de su vecino; los demás lados, a 16.
    expect(layout(places, around(70))).toEqual({ p: DOWN });
    expect(layout(places, around(60))).toEqual({ p: LEFT });
  });

  it("un lado que ocupa otro lugar no está libre", () => {
    expect(
      layout([place("p", 0, 0), place("z", -60, 0)], [unit("u", 0, 0)]),
    ).toEqual({ p: RIGHT, z: STAY });
  });

  it("dos que se recorren: el segundo respeta dónde quedó el primero", () => {
    const units = [unit("u", 0, 0), unit("v", -88, 0)];
    // «a» toma la izquierda de «u», que era también el lado de la derecha de «v».
    expect(layout([place("a", 0, 0), place("b", -88, 0)], units)).toEqual({
      a: LEFT,
      b: LEFT,
    });
    expect(
      layout(
        [place("a", 0, 0), place("b", -88, 0)],
        [...units, unit("w", -148, 0)],
      ),
    ).toEqual({ a: LEFT, b: UP });
  });

  it("grupo de lugares contra grupo de unidades: se recorre y no suma números", () => {
    const units = layoutFleetMarkers(
      [unit("u1", 0, 0), unit("u2", 0, 0)],
      ZOOM,
    );
    const [item, ...rest] = layoutGeofenceMarkers(
      [place("a", 0, 0), place("b", 0, 0), place("c", 0, 0)],
      units,
      ZOOM,
    );
    expect(rest).toEqual([]);
    expect(item.memberIds).toEqual(["a", "b", "c"]);
    expect(item.offset).toEqual(LEFT);
    expect(units[0].memberIds).toEqual(["u1", "u2"]);
  });

  it("el orden de la respuesta no cambia el resultado", () => {
    const places = [
      place("c", 5, 5),
      place("a", 0, -88),
      place("b", 70, 0),
      place("d", 0, 90),
    ];
    const units = [unit("u", 0, 0), unit("v", 70, 5), unit("w", 0, -80)];
    expect(layout([...places].reverse(), [...units].reverse())).toEqual(
      layout(places, units),
    );
  });

  it("sin unidades todos vuelven a su punto", () => {
    expect(layout([place("p", 0, 0), place("q", 100, 0)], [])).toEqual({
      p: STAY,
      q: STAY,
    });
  });
});
