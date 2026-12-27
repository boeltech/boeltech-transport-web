import { describe, expect, it } from "vitest";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { sortOperatorsByAttentionPriority } from "./operatorPaymentSort";

function row(
  overrides: Partial<OperatorPaymentReadiness> &
    Pick<OperatorPaymentReadiness, "employeeId" | "fullName" | "status">,
): OperatorPaymentReadiness {
  return {
    employmentType: "permanent",
    template: null,
    salary: { amount: null, period: null },
    hasClabe: false,
    openAdvancesCount: 0,
    openAdvancesBalance: 0,
    attentionReasons: [],
    nextChange: null,
    ...overrides,
  };
}

describe("sortOperatorsByAttentionPriority (C5 + C)", () => {
  it("ordena Sin tarifa antes que Sin CLABE", () => {
    const sorted = sortOperatorsByAttentionPriority([
      row({ employeeId: "2", fullName: "Beto", status: "no_clabe" }),
      row({ employeeId: "1", fullName: "Ana", status: "no_template" }),
      row({ employeeId: "3", fullName: "Carla", status: "ready" }),
    ]);
    expect(sorted.map((r) => r.status)).toEqual([
      "no_template",
      "no_clabe",
      "ready",
    ]);
  });

  it("No pagable y Programada antes que Sin tarifa", () => {
    const sorted = sortOperatorsByAttentionPriority([
      row({ employeeId: "3", fullName: "Carla", status: "no_template" }),
      row({ employeeId: "1", fullName: "Ana", status: "template_scheduled" }),
      row({ employeeId: "2", fullName: "Beto", status: "template_not_payable" }),
      row({ employeeId: "4", fullName: "Diana", status: "ready" }),
    ]);
    expect(sorted.map((r) => r.status)).toEqual([
      "template_not_payable",
      "template_scheduled",
      "no_template",
      "ready",
    ]);
  });

  it("empate de estado: por nombre", () => {
    const sorted = sortOperatorsByAttentionPriority([
      row({ employeeId: "2", fullName: "Zoe", status: "no_template" }),
      row({ employeeId: "1", fullName: "Ana", status: "no_template" }),
    ]);
    expect(sorted.map((r) => r.fullName)).toEqual(["Ana", "Zoe"]);
  });

  it("C1: el pendiente ordena tenga o no cambio; al día con cambio va antes de Listo (CA11)", () => {
    const nextChange = {
      assignmentId: "a",
      templateName: "Local estándar",
      templateVersion: 3,
      effectiveFrom: "2027-01-04",
    };
    const sorted = sortOperatorsByAttentionPriority([
      row({ employeeId: "1", fullName: "Arturo", status: "ready" }),
      row({ employeeId: "2", fullName: "Laura", status: "ready", nextChange }),
      row({ employeeId: "3", fullName: "Ana", status: "ready", nextChange }),
      row({ employeeId: "4", fullName: "Rogelio", status: "version_superseded" }),
      row({ employeeId: "5", fullName: "Mario", status: "no_clabe", nextChange }),
      row({ employeeId: "6", fullName: "Héctor", status: "no_clabe" }),
    ]);
    expect(sorted.map((r) => r.fullName)).toEqual([
      "Héctor",
      "Mario",
      "Rogelio",
      "Ana",
      "Laura",
      "Arturo",
    ]);
  });
});
