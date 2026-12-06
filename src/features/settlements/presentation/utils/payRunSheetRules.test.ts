import { describe, expect, it } from "vitest";
import { disbursedAtFor, parseOffset } from "./payRunSheetRules";

describe("Registrar pago (F7, D6)", () => {
  it("hoy manda el instante actual; otro día, mediodía en México (nunca futuro)", () => {
    const now = new Date("2026-12-06T18:30:00Z");
    expect(disbursedAtFor("2026-12-06", "2026-12-06", now)).toBe("2026-12-06T18:30:00.000Z");
    expect(disbursedAtFor("2026-12-04", "2026-12-06", now)).toBe("2026-12-04T12:00:00-06:00");
  });
});

describe("Configurar días de pago (F7, D3)", () => {
  it("último día del periodo es null; días válidos dentro del rango", () => {
    expect(parseOffset({ mode: "period_end", days: "" }, 15)).toBeNull();
    expect(parseOffset({ mode: "custom", days: "0" }, 15)).toBe(0);
    expect(parseOffset({ mode: "custom", days: " 5 " }, 15)).toBe(5);
  });

  it("fuera de rango o no numérico es inválido", () => {
    expect(parseOffset({ mode: "custom", days: "16" }, 15)).toBeUndefined();
    expect(parseOffset({ mode: "custom", days: "-1" }, 28)).toBeUndefined();
    expect(parseOffset({ mode: "custom", days: "" }, 28)).toBeUndefined();
    expect(parseOffset({ mode: "custom", days: "2.5" }, 28)).toBeUndefined();
  });
});
