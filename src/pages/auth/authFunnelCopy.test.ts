import { describe, expect, it } from "vitest";
import { authFunnelCopy } from "./authFunnelCopy";

describe("authFunnelCopy", () => {
  it("no lleva lema, viaje ni datos de ejemplo del producto", () => {
    expect(JSON.stringify(authFunnelCopy)).not.toMatch(/CFDI|Carta Porte|TRP-/);
  });
});
