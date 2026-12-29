import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./formatRelativeTime";

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-10-18T12:00:00.000Z");

  it("formats just now / minutes / hours", () => {
    expect(formatRelativeTime("2026-10-18T11:59:40.000Z", now)).toBe(
      "Hace un momento",
    );
    expect(formatRelativeTime("2026-10-18T11:50:00.000Z", now)).toBe(
      "Hace 10 min",
    );
    expect(formatRelativeTime("2026-10-18T09:00:00.000Z", now)).toBe(
      "Hace 3 h",
    );
  });

  it("por debajo de 3 h dice horas y minutos", () => {
    const ago = (minutes: number) =>
      formatRelativeTime(new Date(now - minutes * 60_000).toISOString(), now);
    expect(ago(60)).toBe("Hace 1 h");
    expect(ago(119)).toBe("Hace 1 h 59 min");
    expect(ago(179)).toBe("Hace 2 h 59 min");
    expect(ago(200)).toBe("Hace 3 h");
  });

  it("handles null", () => {
    expect(formatRelativeTime(null, now)).toBe("—");
  });
});
