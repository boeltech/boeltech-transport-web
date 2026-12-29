import { describe, expect, it } from "vitest";
import { layoutFleetMarkers, type FleetPoint } from "./layoutFleetMarkers";

const monterrey: FleetPoint = { id: "mty", lng: -100.95, lat: 25.54 };
const cdmxA: FleetPoint = { id: "a", lng: -99.18, lat: 19.5 };
const cdmxB: FleetPoint = { id: "b", lng: -99.1, lat: 19.36 };
const cdmxC: FleetPoint = { id: "c", lng: -99.05, lat: 19.6 };
const points = [monterrey, cdmxA, cdmxB, cdmxC];

const members = (items: ReturnType<typeof layoutFleetMarkers>) =>
  items.map((item) => item.memberIds.join("+")).sort();

describe("layoutFleetMarkers", () => {
  it("agrupa las cercanas a escala país y las separa a escala ciudad", () => {
    expect(members(layoutFleetMarkers(points, 5))).toEqual(["a+b+c", "mty"]);
    expect(members(layoutFleetMarkers(points, 11))).toEqual([
      "a",
      "b",
      "c",
      "mty",
    ]);
  });

  it("la seleccionada nunca queda en un grupo, y el grupo que taparía se recorre", () => {
    const items = layoutFleetMarkers(points, 5, { selectedId: "b" });

    expect(members(items)).toEqual(["a+c", "b", "mty"]);
    expect(items.find((i) => i.key === "unit:b")?.offset).toEqual([0, 0]);
    expect(items.find((i) => i.key === "group:a|c")?.offset).not.toEqual([0, 0]);
  });

  it("la clave no depende del orden de llegada", () => {
    const keys = (list: FleetPoint[]) =>
      layoutFleetMarkers(list, 5).map((i) => i.key).sort();
    expect(keys([...points].reverse())).toEqual(keys(points));
  });

  it("despliega las que comparten lugar en posiciones distintas", () => {
    const yard = ["x", "y", "z"].map((id) => ({ ...cdmxA, id }));
    expect(layoutFleetMarkers(yard, 16)).toHaveLength(1);

    const items = layoutFleetMarkers(yard, 16, {
      fannedIds: new Set(["x", "y", "z"]),
    });
    expect(members(items)).toEqual(["x", "y", "z"]);
    expect(new Set(items.map((i) => i.offset.join())).size).toBe(3);
  });
});
