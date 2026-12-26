import { describe, expect, it } from "vitest";
import { authFunnelCopy } from "./authFunnelCopy";

describe("authFunnelCopy", () => {
  it("usa el formato real de folio en el viaje de ejemplo", () => {
    expect(authFunnelCopy.sampleTrip.code).toMatch(/^TRP-\d{6}-\d{4}$/);
  });
});
