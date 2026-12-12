import { describe, expect, it } from "vitest";
import type { CompensationTemplate } from "../../domain/entities";
import { diffTemplateVersions } from "./diffTemplateVersions";

function snap(
  overrides: Partial<CompensationTemplate> = {},
): Pick<
  CompensationTemplate,
  | "rules"
  | "fixedAllowances"
  | "deductions"
  | "corridorIds"
  | "salaryOnly"
  | "paymentPeriod"
  | "midTripPayoutPolicy"
  | "name"
  | "description"
> {
  return {
    name: "Foráneo",
    description: null,
    rules: [
      {
        routeType: "long_haul",
        commissionType: "rate_per_km",
        rateValue: 3,
        minimumGuaranteedAmount: 400,
      },
    ],
    fixedAllowances: [
      {
        allowanceType: "meals",
        label: "Comidas",
        amount: 500,
        period: "weekly",
        isMandatory: true,
      },
    ],
    deductions: [],
    corridorIds: [],
    salaryOnly: false,
    paymentPeriod: "weekly",
    ...overrides,
  };
}

describe("diffTemplateVersions", () => {
  it("sin versión activa no marca cambios", () => {
    const diff = diffTemplateVersions(snap({ rules: [] }), snap(), { activeVersion: null });
    expect(diff.hasAnyChange).toBe(false);
    expect(diff.rules).toEqual([]);
  });

  it("detecta cambio de tarifa en regla foránea", () => {
    const active = snap();
    const draft = snap({
      rules: [
        {
          routeType: "long_haul",
          commissionType: "rate_per_km",
          rateValue: 3.2,
          minimumGuaranteedAmount: 400,
        },
      ],
    });
    const diff = diffTemplateVersions(draft, active, { activeVersion: 2 });
    expect(diff.hasAnyChange).toBe(true);
    expect(diff.sectionsChanged.trips).toBe(true);
    expect(diff.sectionChangeCount.trips).toBe(1);
    const rule = diff.rules.find((row) => row.routeType === "long_haul");
    expect(rule?.changed).toBe(true);
    expect(rule?.previous?.rateValue).toBe(3);
    expect(rule?.current?.rateValue).toBe(3.2);
  });

  it("detecta cambio de fijos y corredores", () => {
    const active = snap();
    const draft = snap({
      fixedAllowances: [
        {
          allowanceType: "meals",
          label: "Comidas",
          amount: 600,
          period: "weekly",
          isMandatory: true,
        },
      ],
      corridorIds: ["cor-1"],
    });
    const diff = diffTemplateVersions(draft, active, { activeVersion: 2 });
    expect(diff.sectionsChanged.allowances).toBe(true);
    expect(diff.sectionsChanged.trips).toBe(true);
    expect(diff.corridorIdsChanged).toBe(true);
    expect(diff.allowances[0]?.previousAmount).toBe(500);
    expect(diff.allowances[0]?.currentAmount).toBe(600);
  });
});
