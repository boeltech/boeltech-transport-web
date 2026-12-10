import { describe, expect, it } from "vitest";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { resolveOperatorRowAction } from "./operatorRowAction";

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
});
