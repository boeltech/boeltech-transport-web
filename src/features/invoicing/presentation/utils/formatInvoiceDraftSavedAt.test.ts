import { describe, expect, it } from "vitest";
import {
  formatInvoiceDraftSavedLabel,
  formatInvoiceDraftSavedWhen,
} from "./formatInvoiceDraftSavedAt";

describe("formatInvoiceDraftSavedAt (A1-F2)", () => {
  it("hoy + hora en CDMX", () => {
    // 2026-12-11 15:47 UTC = 09:47 America/Mexico_City (UTC-6)
    const now = new Date("2026-12-11T20:00:00.000Z");
    expect(
      formatInvoiceDraftSavedWhen("2026-12-11T15:47:00.000Z", now),
    ).toBe("hoy 09:47");
  });

  it("otro día: fecha + hora", () => {
    const now = new Date("2026-12-11T20:00:00.000Z");
    const label = formatInvoiceDraftSavedWhen(
      "2026-11-17T15:47:00.000Z",
      now,
    );
    expect(label).toMatch(/17\s+nov/i);
    expect(label).toMatch(/09:47/);
  });

  it("arma Guardado · usuario", () => {
    const now = new Date("2026-12-11T20:00:00.000Z");
    expect(
      formatInvoiceDraftSavedLabel({
        updatedAt: "2026-12-11T15:47:00.000Z",
        userName: "Rosa Alcántara",
        now,
      }),
    ).toBe("Guardado hoy 09:47 · Rosa Alcántara");
  });
});
