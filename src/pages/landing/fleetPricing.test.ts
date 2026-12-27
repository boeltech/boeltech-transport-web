import { describe, expect, it } from "vitest";
import { OPERATIONAL_PLAN_CATALOG } from "@shared/commercial/operationalPlanCatalog";
import {
  findPlanForFleet,
  formatPlanPrice,
  planBands,
  planFeatures,
  planSummary,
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

  it("cada rango empieza donde termina el anterior", () => {
    expect(planBands(OPERATIONAL_PLAN_CATALOG).map((b) => b.label)).toEqual([
      "1 a 5",
      "6 a 30",
      "31 a 100",
      "101 o más",
    ]);
  });

  it("resume los cupos en una frase", () => {
    const [micro, , , grande] = OPERATIONAL_PLAN_CATALOG.map(planSummary);
    expect(micro).toBe(
      "5 usuarios, 1 sucursal, 30 timbres por motriz, 12 meses de historial",
    );
    expect(grande).toBe(
      "Usuarios, sucursales e historial a la medida, 30 timbres por motriz",
    );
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
