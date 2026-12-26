import { describe, expect, it } from "vitest";
import { OPERATIONAL_PLAN_CATALOG } from "@shared/commercial/operationalPlanCatalog";
import {
  findPlanForFleet,
  fleetRangeLabel,
  formatPlanPrice,
  planFeatures,
} from "./fleetPricing";

describe("fleetPricing", () => {
  it.each([
    [1, "operacion_micro"],
    [5, "operacion_micro"],
    [6, "operacion_pequena"],
    [30, "operacion_pequena"],
    [31, "operacion_mediana"],
    [100, "operacion_mediana"],
    [101, "operacion_grande"],
    [9999, "operacion_grande"],
  ])("%i motrices caen en %s", (fleetUnits, code) => {
    expect(findPlanForFleet(OPERATIONAL_PLAN_CATALOG, fleetUnits)?.code).toBe(
      code,
    );
  });

  it("habla de motrices, no de unidades", () => {
    expect(fleetRangeLabel("6–30 unidades")).toBe("6–30 motrices");
    expect(fleetRangeLabel("101+ unidades")).toBe("101 motrices o más");
  });

  it("formatea pesos sin centavos", () => {
    expect(formatPlanPrice(319_000)).toBe("$3,190");
  });

  it("los cupos de Grande se acuerdan; el resto sale del catálogo", () => {
    const values = (code: string) =>
      planFeatures(
        OPERATIONAL_PLAN_CATALOG.find((plan) => plan.code === code)!,
      ).map((feature) => feature.value);
    expect(values("operacion_micro")).toEqual(["5", "1", "30", "12 meses"]);
    expect(values("operacion_grande")).toEqual([
      "A la medida",
      "A la medida",
      "30",
      "A la medida",
    ]);
  });
});
