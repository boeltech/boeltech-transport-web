import { describe, expect, it } from "vitest";
import { resolveNextCutWindow } from "./BillingSchemeCalendar";

describe("resolveNextCutWindow (W19)", () => {
  it("cut_date ya pasado → ventana del próximo corte [cut_date, next − 1]", () => {
    expect(
      resolveNextCutWindow({
        cutDate: "2026-11-30",
        inclusiveStart: "2026-11-23",
        inclusiveEnd: "2026-11-29",
        nextCutAt: "2026-12-07",
      }),
    ).toEqual({
      cutDate: "2026-12-07",
      inclusiveStart: "2026-11-30",
      inclusiveEnd: "2026-12-06",
    });
  });

  it("cut_date = next_cut_at → usa la ventana del preview", () => {
    expect(
      resolveNextCutWindow({
        cutDate: "2026-12-07",
        inclusiveStart: "2026-11-30",
        inclusiveEnd: "2026-12-06",
        nextCutAt: "2026-12-07",
      }),
    ).toEqual({
      cutDate: "2026-12-07",
      inclusiveStart: "2026-11-30",
      inclusiveEnd: "2026-12-06",
    });
  });

  it("sin preview no inventa", () => {
    expect(resolveNextCutWindow(undefined)).toEqual({
      cutDate: null,
      inclusiveStart: null,
      inclusiveEnd: null,
    });
  });
});
