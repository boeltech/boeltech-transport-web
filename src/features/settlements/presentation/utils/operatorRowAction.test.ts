import { describe, expect, it } from "vitest";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { canEditOperatorBankData, resolveOperatorRowAction } from "./operatorRowAction";

const base: OperatorPaymentReadiness = {
  employeeId: "e1",
  fullName: "Test",
  employmentType: "permanent",
  status: "ready",
  template: {
    id: "t1",
    name: "Local estándar",
    version: 3,
    effectiveFrom: "2026-08-16",
    payability: "active",
  },
  salary: { amount: 5000, period: "biweekly" },
  hasClabe: true,
  openAdvancesCount: 0,
  openAdvancesBalance: 0,
  attentionReasons: [],
  nextChange: null,
};

describe("resolveOperatorRowAction", () => {
  it("no_template → Asignar tarifa", () => {
    const action = resolveOperatorRowAction({
      ...base,
      status: "no_template",
      template: null,
      attentionReasons: ["no_template"],
    });
    expect(action).toEqual({
      kind: "assign",
      label: "Asignar tarifa",
      variant: "outline",
    });
  });

  it("no_template con historial → Reasignar", () => {
    const action = resolveOperatorRowAction(
      {
        ...base,
        status: "no_template",
        template: null,
        attentionReasons: ["no_template"],
      },
      { hadPriorAssignment: true },
    );
    expect(action.kind).toBe("reassign");
    expect(action.label).toBe("Reasignar");
  });

  it("nextChange → Ver cambio (aunque status ready)", () => {
    const action = resolveOperatorRowAction({
      ...base,
      status: "ready",
      nextChange: {
        assignmentId: "asg-1",
        templateName: "Foráneo estándar",
        templateVersion: 2,
        effectiveFrom: "2026-12-16",
      },
    });
    expect(action).toEqual({
      kind: "view_scheduled",
      label: "Ver cambio",
      variant: "outline",
    });
  });

  it("version_superseded → Pasar a vN (fallback version+1)", () => {
    const action = resolveOperatorRowAction({
      ...base,
      status: "version_superseded",
      template: { ...base.template!, version: 1 },
      attentionReasons: ["version_superseded"],
    });
    expect(action.label).toBe("Pasar a v2");
    expect(action.kind).toBe("upgrade");
  });

  it("version_superseded → usa successorVersion real (F3-P2-1)", () => {
    const action = resolveOperatorRowAction(
      {
        ...base,
        status: "version_superseded",
        template: { ...base.template!, version: 1 },
        attentionReasons: ["version_superseded"],
        successorTemplateVersion: 3,
      },
      { successorVersion: 3 },
    );
    expect(action.label).toBe("Pasar a v3");
  });

  it("no_template con lastAssignment → Reasignar sin opts", () => {
    const action = resolveOperatorRowAction({
      ...base,
      status: "no_template",
      template: null,
      attentionReasons: ["no_template"],
      lastAssignment: {
        templateName: "Ayudantes generales",
        templateVersion: 1,
        effectiveTo: "2026-11-30",
      },
    });
    expect(action.kind).toBe("reassign");
  });

  it("ready → Cambiar tarifa (ghost)", () => {
    expect(resolveOperatorRowAction(base)).toEqual({
      kind: "change",
      label: "Cambiar tarifa",
      variant: "ghost",
    });
  });

  const nextChange = {
    assignmentId: "asg-1",
    templateName: "Foráneo estándar",
    templateVersion: 2,
    effectiveFrom: "2026-12-16",
  };

  it.each([
    ["template_not_payable", "Cambiar tarifa"],
    ["dual_template", "Cambiar tarifa"],
    ["version_superseded", "Pasar a v4"],
    ["no_template", "Asignar tarifa"],
    ["template_scheduled", "Ver cambio"],
  ] as const)("P1 · %s: sin cambio «%s», con cambio «Ver cambio» (CA13)", (status, label) => {
    const row = {
      ...base,
      status,
      template: status === "no_template" ? null : base.template,
    };
    expect(resolveOperatorRowAction(row)).toMatchObject({ label, variant: "outline" });
    expect(resolveOperatorRowAction({ ...row, nextChange })).toEqual({
      kind: "view_scheduled",
      label: "Ver cambio",
      variant: "outline",
    });
  });

  it.each([null, nextChange])("P2 · Sin CLABE según el rol, con o sin cambio (CA14, CA15)", (change) => {
    const row = { ...base, status: "no_clabe" as const, hasClabe: false, nextChange: change };
    expect(resolveOperatorRowAction(row, { canEditBankData: true })).toEqual({
      kind: "complete_clabe",
      label: "Completar CLABE",
      variant: "outline",
    });
    expect(resolveOperatorRowAction(row, { canEditBankData: false })).toEqual({
      kind: "view_ficha",
      label: "Ver ficha",
      variant: "ghost",
    });
  });

  it("solo Administrador y Contador capturan CLABE", () => {
    expect(
      ["admin", "accountant", "manager", "dispatcher", undefined].map(canEditOperatorBankData),
    ).toEqual([true, true, false, false, false]);
  });
});
