import { describe, expect, it } from "vitest";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  daysBetweenYmd,
  describeOperatorPayments,
  describeSelectionPeriod,
} from "./settlementPeriodText";

const pay = (periodStart: string, periodEnd: string) => ({
  settlementKind: "regular" as const,
  periodStart,
  periodEnd,
});
const reimbursement = {
  settlementKind: "reimbursement_only" as const,
  periodStart: "2026-01-01",
  periodEnd: "2026-01-01",
};
const complement = { ...pay("2026-12-14", "2026-12-20"), settlementKind: "complement" as const };
const W1 = pay("2026-11-30", "2026-12-06");
const W2 = pay("2026-12-07", "2026-12-13");
const W3 = pay("2026-12-14", "2026-12-20");
const Q1 = pay("2026-11-16", "2026-11-30");
const Q2 = pay("2026-12-01", "2026-12-15");
const MONTH = pay("2026-12-01", "2026-12-31");

describe("describeSelectionPeriod", () => {
  it.each([
    ["una semana", [W3, W3], "Semana 14 – 20 dic"],
    ["una quincena", [Q2], "Quincena 1 – 15 dic"],
    ["quincena de 13 días", [pay("2027-02-16", "2027-02-28")], "Quincena 16 – 28 feb"],
    ["quincena de 16 días", [pay("2026-12-16", "2026-12-31")], "Quincena 16 – 31 dic"],
    ["otra duración", [MONTH], "Periodo 1 – 31 dic"],
    ["varias semanas, en cualquier orden", [W3, W1, W2, W1], "3 semanas, 30 nov – 20 dic"],
    ["varias quincenas", [Q1, Q2], "2 quincenas, 16 nov – 15 dic"],
    ["mezclados", [Q2, W3], "2 periodos, 1 – 20 dic"],
    ["varios de otra duración", [pay("2026-11-01", "2026-11-30"), MONTH], "2 periodos, 1 nov – 31 dic"],
    ["semana y reembolsos", [W3, reimbursement], "Semana 14 – 20 dic y reembolsos"],
    ["solo reembolsos", [reimbursement], "Reembolsos"],
    ["semana y complemento", [W3, complement], "Semana 14 – 20 dic y pagos fuera de ciclo"],
    ["solo complementos", [complement, reimbursement], "Pagos fuera de ciclo"],
    ["cruza de año", [pay("2026-12-28", "2027-01-03")], "Semana 28 dic 2026 – 3 ene 2027"],
    ["fecha con hora", [pay("2026-12-14T00:00:00Z", "2026-12-20T00:00:00Z")], "Semana 14 – 20 dic"],
    ["falta una fecha", [W3, pay("2026-12-07", "")], null],
  ])("%s", (_case, rows, expected) => {
    expect(describeSelectionPeriod(rows)).toBe(expected);
  });

  it("sin periodo, la descripción empieza por los pagos", () => {
    const { description } = settlementsCopy.workbench.batchRegister;
    expect(description(null, 1, "$10.00")).toBe("1 pago · $10.00");
    expect(description("Semana 14 – 20 dic", 6, "$56,390.00")).toBe(
      "Semana 14 – 20 dic · 6 pagos · $56,390.00",
    );
  });
});

describe("describeOperatorPayments", () => {
  it.each([
    ["semanas distintas", [W1, W2], "2 semanas"],
    ["quincenas distintas", [Q1, Q2], "2 quincenas"],
    ["semana y quincena", [W1, Q2], "2 pagos"],
    ["la misma semana dos veces", [W1, W1], "2 pagos"],
    ["semana y reembolsos", [W1, reimbursement], "2 pagos"],
    ["semana y complemento", [W1, complement], "2 pagos"],
    ["falta una fecha", [W1, pay("", "2026-12-13")], "2 pagos"],
  ])("%s", (_case, rows, expected) => {
    expect(describeOperatorPayments(rows)).toBe(expected);
  });
});

it("daysBetweenYmd cuenta entre meses", () => {
  expect(daysBetweenYmd("2026-11-30", "2026-12-06")).toBe(6);
  expect(daysBetweenYmd("2026-12-06", "2026-11-30")).toBe(-6);
});
