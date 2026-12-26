import { describe, expect, it } from "vitest";
import { resolveInitialCompany } from "./rememberedCompany";

describe("resolveInitialCompany", () => {
  it("prefers the link over the company saved on the device", () => {
    expect(resolveInitialCompany("Nueva", "guardada")).toEqual({
      value: "nueva",
      remembered: "nueva",
    });
    expect(resolveInitialCompany(null, "guardada").remembered).toBe("guardada");
  });

  it("asks for the company when there is none or it is not a valid identifier", () => {
    expect(resolveInitialCompany(null, null)).toEqual({
      value: "",
      remembered: null,
    });
    expect(resolveInitialCompany("Mi Empresa", null)).toEqual({
      value: "mi empresa",
      remembered: null,
    });
  });
});
