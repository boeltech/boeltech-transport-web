import { describe, expect, it } from "vitest";
import {
  currentTariffSegment,
  lastEndedTariffSegment,
  laterTariffConflictKind,
  latestMinEffectiveFrom,
  nextStartAfterTariff,
  hasPriorTariffSegment,
  isFirstTariffAssignment,
  isMidPeriod,
  midPeriodForDate,
  operatorsLeftWithoutTariff,
  overrideTooEarly,
  periodContainingDate,
  planTariffChange,
  resolveChosenEffectiveFrom,
} from "./tariffChangePlan";
import { tariffCopy } from "../copy/tariffCopy";

const suggested = new Map<string, string | null>([
  ["a", "2026-12-01"],
  ["b", "2026-12-08"],
  ["c", "2026-12-01"],
  ["d", null],
]);

const minEffective = new Map<string, string | null>([
  ["a", "2026-11-01"],
  ["b", "2026-12-08"],
  ["c", "2026-12-01"],
  ["d", null],
]);

describe("choque con una tarifa que empieza después (ST-3, ST-21)", () => {
  const reason = "previous_starts_on_or_after" as const;

  it.each([
    ["ayer", "2026-12-27", "in_use"],
    ["hoy", "2026-12-28", "in_use"],
    ["mañana", "2026-12-29", "scheduled"],
    ["sin fecha", null, "in_use"],
  ])("empieza %s", (_case, existingEffectiveFrom, kind) => {
    expect(laterTariffConflictKind({ reason, existingEffectiveFrom }, "2026-12-28")).toBe(kind);
  });

  it.each(["ASSIGNMENT_NOT_SCHEDULED", "ASSIGNMENT_IN_USE"])(
    "%s sin motivo: ya no se puede reemplazar",
    (code) => {
      expect(
        laterTariffConflictKind({ code, existingEffectiveFrom: "2027-01-04" }, "2026-12-28"),
      ).toBe("in_use");
    },
  );

  it("otro choque no es de este tipo", () => {
    expect(laterTariffConflictKind({ reason: "period_settled" }, "2026-12-28")).toBeNull();
    expect(laterTariffConflictKind(undefined, "2026-12-28")).toBeNull();
  });

  it("la salida es el siguiente periodo de su ritmo, sin caer en lo ya pagado", () => {
    expect(nextStartAfterTariff("2026-12-28", "weekly", null)).toBe("2027-01-04");
    expect(nextStartAfterTariff("2026-12-16", "biweekly", "2026-12-16")).toBe("2027-01-01");
    expect(nextStartAfterTariff("2026-12-01", "monthly", null)).toBe("2027-01-01");
    expect(nextStartAfterTariff("2026-12-07", "weekly", "2026-12-21")).toBe("2026-12-21");
    expect(nextStartAfterTariff("2026-12-07", "weekly", "2026-12-23")).toBe("2026-12-28");
    expect(nextStartAfterTariff("2026-12-07", null, null)).toBeNull();
  });

  it("la fecha que sirve a todos es el mínimo más tardío", () => {
    expect(latestMinEffectiveFrom(minEffective)).toBe("2026-12-08");
    expect(latestMinEffectiveFrom(new Map())).toBeNull();
  });
});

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
});

describe("overrideTooEarly (TEC-A F2 · D5)", () => {
  it("permite fechas antes del sugerido si respetan minEffectiveFrom (D5)", () => {
    const onlyA = new Map<string, string | null>([["a", "2026-11-01"]]);
    // a: min 1 nov → 5 nov OK; 31 oct no
    expect(overrideTooEarly("2026-11-05", onlyA)).toBe(false);
    expect(overrideTooEarly("2026-10-31", onlyA)).toBe(true);
  });

  it("en lote bloquea si la fecha es temprana para cualquier operador", () => {
    // b: min 8 dic → 5 dic demasiado temprano para el lote
    expect(overrideTooEarly("2026-12-05", minEffective)).toBe(true);
    expect(overrideTooEarly("2026-12-08", minEffective)).toBe(false);
    expect(overrideTooEarly(null, minEffective)).toBe(false);
  });

  it("sin mínimos (API anterior) no bloquea por sugeridos ausentes", () => {
    const empty = new Map<string, string | null>([["a", null]]);
    expect(overrideTooEarly("2026-01-01", empty)).toBe(false);
  });
});

describe("isFirstTariffAssignment / historial (T1)", () => {
  const closed = [{ change: "closed" as const }];
  const onlyNew = [{ change: "new" as const }];

  it("mode=assign con timeline closed → NO PrimeraTarifa (caso Adriana)", () => {
    expect(hasPriorTariffSegment(closed)).toBe(true);
    expect(
      isFirstTariffAssignment({
        timeline: closed,
        modeAssign: true,
        firstUnpaidTripDay: "2026-10-12",
      }),
    ).toBe(false);
  });

  it("mode=assign sin historial → PrimeraTarifa", () => {
    expect(
      isFirstTariffAssignment({
        timeline: onlyNew,
        modeAssign: true,
        firstUnpaidTripDay: "2026-10-12",
      }),
    ).toBe(true);
    expect(
      isFirstTariffAssignment({
        timeline: [],
        modeAssign: true,
        firstUnpaidTripDay: null,
      }),
    ).toBe(true);
  });

  it("mode=change sin historial + firstUnpaid → PrimeraTarifa", () => {
    expect(
      isFirstTariffAssignment({
        timeline: [],
        modeAssign: false,
        firstUnpaidTripDay: "2026-10-12",
      }),
    ).toBe(true);
  });

  it("copy Reasignar no dice «Nunca ha tenido tarifa»", () => {
    const text = tariffCopy.change.descriptionReassign(
      "Operador Foráneo Estándar v2",
      "11 oct",
      "semanal",
    );
    expect(text).toContain("tuvo Operador Foráneo Estándar v2 hasta el 11 oct");
    expect(text).not.toMatch(/Nunca ha tenido tarifa/i);
  });
});

