import { describe, expect, it } from "vitest";
import { layoutFleetMarkers } from "./layoutFleetMarkers";
import { layoutGeofenceNames } from "./layoutGeofenceNames";

const ZOOM = 14;
const base = { lng: -100.95, lat: 25.54 };
/** 0.001° de longitud son unos 23 px a zoom 14. */
const near = { id: "b", lng: base.lng + 0.0025, lat: base.lat };
const far = { id: "c", lng: base.lng + 0.02, lat: base.lat };

function names(selectedId: string | null, zoom = ZOOM) {
  return [
    ...layoutGeofenceNames({
      items: layoutFleetMarkers([{ id: "a", ...base }, near, far], zoom),
      nameOf: (id) => `Bodega ${id} del norte`,
      selectedId,
      unitItems: [],
      unitNameOf: () => "",
      zoom,
      markerHalf: 14,
    }),
  ].sort();
}

describe("layoutGeofenceNames", () => {
  it("si dos nombres chocan solo queda uno, y el de la elegida siempre", () => {
    expect(names(null)).toEqual(["a", "c"]);
    expect(names("b")).toEqual(["b", "c"]);
  });

  it("no hay nombres antes de zoom 13", () => {
    expect(names(null, 12.9)).toEqual([]);
  });
});
