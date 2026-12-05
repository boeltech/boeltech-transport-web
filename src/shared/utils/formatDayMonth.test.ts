import { describe, expect, it } from "vitest";
import { formatDayMonth } from "./dateUtils";

describe("formatDayMonth (W1)", () => {
  it("día y mes corto, sin punto", () => {
    expect(formatDayMonth("2026-11-23")).toBe("23 nov");
  });

  it("vacío o inválido → —", () => {
    expect(formatDayMonth(null)).toBe("—");
    expect(formatDayMonth("  ")).toBe("—");
    expect(formatDayMonth("no-es-fecha")).toBe("—");
  });
});
