import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dueNote, opsCollectionsCopy } from "./opsCollectionsCopy";

describe("cierre · plazo del complemento de pago", () => {
  const { meta } = opsCollectionsCopy.close.invoicing;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    // Último minuto del 5 de enero en México; en UTC ya es día 6.
    ["2027-01-06T05:59:00Z", 1, "1 complemento de pago por timbrar, a más tardar el 5 ene 2027."],
    ["2027-01-06T05:59:00Z", 3, "3 complementos de pago por timbrar; el primero, a más tardar el 5 ene 2027."],
    ["2027-01-06T06:00:00Z", 1, "1 complemento de pago por timbrar; su plazo venció el 5 ene 2027."],
    ["2027-01-06T06:00:00Z", 3, "3 complementos de pago por timbrar; el plazo del primero venció el 5 ene 2027."],
  ])("%s con %i", (now, count, text) => {
    vi.setSystemTime(new Date(now));
    expect(meta(0, count, "2027-01-05")).toBe(text);
  });

  it("sin fecha no inventa plazo", () => {
    expect(meta(0, 1, null)).toBe("1 complemento de pago por timbrar.");
  });
});

describe("dueNote · días de calendario en CDMX (HS-81)", () => {
  // Vence el 5 de enero a las 23:59:59 de CDMX; en UTC ya es día 6.
  const row = { status: "open", daysOverdue: 0, dueDate: "2027-01-06T05:59:59Z" } as Parameters<
    typeof dueNote
  >[0];

  it.each([
    ["dos días antes", "2027-01-03T18:00:00Z", "en 2 días"],
    ["el día anterior por la mañana", "2027-01-04T14:00:00Z", "vence mañana"],
    ["el día anterior a las 23:59", "2027-01-05T05:59:00Z", "vence mañana"],
    ["el mismo día a las 00:00", "2027-01-05T06:00:00Z", "vence hoy"],
    ["el mismo día por la mañana", "2027-01-05T15:00:00Z", "vence hoy"],
    ["el mismo día a las 19:00, en UTC ya es el siguiente", "2027-01-06T01:00:00Z", "vence hoy"],
    ["el mismo día a las 23:59", "2027-01-06T05:59:00Z", "vence hoy"],
    // El API todavía manda 0 días de atraso.
    ["el día siguiente a las 00:00", "2027-01-06T06:00:00Z", "vencido 1 día"],
    ["dos días después", "2027-01-07T18:00:00Z", "vencido 2 días"],
  ])("%s", (_when, now, text) => {
    expect(dueNote(row, new Date(now)).text).toBe(text);
  });
});
