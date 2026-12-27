import { describe, expect, it } from "vitest";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import {
  formatOperatorAdvancesLabel,
  formatOperatorCurrentTariffLabel,
  formatOperatorSalaryLabel,
  formatOperatorTariffLabel,
  operatorPanelSubtitle,
  resolveOperatorDisplayStatus,
} from "./operatorPaymentDisplay";
import { settlementsCopy } from "../copy/settlementsCopy";

const base = (
  overrides: Partial<OperatorPaymentReadiness> = {},
): OperatorPaymentReadiness => ({
  employeeId: "emp-1",
  fullName: "Martín Salas",
  employmentType: "permanent",
  status: "ready",
  template: {
    id: "tpl-1",
    name: "Foráneo estándar",
    version: 1,
    effectiveFrom: "2026-09-01",
    payability: "active",
  },
  salary: { amount: 2500, period: "weekly" },
  hasClabe: true,
  openAdvancesCount: 0,
  openAdvancesBalance: 0,
  attentionReasons: [],
  nextChange: null,
  ...overrides,
});

describe("operatorPaymentDisplay", () => {
  it("tarifa sin asignar", () => {
    const label = formatOperatorTariffLabel(
      base({ template: null, status: "no_template" }),
    );
    expect(label).toEqual({
      title: settlementsCopy.operatorsList.noTariff,
      subtitle: null,
      muted: true,
    });
  });

  it("sin tarifa con lastAssignment → subtítulo tuvo X hasta …", () => {
    const label = formatOperatorTariffLabel(
      base({
        template: null,
        status: "no_template",
        lastAssignment: {
          templateName: "Ayudantes generales",
          templateVersion: 1,
          effectiveTo: "2026-11-30",
        },
      }),
    );
    expect(label.title).toBe(settlementsCopy.operatorsList.noTariff);
    expect(label.subtitle).toMatch(/tuvo Ayudantes generales v1 hasta 30 nov/);
    expect(label.muted).toBe(true);
  });

  it("sueldo con ritmo en minúsculas (copy .dc.html)", () => {
    expect(formatOperatorSalaryLabel(base())).toEqual({
      amount: expect.stringContaining("2,500"),
      period: "semanal",
    });
  });

  it("anticipos — cuando no hay saldo", () => {
    expect(formatOperatorAdvancesLabel(base())).toBe(
      settlementsCopy.operatorsList.advancesNone,
    );
  });

  it("subtítulo del panel según status", () => {
    expect(operatorPanelSubtitle(base({ status: "no_template" }))).toBe(
      settlementsCopy.operatorsList.panel.blockedNoTariff,
    );
    expect(operatorPanelSubtitle(base({ status: "ready" }))).toBe(
      settlementsCopy.operatorsList.panel.readySubtitle,
    );
    expect(
      operatorPanelSubtitle(base({ status: "template_not_payable" })),
    ).toBe(settlementsCopy.operatorsList.panel.blockedNotPayable);
    expect(operatorPanelSubtitle(base({ status: "template_scheduled" }))).toBe(
      settlementsCopy.operatorsList.panel.blockedScheduled,
    );
  });

  it("tarifa programada: subtítulo desde fecha", () => {
    const label = formatOperatorTariffLabel(
      base({
        status: "template_scheduled",
        template: {
          id: "tpl-1",
          name: "Foránea",
          version: 2,
          effectiveFrom: "2026-12-01",
          payability: "active",
        },
      }),
    );
    expect(label.title).toBe(
      settlementsCopy.operatorsList.tariffVersion("Foránea", 2),
    );
    expect(label.subtitle).toMatch(/^desde /);
    expect(label.muted).toBe(false);
  });

  it("tarifa en uso: «—» si solo hay tarifa futura; con vigente no cambia", () => {
    expect(
      formatOperatorCurrentTariffLabel(base({ status: "template_scheduled" })),
    ).toEqual({ title: "—", subtitle: null, muted: true });
    for (const row of [base(), base({ template: null, status: "no_template" })]) {
      expect(formatOperatorCurrentTariffLabel(row)).toEqual(
        formatOperatorTariffLabel(row),
      );
    }
  });

  it.each([
    ["ready", "template_scheduled"],
    ["no_clabe", "no_clabe"],
    ["version_superseded", "version_superseded"],
    ["no_template", "no_template"],
    ["template_scheduled", "template_scheduled"],
  ] as const)("insignia con cambio programado: %s → %s (CA10, CA13)", (status, shown) => {
    const nextChange = {
      assignmentId: "a",
      templateName: "Local estándar",
      templateVersion: 3,
      effectiveFrom: "2027-01-04",
    };
    expect(resolveOperatorDisplayStatus(base({ status, nextChange }))).toBe(shown);
    expect(resolveOperatorDisplayStatus(base({ status }))).toBe(status);
  });
});
