import { describe, expect, it } from "vitest";
import { formatClockTime, formatShortDateTime, isSameDay } from "./formatClockTime";
import { formatSince } from "./formatSince";

/** 23:30 del 12 ene en el Centro; en UTC ya es 13. */
const late = "2027-01-13T05:30:00.000Z";
const nowMs = Date.parse("2027-01-12T20:20:00.000Z");
const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe("hora del Centro", () => {
  it("no depende de la zona de la computadora ni de UTC", () => {
    expect(formatShortDateTime(late)).toBe("12 ene, 23:30");
    expect(isSameDay(late, nowMs)).toBe(true);
    expect(formatClockTime(late, nowMs)).toBe("23:30");
    expect(formatClockTime("2027-01-12T05:59:00.000Z", nowMs)).toBe(
      "11 ene, 23:59",
    );
  });

  it("sin fecha válida no inventa", () => {
    expect(formatClockTime("x", nowMs)).toBe("—");
    expect(isSameDay(null, nowMs)).toBe(false);
  });
});

describe("formatSince", () => {
  it.each([
    ["2027-01-12T16:05:00Z", false, "desde las 10:05"],
    ["2027-01-12T17:30:00Z", true, "desde aprox. 11:30"],
    ["2026-12-29T00:10:00Z", false, "desde el 28 dic, 18:10"],
    ["2026-12-29T00:10:00Z", true, "desde el 28 dic, aprox. 18:10"],
  ])("%s, aprox. %s", (at, approximate, text) => {
    expect(plain(formatSince({ at, approximate }, nowMs))).toBe(text);
  });
});
