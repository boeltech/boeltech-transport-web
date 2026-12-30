import { describe, expect, it } from "vitest";
import { chargeTotals } from "./chargeTotals";
import {
  evaluateCorrection,
  linesFromInvoice,
  parseSignedAmount,
  sameLines,
  type CorrectionLine,
} from "./correctAmountForm";
import { daysBetween, dueDateErrors, dueDateRange } from "./dueDateForm";

const line = (over: Partial<CorrectionLine> = {}): CorrectionLine => ({
  key: "a",
  kind: "subscription",
  code: "FLOTA-S",
  description: "Plan Flota",
  quantity: "1",
  price: "1,900.00",
  ...over,
});
const discount = (price: string, over: Partial<CorrectionLine> = {}) =>
  line({ key: "d", kind: "adjustment", code: null, description: "Descuento", price, ...over });

describe("Corregir el monto", () => {
  it("vista previa: misma aritmética que el API", () => {
    // Casos de `computeCommercialTotals`: Math.round(subtotal * 0.16).
    expect(chargeTotals(190_000)).toEqual({ subtotalCents: 190_000, taxCents: 30_400, totalCents: 220_400 });
    expect(chargeTotals(527_586)).toEqual({ subtotalCents: 527_586, taxCents: 84_414, totalCents: 612_000 });
    expect(chargeTotals(3)).toEqual({ subtotalCents: 3, taxCents: 0, totalCents: 3 });
  });

  it("pesos con signo", () => {
    expect(parseSignedAmount("-500")).toBe(-50_000);
    expect(parseSignedAmount("−1,200.50")).toBe(-120_050);
    expect(parseSignedAmount("$1,200")).toBe(120_000);
    expect(parseSignedAmount("--5")).toBeNull();
    expect(parseSignedAmount("abc")).toBeNull();
  });

  it("precarga los conceptos y conserva el importe si cantidad por precio no lo da", () => {
    const item = { saasInvoiceId: "i", code: null, sortOrder: 0 };
    const lines = linesFromInvoice({
      planCode: "FLOTA-S",
      subtotalCents: 0,
      items: [
        { ...item, id: "1", kind: "module", description: "Addon", quantity: 3, unitPriceCents: 100, totalCents: 300 },
        { ...item, id: "2", kind: "overage", description: "Timbres", quantity: 3, unitPriceCents: 33, totalCents: 100 },
        { ...item, id: "3", kind: "adjustment", description: "Descuento", quantity: 1, unitPriceCents: -5000, totalCents: -5000 },
      ],
    });
    expect(lines.map((l) => [l.quantity, l.price])).toEqual([["3", "1.00"], ["1", "1.00"], ["1", "-50.00"]]);
  });

  it("con descuento: líneas y total listos para el API", () => {
    const r = evaluateCorrection([line(), discount("-500")]);
    expect(r.totals?.totalCents).toBe(162_400);
    expect(r.items?.[1]).toEqual({
      kind: "adjustment", code: null, description: "Descuento", quantity: 1, unitPriceCents: -50_000,
    });
  });

  it("no deja pasar lo que el API rechaza", () => {
    expect(evaluateCorrection([line({ quantity: "1.5" })]).lineErrors[0]?.quantity).toBeTruthy();
    expect(evaluateCorrection([line({ price: "-1" })]).lineErrors[0]?.price).toMatch(/Solo un ajuste/);
    expect(evaluateCorrection([line(), discount("-1", { quantity: "2" })]).lineErrors[1]?.quantity).toBeTruthy();
    expect(evaluateCorrection([line({ price: "0" })]).formError).toMatch(/mayor que cero/);
    const spread = [line({ price: "100" }), line({ key: "b", price: "100" }), discount("-150")];
    expect(evaluateCorrection(spread).formError).toBe(
      "El descuento debe ser menor que el concepto más alto. Redúcelo o, si un concepto ya no se cobra, quítalo.",
    );
    expect(evaluateCorrection(spread).items).toBeNull();
  });

  it("descuento contra el concepto más alto: igual no pasa, un centavo menos sí", () => {
    const pair = [line({ price: "100" }), line({ key: "b", price: "100" })];
    expect(evaluateCorrection([...pair, discount("-100")]).items).toBeNull();
    expect(evaluateCorrection([...pair, discount("-99.99")]).items).not.toBeNull();
  });

  it.each([
    ["", /^Escribe qué se cobra/],
    ["   \t", /^Escribe qué se cobra/],
    ["…—", /^Escribe qué se cobra/],
    ["\u200B", /^Escribe qué se cobra/],
    ["Plan | Flota", /signo «\|»/],
    ["Plan\u0000Flota", /caracteres de control/],
    ["Plan \uD800", /caracteres de control/],
    ["Plan \uFFFE", /caracteres de control/],
  ])("descripción que no se puede timbrar: %j", (description, message) => {
    for (const l of [line({ description }), line({ description, price: "0" })]) {
      const r = evaluateCorrection([l, line({ key: "b" })]);
      expect(r.lineErrors[0]?.description).toMatch(message);
      expect(r.items).toBeNull();
    }
    expect(
      evaluateCorrection([line(), discount("-1", { description })]).lineErrors[1]?.description,
    ).toMatch(message);
  });

  it("normaliza la descripción al enviar y al comparar; acentos, & y emojis pasan", () => {
    const r = evaluateCorrection([line({ description: "  Operación &\n\tGPS\u00A0 <12> 🚚 " })]);
    expect(r.items?.[0]?.description).toBe("Operación & GPS <12> 🚚");
    expect(sameLines([line()], [line({ description: " Plan \n Flota " })])).toBe(true);
  });

  it("cantidad e importe dentro del tope del API; precio 0 pasa", () => {
    const free = (quantity: string) => evaluateCorrection([line(), line({ key: "b", price: "0", quantity })]);
    expect(free("2147483647").items).not.toBeNull();
    expect(free("2147483648").lineErrors[1]?.quantity).toBe(
      "La cantidad de un concepto es demasiado alta.",
    );
    expect(evaluateCorrection([line({ price: "21474836.47" })]).formError).toMatch(/demasiado alto/);
  });

  it("detecta que no cambió nada, aunque el precio se escriba distinto", () => {
    expect(sameLines([line()], [line({ price: "1900" })])).toBe(true);
    expect(sameLines([line()], [line({ price: "1901" })])).toBe(false);
  });
});

describe("Cambiar el vencimiento", () => {
  // 20:00 en México, ya 27 en UTC.
  const range = dueDateRange(new Date("2026-11-27T02:00:00Z"));

  it("de hoy a 90 días, en días de México", () => {
    expect(range).toEqual({ min: "2026-11-26", max: "2027-02-24" });
    expect(daysBetween(range.min, "2026-12-05")).toBe(9);
  });

  it("fecha y motivo", () => {
    const reason = "Prórroga acordada";
    const check = (date: string) => dueDateErrors({ date, reason, current: "2026-12-01" }, range).date;
    expect(check("2026-11-26")).toBeUndefined();
    expect(check("2027-02-24")).toBeUndefined();
    expect(check("2026-11-25")).toBeTruthy();
    expect(check("2027-02-25")).toBeTruthy();
    expect(check("2026-12-01")).toMatch(/ya vence ese día/);
    expect(dueDateErrors({ date: "2026-12-05", reason: "corto", current: null }, range).reason).toBeTruthy();
  });
});
