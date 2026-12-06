import { describe, expect, it } from "vitest";
import { operatorsLeftWithoutTariff, overrideTooEarly, planTariffChange } from "./tariffChangePlan";

const suggested = new Map<string, string | null>([
  ["a", "2026-12-01"],
  ["b", "2026-12-08"],
  ["c", "2026-12-01"],
  ["d", null],
]);

describe("planTariffChange (F8, D12)", () => {
  it("cada operador conserva su «Desde» sugerido: un lote por fecha", () => {
    expect(planTariffChange(["a", "b", "c", "d"], suggested, null, "2026-12-06")).toEqual([
      { effectiveFrom: "2026-12-01", employeeIds: ["a", "c"] },
      { effectiveFrom: "2026-12-06", employeeIds: ["d"] },
      { effectiveFrom: "2026-12-08", employeeIds: ["b"] },
    ]);
  });

  it("una fecha escrita aplica a todos en un solo lote", () => {
    expect(planTariffChange(["a", "b", "a"], suggested, "2026-12-15", "2026-12-06")).toEqual([
      { effectiveFrom: "2026-12-15", employeeIds: ["a", "b"] },
    ]);
  });

  it("no se ofrece una fecha sobre días pagados", () => {
    expect(overrideTooEarly("2026-12-05", suggested)).toBe(true);
    expect(overrideTooEarly("2026-12-08", suggested)).toBe(false);
    expect(overrideTooEarly(null, suggested)).toBe(false);
  });
});

describe("operatorsLeftWithoutTariff (F8, D14)", () => {
  it("junta vigentes y programados sin repetir operador", () => {
    const row = (employeeId: string, assignmentId: string) => ({
      assignmentId,
      employeeId,
      employeeFullName: `Op ${employeeId}`,
      effectiveFrom: "2026-11-01",
      effectiveTo: null,
    });
    expect(
      operatorsLeftWithoutTariff({
        templateId: "t",
        on: "2026-12-06",
        active: [row("a", "1"), row("b", "2")],
        scheduled: [row("a", "3"), row("c", "4")],
      }),
    ).toEqual([
      { employeeId: "a", fullName: "Op a" },
      { employeeId: "b", fullName: "Op b" },
      { employeeId: "c", fullName: "Op c" },
    ]);
  });
});
