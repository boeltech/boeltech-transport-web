import { describe, expect, it } from "vitest";
import { layoutFleetMarkers } from "./layoutFleetMarkers";
import {
  isUnderUnitGroup,
  layoutGeofenceNames,
  unitsWithCoveringTag,
} from "./layoutGeofenceNames";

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

describe("unidades cercanas", () => {
  const west = { id: "ECO-205", ...base };
  const covering = (deltaLng: number) => [
    ...unitsWithCoveringTag(
      layoutFleetMarkers(
        [west, { id: "ECO-203", lng: base.lng + deltaLng, lat: base.lat }],
        ZOOM,
      ),
      (id) => id,
      ZOOM,
      14,
    ),
  ];

  it("la etiqueta que taparía a la unidad de al lado no queda fija", () => {
    expect(covering(0.0025)).toEqual(["ECO-205"]);
    expect(covering(0.01)).toEqual([]);
  });

  it("el punto real solo se oculta bajo un grupo, no bajo una unidad sola", () => {
    const pair = layoutFleetMarkers([west, { ...west, id: "ECO-203" }], ZOOM);
    expect(pair).toHaveLength(1);
    expect(isUnderUnitGroup(base, pair, ZOOM)).toBe(true);
    expect(isUnderUnitGroup(far, pair, ZOOM)).toBe(false);
    expect(isUnderUnitGroup(base, layoutFleetMarkers([west], ZOOM), ZOOM)).toBe(false);
  });
});
