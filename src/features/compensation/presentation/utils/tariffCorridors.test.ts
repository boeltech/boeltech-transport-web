import { describe, expect, it } from "vitest";
import { effectiveCorridorsByKey, isPayableByTrip, resolveCorridors } from "./tariffCorridors";
import { corridor } from "./tariffVersionFixtures";

const a = corridor("a", "Zamora", "Cancún", 1_800);
const b = corridor("b", "Águila", "Cancún", 2_500);

describe("resolveCorridors", () => {
  it("gana la primera fuente, ordena por nombre y separa las que faltan", () => {
    const stale = { ...a, fixedAmount: 1 };
    const result = resolveCorridors(["a", "b", "x"], [a], undefined, [stale, b]);
    expect(result.corridors).toEqual([b, a]);
    expect(result.missing).toEqual(["x"]);
  });
});

describe("effectiveCorridorsByKey", () => {
  const old = corridor("old", "Mérida", "Cancún", 1_800, { createdAt: "2026-01-01T00:00:00Z" });
  const recent = corridor("new", "MÉRIDA ", "Cancún", 2_000, { createdAt: "2026-05-01T00:00:00Z" });
  const undated = corridor("undated", "Mérida", "Cancún", 900);

  it("en empate paga la más reciente, sin importar el orden", () => {
    for (const list of [
      [old, recent, undated],
      [undated, recent, old],
    ]) {
      expect([...effectiveCorridorsByKey(list).values()]).toEqual([recent]);
    }
  });

  it("ignora inactivas y sin importe", () => {
    expect(
      effectiveCorridorsByKey([
        { ...a, isActive: false },
        { ...b, fixedAmount: 0 },
      ]).size,
    ).toBe(0);
  });
});

describe("isPayableByTrip", () => {
  it.each([
    ["city_label", "city_label", true],
    ["branch", "city_label", true],
    ["postal_code", "city_label", false],
    ["city_label", "branch", false],
    ["city_label", "postal_code", false],
  ] as const)("%s → %s: %s", (originRefType, destinationRefType, expected) => {
    expect(isPayableByTrip({ originRefType, destinationRefType })).toBe(expected);
  });
});
