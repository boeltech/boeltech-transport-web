import { describe, expect, it } from "vitest";

import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import { resolveCargoWhereLabel } from "./resolveCargoWhereLabel";

const copy = tripFiscalCopy.postClose.correctCargo;

describe("resolveCargoWhereLabel (M-3)", () => {
  it("recogida y entrega conocidas: flecha", () => {
    expect(resolveCargoWhereLabel("1 · Coca Cola", "5 · Sayulita Fit")).toBe(
      copy.whereArrow("1 · Coca Cola", "5 · Sayulita Fit"),
    );
  });

  it("solo recogida (carga de A-79 con varias entregas posibles): nombra la recogida", () => {
    const label = resolveCargoWhereLabel("1 · Coca Cola", null);
    expect(label).toBe(copy.wherePickupOnly("1 · Coca Cola"));
    expect(label).toContain("1 · Coca Cola");
  });

  it("solo entrega: nombra la entrega", () => {
    const label = resolveCargoWhereLabel(null, "5 · Sayulita Fit");
    expect(label).toBe(copy.whereDeliveryOnly("5 · Sayulita Fit"));
    expect(label).toContain("5 · Sayulita Fit");
  });

  it("sin ninguna parada resuelta: texto genérico", () => {
    expect(resolveCargoWhereLabel(null, null)).toBe(copy.whereReadonly);
  });
});
