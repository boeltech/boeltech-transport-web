import { describe, expect, it } from "vitest";
import {
  formatArrears,
  formatDaysToPay,
  formatPayDay,
  formatPeriodShort,
  isPayRunPeriod,
} from "./payRunFormat";
import { payRunSteps, resolvePayRunPrimaryAction } from "./payRunPrimaryAction";

const allowed = { allowed: true, reason: null };
const denied = (reason: string) => ({ allowed: false, reason });

describe("payRunFormat (F6)", () => {
  it("día de pago y rangos cortos en es-MX", () => {
    expect(formatPayDay("2026-12-11")).toBe("Vie 11 dic");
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
    expect(formatArrears("weekly", 2)).toBe("Atrasado 2 semanas");
    expect(formatArrears("biweekly", 1)).toBe("Atrasado 1 quincena");
    expect(isPayRunPeriod("weekly")).toBe(true);
    expect(isPayRunPeriod("none")).toBe(false);
  });
});

describe("payRunPrimaryAction (D5, VP-3)", () => {
  const actions = { singleStep: allowed, submit: allowed, approve: allowed, disburse: allowed };

  it("un responsable → «Revisar y pagar»; si R5 no lo permite → «Enviar a autorizar»", () => {
    expect(resolvePayRunPrimaryAction({ state: "to_review", actions, toWriteCount: 3 }).kind).toBe(
      "review_and_pay",
    );
    expect(
      resolvePayRunPrimaryAction({
        state: "to_review",
        actions: { ...actions, singleStep: denied("counterpart_available") },
        toWriteCount: 3,
      }),
    ).toEqual({ kind: "submit", enabled: true, disabledReason: null });
  });

  it("sin permiso de enviar → deshabilitada con motivo humano", () => {
    const result = resolvePayRunPrimaryAction({
      state: "to_review",
      actions: { ...actions, singleStep: denied("missing_permission"), submit: denied("missing_permission") },
      toWriteCount: 1,
    });
    expect(result).toEqual({
      kind: "submit",
      enabled: false,
      disabledReason: "Tu rol no tiene permiso para este paso.",
    });
  });

  it("en autorización y por registrar según `actions`; pagada sin botón", () => {
    expect(resolvePayRunPrimaryAction({ state: "in_approval", actions, toWriteCount: 0 }).kind).toBe("approve");
    expect(resolvePayRunPrimaryAction({ state: "to_register", actions, toWriteCount: 0 }).kind).toBe("register");
    expect(resolvePayRunPrimaryAction({ state: "paid", actions, toWriteCount: 0 }).kind).toBe("none");
  });

  it("H4: 2 pasos en un paso, 3 con autorización", () => {
    expect(payRunSteps("to_review", true).map((s) => s.label)).toEqual(["Revisar y pagar", "Registrar"]);
    const steps = payRunSteps("in_approval", false);
    expect(steps.map((s) => [s.label, s.active, s.done])).toEqual([
      ["Revisar", false, true],
      ["Autorizar", true, false],
      ["Registrar", false, false],
    ]);
  });
});
