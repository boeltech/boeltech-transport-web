import { describe, expect, it } from "vitest";

import { latestPpdIssuance } from "./latestPpdIssuance";

const inv = (folio: number, issuedAt: string, paymentMethod = "PPD") => ({
  serie: "A",
  folio,
  issuedAt,
  paymentMethod,
});

describe("latestPpdIssuance", () => {
  it("returns the most recent PPD issue day (CDMX) and its label", () => {
    expect(
      latestPpdIssuance([
        inv(70, "2026-11-20T18:00:00.000Z"),
        inv(81, "2026-12-05T15:30:00.000Z"),
      ]),
    ).toEqual({ day: "2026-12-05", label: "A-81" });
  });

  it("uses the CDMX day at the midnight edge", () => {
    // 05 dic 23:30 CDMX = 06 dic 05:30 UTC
    expect(latestPpdIssuance([inv(1, "2026-12-06T05:30:00.000Z")])?.day).toBe("2026-12-05");
  });

  it("ignores PUE (Q1)", () => {
    expect(
      latestPpdIssuance([
        inv(70, "2026-11-20T18:00:00.000Z"),
        inv(90, "2026-12-06T18:00:00.000Z", "PUE"),
      ]),
    ).toEqual({ day: "2026-11-20", label: "A-70" });
  });

  it("ignores substitutes: the API compares against the original (Q5)", () => {
    expect(
      latestPpdIssuance([
        inv(70, "2026-11-20T18:00:00.000Z"),
        { ...inv(91, "2026-12-10T18:00:00.000Z"), parentInvoiceId: "orig-1" },
      ]),
    ).toEqual({ day: "2026-11-20", label: "A-70" });
  });

  it("returns null without PPD or valid dates", () => {
    expect(latestPpdIssuance([])).toBeNull();
    expect(latestPpdIssuance([inv(1, "", "PPD")])).toBeNull();
    expect(latestPpdIssuance([inv(2, "2026-12-05T15:30:00.000Z", "PUE")])).toBeNull();
  });
});
