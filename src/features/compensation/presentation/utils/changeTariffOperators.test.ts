import { describe, expect, it } from "vitest";
import type { TemplateAssignment } from "../../domain/entities";
import {
  changeTariffOperatorsFromAssignments,
  toChangeTariffCurrentTemplate,
} from "./changeTariffOperators";
import { makeCompensationTemplate } from "./makeCompensationTemplate";

const today = "2026-12-26";
const current = { id: "t1", name: "Foráneo", version: 1, payability: "active" as const };

const row = (
  employeeId: string,
  effectiveFrom: string,
  effectiveTo: string | null = null,
): TemplateAssignment => ({
  id: `${employeeId}-${effectiveFrom}`,
  employeeId,
  employeeFullName: employeeId.toUpperCase(),
  templateId: "t1",
  effectiveFrom,
  effectiveTo,
  isActive: true,
});

describe("changeTariffOperatorsFromAssignments", () => {
  it("solo quien la usa hoy la tiene como actual; las terminadas no cuentan", () => {
    const operators = changeTariffOperatorsFromAssignments(
      [row("a", "2026-09-01"), row("b", "2027-01-04"), row("c", "2026-01-01", "2026-06-30")],
      current,
      today,
    );
    expect(operators).toEqual([
      { employeeId: "a", fullName: "A", currentTemplate: current },
      { employeeId: "b", fullName: "B", currentTemplate: null },
    ]);
  });

  it("con programada y vigente aparece una vez y gana la vigente", () => {
    const operators = changeTariffOperatorsFromAssignments(
      [row("a", "2027-01-04"), row("a", "2026-09-01", "2027-01-03")],
      current,
      today,
    );
    expect(operators).toEqual([{ employeeId: "a", fullName: "A", currentTemplate: current }]);
  });
});

describe("toChangeTariffCurrentTemplate", () => {
  it.each([
    ["active", null, "active"],
    ["inactive", "superseded", "superseded"],
    ["inactive", "manual", "deactivated"],
  ] as const)("%s / %s → %s", (status, inactiveReason, payability) => {
    const template = makeCompensationTemplate({ id: "t1", name: "Foráneo", version: 3, status, inactiveReason });
    expect(toChangeTariffCurrentTemplate(template)).toEqual({
      id: "t1",
      name: "Foráneo",
      version: 3,
      payability,
    });
  });
});
