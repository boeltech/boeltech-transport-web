import { describe, expect, it } from "vitest";
import { mapPortalBucketCounts } from "./invoicesListApi";

describe("mapPortalBucketCounts (A2 / W2)", () => {
  it("mapea por_pagar / pagada / cancelada", () => {
    expect(
      mapPortalBucketCounts({ por_pagar: 3, pagada: 5, cancelada: 1 }),
    ).toEqual({ porPagar: 3, pagada: 5, cancelada: 1 });
  });

  it("ausente → undefined (la página cae al cálculo local)", () => {
    expect(mapPortalBucketCounts(undefined)).toBeUndefined();
    expect(mapPortalBucketCounts(null)).toBeUndefined();
  });

  it("valores no numéricos → 0", () => {
    expect(mapPortalBucketCounts({ por_pagar: "x" })).toEqual({
      porPagar: 0,
      pagada: 0,
      cancelada: 0,
    });
  });
});
