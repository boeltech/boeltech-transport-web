import { describe, expect, it } from "vitest";
import {
  filterClosedBillingPeriods,
  PAST_DUE_DAYS_UNTIL_PAUSE,
  resolvePastDueGraceDeadline,
  resolveTenantGraceDeadline,
  resolveTenantGraceStatus,
} from "./billingGrace";

describe("resolvePastDueGraceDeadline", () => {
  it("returns null without a usable period start", () => {
    expect(resolvePastDueGraceDeadline(null)).toBeNull();
    expect(resolvePastDueGraceDeadline("no-es-fecha")).toBeNull();
  });

  it(`adds ${PAST_DUE_DAYS_UNTIL_PAUSE} days from period start`, () => {
    const deadline = resolvePastDueGraceDeadline("2026-08-01T06:00:00.000Z");
    expect(deadline?.toISOString()).toBe("2026-08-15T06:00:00.000Z");
  });
});

describe("resolveTenantGraceDeadline", () => {
  it("prefers oldest_due_date from API when parseable", () => {
    const deadline = resolveTenantGraceDeadline({
      oldestDueDate: "2026-08-20T05:59:59.999Z",
      currentPeriodStart: "2026-08-01T06:00:00.000Z",
    });
    expect(deadline?.toISOString()).toBe("2026-08-20T05:59:59.999Z");
  });

  it("falls back to period_start+14 when oldest_due_date missing or invalid", () => {
    expect(
      resolveTenantGraceDeadline({
        oldestDueDate: null,
        currentPeriodStart: "2026-08-01T06:00:00.000Z",
      })?.toISOString(),
    ).toBe("2026-08-15T06:00:00.000Z");

    expect(
      resolveTenantGraceDeadline({
        oldestDueDate: "no-es-fecha",
        currentPeriodStart: "2026-08-01T06:00:00.000Z",
      })?.toISOString(),
    ).toBe("2026-08-15T06:00:00.000Z");
  });

  it("returns null when both sources are unusable", () => {
    expect(
      resolveTenantGraceDeadline({
        oldestDueDate: null,
        currentPeriodStart: null,
      }),
    ).toBeNull();
  });
});

describe("filterClosedBillingPeriods", () => {
  const history = [
    { periodKey: "2026-08", stampsUsed: 2 },
    { periodKey: "2026-07", stampsUsed: 40 },
    { periodKey: "2026-06", stampsUsed: 10 },
  ];

  it("excludes the current period key", () => {
    expect(filterClosedBillingPeriods(history, "2026-08")).toEqual([
      { periodKey: "2026-07", stampsUsed: 40 },
      { periodKey: "2026-06", stampsUsed: 10 },
    ]);
  });

  it("returns history unchanged without a current key", () => {
    expect(filterClosedBillingPeriods(history, null)).toEqual(history);
  });
});

describe("resolveTenantGraceStatus", () => {
  // 15 dic en CDMX, aunque en UTC ya sea 16.
  const DUE = "2026-12-16T05:59:59.999Z";

  it.each([
    ["mañana", "2026-12-14T18:00:00.000Z", "upcoming"],
    ["hoy", "2026-12-15T18:00:00.000Z", "upcoming"],
    ["ayer", "2026-12-16T18:00:00.000Z", "overdue"],
    ["último instante del 15 en CDMX", "2026-12-16T05:59:59.999Z", "upcoming"],
    ["primer instante del 16 en CDMX", "2026-12-16T06:00:00.000Z", "overdue"],
  ])("vence %s", (_name, now, expected) => {
    expect(resolveTenantGraceStatus({ oldestDueDate: DUE }, new Date(now))).toBe(expected);
  });

  it("inicio de periodo + 14 ya pasado no es un vencimiento", () => {
    const args = { oldestDueDate: null, currentPeriodStart: "2026-12-01T06:00:00.000Z" };
    expect(resolveTenantGraceStatus(args, new Date("2026-12-15T18:00:00.000Z"))).toBe("upcoming");
    expect(resolveTenantGraceStatus(args, new Date("2026-12-16T18:00:00.000Z"))).toBe(
      "reference_passed",
    );
    expect(
      resolveTenantGraceStatus(
        { ...args, oldestDueDate: "no-es-fecha" },
        new Date("2026-12-16T18:00:00.000Z"),
      ),
    ).toBe("reference_passed");
  });

  it("sin fechas conserva el texto de hoy", () => {
    expect(resolveTenantGraceStatus({}, new Date("2026-12-16T18:00:00.000Z"))).toBe("upcoming");
  });
});
