import { describe, expect, it } from "vitest";
import { buildTariffOptionSummary } from "./buildTariffOptionSummary";

describe("buildTariffOptionSummary", () => {
  it("resume fixed_per_trip y marca sin sueldo", () => {
    expect(
      buildTariffOptionSummary({
        salaryOnly: false,
        rules: [
          {
            routeType: "local",
            commissionType: "fixed_per_trip",
            rateValue: 180,
          },
        ],
        fixedAllowances: [],
      }),
    ).toMatch(/\$180\.00 por viaje local · sin sueldo/);
  });

  it("solo sueldo", () => {
    expect(
      buildTariffOptionSummary({
        salaryOnly: true,
        rules: [],
        fixedAllowances: [],
      }),
    ).toBe("Solo sueldo");
  });
});
