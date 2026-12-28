import { describe, expect, it } from "vitest";
import {
  formatArrears,
  formatDaysToPay,
  formatPayDay,
  formatPayDayLong,
  formatPeriodShort,
  isPayRunPeriod,
} from "./payRunFormat";
import { payRunCopy } from "../copy/payRunCopy";
import {
  payRunSteps,
  resolvePayRunActions,
  resolvePayRunPrimaryAction,
} from "./payRunPrimaryAction";

const allowed = { allowed: true, reason: null };
const denied = (reason: string) => ({ allowed: false, reason });

describe("payRunFormat (F6)", () => {
  it("día de pago y rangos cortos en es-MX", () => {
    expect(formatPayDay("2026-12-11")).toBe("Vie 11 dic");
    expect(formatPayDayLong("2026-12-11")).toBe("viernes 11 dic");
    expect(formatPeriodShort("2026-11-16", "2026-11-22")).toBe("16 – 22 nov");
    expect(formatPeriodShort("2026-11-30", "2026-12-06")).toBe("30 nov – 6 dic");
    expect(formatPeriodShort("2026-12-28", "2027-01-03")).toBe("28 dic 2026 – 3 ene 2027");
  });

  it("cuenta regresiva; solo lo atrasado es ámbar (VP-2)", () => {
    expect(formatDaysToPay(2)).toEqual({ text: "faltan 2 días", overdue: false });
    expect(formatDaysToPay(1)).toEqual({ text: "es mañana", overdue: false });
    expect(formatDaysToPay(0)).toEqual({ text: "es hoy", overdue: false });
    expect(formatDaysToPay(-3)).toEqual({ text: "atrasada 3 días", overdue: true });
  });

  it("atraso por ritmo y ritmo válido", () => {
    expect(formatArrears("weekly", 1)).toBe("1 semana atrasada");
    expect(formatArrears("weekly", 2)).toBe("2 semanas atrasadas");
    expect(formatArrears("biweekly", 1)).toBe("1 quincena atrasada");
    expect(formatArrears("biweekly", 3)).toBe("3 quincenas atrasadas");
    expect(formatArrears("monthly", 1)).toBe("1 mes atrasado");
    expect(formatArrears("monthly", 2)).toBe("2 meses atrasados");
    expect(isPayRunPeriod("weekly")).toBe(true);
    expect(isPayRunPeriod("none")).toBe(false);
  });
});

describe("texto del corte por ritmo (ST-13)", () => {
  it.each([
    ["weekly", "semanales, con sus semanas atrasadas", "Semanas"],
    ["biweekly", "quincenales, con sus quincenas atrasadas", "Quincenas"],
    ["monthly", "mensuales, con sus meses atrasados", "Meses"],
  ] as const)("%s", (rhythm, subtitle, column) => {
    expect(payRunCopy.header.subtitle("viernes 11 dic", rhythm)).toContain(subtitle);
    expect(payRunCopy.columns.periodsByRhythm[rhythm]).toBe(column);
    expect(payRunCopy.panel.periodsPaid[rhythm]).toBe(`${column} que se le pagan`);
  });
});

