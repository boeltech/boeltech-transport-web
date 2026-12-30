import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { opsCollectionsCopy } from "./opsCollectionsCopy";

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
