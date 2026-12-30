import { describe, expect, it } from "vitest";
import { buildFormulaTerms } from "./buildFormulaTerms";

describe("buildFormulaTerms: periodo de ejemplo por ritmo (ST-13)", () => {
  it.each([
    ["weekly", "en la semana de ejemplo"],
    ["biweekly", "en la quincena de ejemplo"],
    ["monthly", "en el mes de ejemplo"],
  ] as const)("%s", (paymentPeriod, summary) => {
    const { terms } = buildFormulaTerms(
      {
        name: "Foráneo",
        rules: [],
        fixedAllowances: [],
        deductions: [],
        corridorIds: [],
        salaryOnly: false,
        paymentPeriod,
      },
      "$1,000.00",
    );

    expect(terms.find((term) => term.id === "result")?.summary).toBe(summary);
  });
});