describe("payRunPrimaryAction (D5, VP-3; P1-4 por etapas en F7)", () => {
  const actions = { singleStep: allowed, submit: allowed, approve: allowed, disburse: allowed };
  const stages = (over: Partial<{ toWrite: number; toApprove: number; toRegister: number; paid: number }> = {}) => ({
    toWrite: 0,
    toApprove: 0,
    toRegister: 0,
    paymentsToRegister: over.toRegister ?? 0,
    paid: 0,
    ...over,
  });

  it("un responsable → «Revisar y pagar»; si R5 no lo permite → «Enviar a autorizar»", () => {
    expect(resolvePayRunPrimaryAction({ actions, stages: stages({ toWrite: 3 }) }).kind).toBe("review_and_pay");
    expect(
      resolvePayRunPrimaryAction({
        actions: { ...actions, singleStep: denied("counterpart_available") },
        stages: stages({ toWrite: 3 }),
      }),
    ).toEqual({ kind: "submit", enabled: true, disabledReason: null });
  });

  it("sin permiso de enviar → deshabilitada con motivo humano", () => {
    const result = resolvePayRunPrimaryAction({
      actions: { ...actions, singleStep: denied("missing_permission"), submit: denied("missing_permission") },
      stages: stages({ toWrite: 1 }),
    });
    expect(result).toEqual({
      kind: "submit",
      enabled: false,
      disabledReason: "Tu rol no tiene permiso para este paso.",
    });
  });

  it("P1-4: con todos los listos ya autorizados, la acción es «Registrar pago» aunque haya pendientes en atención", () => {
    expect(resolvePayRunPrimaryAction({ actions, stages: stages({ toRegister: 19 }) }).kind).toBe("register");
    expect(resolvePayRunPrimaryAction({ actions, stages: stages({ toApprove: 2, toRegister: 5 }) }).kind).toBe(
      "approve",
    );
    expect(resolvePayRunPrimaryAction({ actions, stages: stages({ paid: 4 }) }).kind).toBe("none");
  });

  it("autorizar sin permiso → deshabilitada con motivo; nada listo → deshabilitada", () => {
    expect(
      resolvePayRunPrimaryAction({
        actions: { ...actions, approve: denied("not_exempt_role") },
        stages: stages({ toApprove: 1 }),
      }),
    ).toEqual({ kind: "approve", enabled: false, disabledReason: "Tu rol no puede autorizar sus propios pagos." });
    expect(resolvePayRunPrimaryAction({ actions, stages: stages() })).toEqual({
      kind: "submit",
      enabled: false,
      disabledReason: "Sin operadores listos.",
    });
  });

  it("registrar sin poder → el motivo habla de registrar, no de autorizar", () => {
    const reasonFor = (reason: string, toRegister = 2) =>
      resolvePayRunPrimaryAction({
        actions: { ...actions, disburse: denied(reason) },
        stages: stages({ toRegister }),
      });
    expect(reasonFor("other_can_register")).toEqual({
      kind: "register",
      enabled: false,
      disabledReason: "Participaste en estos pagos: los registra otra persona.",
    });
    expect(reasonFor("other_can_register", 1).disabledReason).toBe(
      "Participaste en este pago: lo registra otra persona.",
    );
    expect(reasonFor("missing_permission").disabledReason).toBe(
      "Tu rol no tiene permiso para este paso.",
    );
  });

  it("con pagos por armar y otros en camino, avanzar los que van en camino es lo primero", () => {
    const twoSteps = { ...actions, singleStep: denied("counterpart_available") };
    const kinds = (
      over: Parameters<typeof stages>[0],
      sent = true,
      allowedActions: Parameters<typeof resolvePayRunActions>[0]["actions"] = twoSteps,
    ) =>
      resolvePayRunActions({ actions: allowedActions, stages: stages(over), sent }).map(
        (action) => action.kind,
      );
    expect(kinds({ toWrite: 1, toApprove: 14 })).toEqual(["approve", "submit"]);
    expect(
      kinds({ toWrite: 1, toApprove: 14 }, true, { ...twoSteps, approve: denied("missing_permission") }),
    ).toEqual(["submit"]);
    expect(kinds({ toWrite: 1, toRegister: 14 })).toEqual(["register", "submit"]);
    expect(kinds({ toWrite: 1, toRegister: 14 }, false)).toEqual(["submit"]);
    expect(kinds({ toWrite: 3 })).toEqual(["submit"]);
    expect(kinds({ toApprove: 2, toRegister: 5 })).toEqual(["approve"]);
  });

  it("H4: 2 pasos en un paso, 3 con autorización; el paso activo sigue a las etapas", () => {
    expect(payRunSteps("to_review", true).map((s) => s.label)).toEqual(["Armar y pagar", "Registrar"]);
    const steps = payRunSteps("in_approval", false);
    expect(steps.map((s) => [s.label, s.active, s.done])).toEqual([
      ["Revisar", false, true],
      ["Autorizar", true, false],
      ["Registrar", false, false],
    ]);
    expect(payRunSteps("to_review", false, stages({ toRegister: 3 })).map((s) => s.active)).toEqual([
      false,
      false,
      true,
    ]);
  });
});
