import { describe, expect, it } from "vitest";
import { buildTimelineMarkPlacements } from "./tariffTimelineMarks";

describe("buildTimelineMarkPlacements", () => {
  it("solo extremos cuando no hay marks de junction", () => {
    const marks = buildTimelineMarkPlacements({
      rangeStart: "2026-09-01",
      rangeEnd: "2026-12-28",
      endLabel: "sin fin",
    });
    expect(marks.map((m) => ({ kind: m.kind, label: m.label }))).toEqual([
      { kind: "start", label: "1 sep" },
      { kind: "end", label: "sin fin" },
    ]);
  });

  it("Juan-like: junta fin cerrado + inicio nueva en cluster centrado", () => {
    const marks = buildTimelineMarkPlacements({
      rangeStart: "2026-08-31",
      rangeEnd: "2027-01-03",
      endLabel: "sin fin",
      marks: [{ at: "2026-12-06" }, { at: "2026-12-07" }],
    });
    expect(marks).toHaveLength(3);
    expect(marks[0]).toMatchObject({ kind: "start", label: "31 ago" });
    expect(marks[1]).toMatchObject({
      kind: "junction",
      label: "6 dic · 7 dic",
    });
    expect(marks[2]).toMatchObject({ kind: "end", label: "sin fin" });
    expect(marks[1]!.pct).toBeGreaterThan(20);
    expect(marks[1]!.pct).toBeLessThan(80);
  });

  it("ignora marks fuera del rango y deduplica el extremo", () => {
    const marks = buildTimelineMarkPlacements({
      rangeStart: "2026-09-01",
      rangeEnd: "2026-12-28",
      endLabel: "sin fin",
      marks: [
        { at: "2026-08-01" },
        { at: "2026-09-01" },
        { at: "2026-10-11" },
        { at: "2027-02-01" },
      ],
    });
    expect(marks.map((m) => m.label)).toEqual(["1 sep", "11 oct", "sin fin"]);
  });
});
