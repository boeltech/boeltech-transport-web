import { describe, expect, it } from "vitest";
import { getReportsLinks } from "./reportsHubCatalog";

describe("getReportsLinks", () => {
  it("opens each view on its own route, with the grouping it promises", () => {
    expect(
      getReportsLinks({ canReadFinance: true }).map(({ title, href }) => [title, href]),
    ).toEqual([
      ["Tendencia", "/finance/analysis?view=performance"],
      ["Margen", "/finance/analysis?view=margin"],
      ["Costo operativo por km", "/finance/analysis?dimension=vehicle&view=margin"],
      ["Rutas frecuentes", "/finance/analysis?dimension=route&view=margin"],
      ["Gasto de viaje", "/finance/analysis?view=expenses"],
      ["Cartera", "/finance"],
      ["Inicio", "/dashboard"],
    ]);
  });

  it("without finance.read only offers Inicio", () => {
    expect(getReportsLinks({ canReadFinance: false }).map((item) => item.id)).toEqual([
      "home",
    ]);
  });
});
