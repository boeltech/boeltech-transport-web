import { describe, expect, it } from "vitest";
import { getLandingFaqItems, landingCopy } from "./landingCopy";
import {
  BALANCES,
  EXPENSES,
  FREIGHT,
  LEFTOVER,
  landingExample,
  minus,
  pesos,
  plus,
} from "./landingExample";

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

  it("no fija precios de plan ni promete descuentos", () => {
    const { pricing, faq, contact } = landingCopy;
    expect(flattenCopy([pricing, faq, contact])).not.toMatch(
      /\$\s?\d|[−-]\s?\d+\s?%/,
    );
  });

  it("no usa los textos retirados", () => {
    expect(allCopy).not.toMatch(
      /Utilidad estimada|Por aprobar|REP del 14 dic|Probar gratis/,
    );
  });

  it("anuncia los módulos como en preparación, nunca como incluidos", () => {
    expect(landingCopy.pricing.optionalsNote).toMatch(
      /^No incluye .*Están en preparación/,
    );
    const answers = landingCopy.faq.items.map((item) => item.answer).join("\n");
    expect(answers).toMatch(/combustible está en preparación/);
  });

  it("la cuenta dice qué falta restar", () => {
    const { note } = landingCopy.account.closing;
    expect(note).toMatch(/antes de impuestos, sueldos fijos y otros gastos/);
    expect(note).toContain(
      `${((100 * LEFTOVER) / FREIGHT).toFixed(1)}\u00a0% del flete`,
    );
    expect(landingCopy.debts.driver.body).toMatch(
      /no sustituye el recibo de nómina\.$/,
    );
  });

  it("la última pregunta solo ofrece crear la cuenta con el registro abierto", () => {
    expect(getLandingFaqItems(false).at(-1)?.link).toBeUndefined();
    expect(getLandingFaqItems(true).at(-1)?.link?.to).toBe("/register");
  });
});

describe("landingExample", () => {
  const { trip, invoice, settlement, receivables } = landingExample;

  it("usa el formato real de folio", () => {
    expect(trip.code).toMatch(/^TRP-\d{6}-\d{4}$/);
  });

  it("cada saldo es el anterior menos su gasto", () => {
    expect(BALANCES.map(pesos)).toEqual([
      "$29,500.00",
      "$20,920.00",
      "$16,740.00",
      "$16,360.00",
      "$13,120.00",
    ]);
    EXPENSES.forEach((expense, i) => {
      expect(BALANCES[i] - BALANCES[i + 1]).toBe(expense.amount);
    });
  });

  it("el pago parcial deja el saldo de la factura", () => {
    expect(invoice.payment).toBe(15_000);
    expect(invoice.balance).toBe(18_040);
  });

  it("el corte suma el reembolso y descuenta el anticipo", () => {
    expect([
      pesos(settlement.perKm),
      plus(settlement.refund),
      minus(settlement.advance),
      pesos(settlement.total),
    ]).toEqual(["$3,240.00", "+$380.00", "−$1,500.00", "$2,120.00"]);
  });

  it("factura, corte y cartera cuadran", () => {
    expect(invoice.total).toBe(FREIGHT + invoice.tax - invoice.withheld);
    expect(invoice.balance).toBe(invoice.total - invoice.payment);
    expect(settlement.total).toBe(
      settlement.perKm + settlement.refund - settlement.advance,
    );
    expect(receivables.aging.reduce((sum, row) => sum + row.amount, 0)).toBe(
      receivables.total,
    );
  });
});
