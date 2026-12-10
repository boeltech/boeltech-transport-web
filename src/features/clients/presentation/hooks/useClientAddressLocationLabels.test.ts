import { describe, expect, it } from "vitest";
import type { CatalogOption } from "@features/catalogs";
import {
  resolveAddressCatalogLabel,
  resolveSatStateAbbreviation,
} from "./useClientAddressLocationLabels";

describe("resolveAddressCatalogLabel", () => {
  const options: CatalogOption[] = [
    { code: "JAL", name: "Jalisco" },
    { code: "014", name: "Guadalajara" },
  ];

  it("resuelve nombre humano y no el código", () => {
    expect(resolveAddressCatalogLabel(options, "JAL")).toBe("Jalisco");
    expect(resolveAddressCatalogLabel(options, "014")).toBe("Guadalajara");
  });

  it("acepta municipio compuesto STATE-CODE (035 + COA → Torreón)", () => {
    const municipios: CatalogOption[] = [
      { code: "COA-035", name: "Torreón", parentCode: "COA" },
      { code: "COA-030", name: "Saltillo", parentCode: "COA" },
    ];
    expect(resolveAddressCatalogLabel(municipios, "035", "COA")).toBe(
      "Torreón",
    );
    expect(resolveAddressCatalogLabel(municipios, "COA-035", "COA")).toBe(
      "Torreón",
    );
  });

  it("no expone el código cuando no hay match", () => {
    expect(resolveAddressCatalogLabel(options, "XXX")).toBeNull();
    expect(resolveAddressCatalogLabel(options, "035", "COA")).toBeNull();
  });

  it("ignora vacío", () => {
    expect(resolveAddressCatalogLabel(options, "  ")).toBeNull();
    expect(resolveAddressCatalogLabel(options, null)).toBeNull();
  });
});

describe("resolveSatStateAbbreviation", () => {
  it("usa abreviatura del artboard", () => {
    expect(resolveSatStateAbbreviation("COA", "Coahuila de Zaragoza")).toBe(
      "Coah.",
    );
    expect(resolveSatStateAbbreviation("NLE", "Nuevo León")).toBe("N.L.");
  });

  it("cae al nombre del catálogo si no hay abreviatura", () => {
    expect(resolveSatStateAbbreviation("XYZ", "Estado X")).toBe("Estado X");
  });
});
