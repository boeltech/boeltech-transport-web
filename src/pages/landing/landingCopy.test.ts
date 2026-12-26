import { describe, expect, it } from "vitest";
import { getLandingFaqItems, landingCopy } from "./landingCopy";

function flattenCopy(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    return Object.values(value).map(flattenCopy).join("\n");
  }
  return "";
}

const allCopy = flattenCopy(landingCopy);

describe("landingCopy", () => {
  it("usa tuteo y no arrastra jerga interna", () => {
    expect(allCopy).not.toMatch(/Pagás|Wizard|paywall|cerrado por ahora/i);
    expect(allCopy).not.toMatch(/Hub de aprobaciones|7 roles/);
  });

  it("no fija precios de plan ni promete descuento anual", () => {
    const { pricing, faq, contact } = landingCopy;
    expect(flattenCopy([pricing, faq, contact])).not.toMatch(
      /\$\s?\d|[−-]\s?15%/,
    );
    expect(pricing.annualNote).toMatch(/consulta con ventas/);
  });

  it("anuncia los opcionales como en preparación, nunca como incluidos", () => {
    expect(landingCopy.pricing.optionalsNote).toMatch(/^En preparación/);
    expect(landingCopy.faq.items.at(-1)?.answer).toMatch(/aún no se contratan/);
  });

  it("conserva las versiones del SAT", () => {
    expect(landingCopy.trust.items.map((item) => item.label)).toEqual([
      "CFDI 4.0",
      "Carta Porte 3.1",
      "REP",
    ]);
  });

  it("el viaje de ejemplo usa el folio real", () => {
    expect(landingCopy.journey.trip.code).toMatch(/^TRP-\d{6}-\d{4}$/);
  });

  it("los importes de ejemplo cuadran", () => {
    const cents = (amount: string) => Number(amount.replace(/[$,.]/g, ""));
    const sum = (rows: readonly { amount: string }[]) =>
      rows.reduce((total, row) => total + cents(row.amount), 0);
    const { receivables, payouts } = landingCopy.weekly;
    expect(sum(receivables.aging)).toBe(cents(receivables.total));
    expect(sum(payouts.rows)).toBe(cents(payouts.total));
  });

  it("las preguntas de la prueba solo salen con el registro abierto", () => {
    const question = "¿Qué incluye la prueba?";
    const questions = (open: boolean) =>
      getLandingFaqItems(open).map((item) => item.question);
    expect(questions(false)).not.toContain(question);
    expect(questions(true)).toContain(question);
  });
});
