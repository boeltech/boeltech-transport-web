import { describe, expect, it } from "vitest";
import {
  mapPlatformOperatorPreferences,
  mapPlatformProduct,
} from "./platformProductsApi";

describe("platformProductsApi mappers (PLT-0001 F1)", () => {
  it("mapea producto snake_case → camelCase", () => {
    expect(
      mapPlatformProduct({
        code: "tlamx",
        name: "Tlamx",
        monogram: "tx",
        usage_units: ["stamps"],
      }),
    ).toEqual({ code: "tlamx", name: "Tlamx", monogram: "tx", usageUnits: ["stamps"] });
  });

  it("mapea preferencias; null = todos los productos", () => {
    expect(mapPlatformOperatorPreferences({ product_scope: "tlamx" })).toEqual({
      productScope: "tlamx",
    });
    expect(mapPlatformOperatorPreferences({ product_scope: null })).toEqual({
      productScope: null,
    });
  });
});