describe("isMidPeriod / resolveChosenEffectiveFrom (D4)", () => {
  const period = { start: "2026-12-07", end: "2026-12-13" };

  it("detecta mitad de periodo", () => {
    expect(isMidPeriod("2026-12-10", period)).toBe(true);
    expect(isMidPeriod("2026-12-07", period)).toBe(false);
    expect(isMidPeriod("2026-12-14", period)).toBe(false);
    expect(isMidPeriod("2026-12-10", null)).toBe(false);
  });

  it("P2-4: mitad de un periodo posterior al sugerido (p. ej. 17 dic)", () => {
    expect(periodContainingDate("2026-12-17", "weekly")).toEqual({
      start: "2026-12-14",
      end: "2026-12-20",
    });
    const mid = midPeriodForDate("2026-12-17", "weekly", period);
    expect(mid.mid).toBe(true);
    expect(mid.period).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(mid.nextStart).toBe("2026-12-21");
    // El periodo del sugerido (7–13) no marca mitad en 17 dic.
    expect(isMidPeriod("2026-12-17", period)).toBe(false);
  });

  it("periodo actual = periodo que contiene hoy (T3 · 9 dic semanal → 7 dic)", () => {
    expect(periodContainingDate("2026-12-09", "weekly")).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(
      resolveChosenEffectiveFrom({
        choice: "current",
        otherDate: null,
        midPeriodChoice: null,
        nextPeriodStart: "2026-10-19",
        currentPeriod: { start: "2026-10-12", end: "2026-10-18" },
        todayPeriodStart: "2026-12-07",
      }),
    ).toBe("2026-12-07");
  });

  it("suggested → null (cada uno con su fecha)", () => {
    expect(
      resolveChosenEffectiveFrom({
        choice: "suggested",
        otherDate: "2026-12-10",
        midPeriodChoice: null,
        nextPeriodStart: "2026-12-14",
        currentPeriod: period,
      }),
    ).toBeNull();
  });

  it("siguiente periodo", () => {
    expect(
      resolveChosenEffectiveFrom({
        choice: "next",
        otherDate: null,
        midPeriodChoice: null,
        nextPeriodStart: "2026-12-14",
        currentPeriod: period,
      }),
    ).toBe("2026-12-14");
  });

  it("otra fecha a mitad → salida siguiente (default) o inicio de periodo", () => {
    expect(
      resolveChosenEffectiveFrom({
        choice: "other",
        otherDate: "2026-12-10",
        midPeriodChoice: null,
        nextPeriodStart: "2026-12-14",
        currentPeriod: period,
      }),
    ).toBe("2026-12-14");
    expect(
      resolveChosenEffectiveFrom({
        choice: "other",
        otherDate: "2026-12-10",
        midPeriodChoice: "period_start",
        nextPeriodStart: "2026-12-14",
        currentPeriod: period,
      }),
    ).toBe("2026-12-07");
  });

  it("otra fecha en inicio de periodo se usa tal cual", () => {
    expect(
      resolveChosenEffectiveFrom({
        choice: "other",
        otherDate: "2026-12-14",
        midPeriodChoice: null,
        nextPeriodStart: "2026-12-14",
        currentPeriod: period,
      }),
    ).toBe("2026-12-14");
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

describe("currentTariffSegment / lastEndedTariffSegment", () => {
  const seg = (id: string, effectiveFrom: string, effectiveTo: string | null, change: "closed" | "unchanged" | "new") => ({
    id,
    effectiveFrom,
    effectiveTo,
    change,
  });
  const today = "2026-12-26";

  it("con historial toma la que se cierra, no la más antigua", () => {
    const timeline = [
      seg("vieja", "2026-09-01", "2026-09-28", "unchanged"),
      seg("actual", "2026-09-29", "2026-12-25", "closed"),
      seg("nueva", today, null, "new"),
    ];
    expect(currentTariffSegment(timeline, today)?.id).toBe("actual");
    expect(lastEndedTariffSegment(timeline, today)?.id).toBe("vieja");
  });

  it("sin vigente: no inventa una actual y recuerda la última que terminó", () => {
    const timeline = [
      seg("a", "2026-09-01", "2026-09-28", "unchanged"),
      seg("b", "2026-09-29", "2026-11-30", "unchanged"),
      seg("futura", "2027-01-04", null, "unchanged"),
    ];
    expect(currentTariffSegment(timeline, today)).toBeNull();
    expect(lastEndedTariffSegment(timeline, today)?.id).toBe("b");
  });

  it("sin timeline devuelve null", () => {
    expect(currentTariffSegment(undefined, today)).toBeNull();
    expect(lastEndedTariffSegment([], today)).toBeNull();
  });
});
