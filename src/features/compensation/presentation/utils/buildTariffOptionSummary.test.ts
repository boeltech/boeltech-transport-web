import { describe, expect, it } from "vitest";
import {
  buildTariffOptionSummary,
  templateIncludesSalary,
} from "./buildTariffOptionSummary";
import { tariffCopy } from "../copy/tariffCopy";

describe("buildTariffOptionSummary", () => {
  it("resume fixed_per_trip y marca sin sueldo", () => {
    expect(
      buildTariffOptionSummary({
        salaryOnly: false,
        rules: [
          {
            routeType: "local",
            commissionType: "fixed_per_trip",
            rateValue: 180,
            minimumGuaranteedAmount: 0,
          },
        ],
        fixedAllowances: [],
      }),
    ).toMatch(/\$180\.00 por viaje local · sin sueldo/);
  });

  it("solo sueldo", () => {
    expect(
      buildTariffOptionSummary({
        salaryOnly: true,
        rules: [],
        fixedAllowances: [],
      }),
    ).toBe("Solo sueldo");
  });
});

describe("templateIncludesSalary", () => {
  it("detecta salaryOnly y prestación etiquetada sueldo", () => {
    expect(templateIncludesSalary({ salaryOnly: true, fixedAllowances: [] })).toBe(true);
    expect(
      templateIncludesSalary({
        salaryOnly: false,
        fixedAllowances: [
          {
            allowanceType: "other",
            label: "Sueldo base",
            amount: 2500,
            period: "weekly",
            isMandatory: true,
          },
        ],
      }),
    ).toBe(true);
    expect(templateIncludesSalary({ salaryOnly: false, fixedAllowances: [] })).toBe(false);
  });
});

describe("tariffCopy.change impact (R2-2 / R2-3)", () => {
  const copy = tariffCopy.change;

  it("no afirma día de la semana ni fecha inventada de pago", () => {
    expect(copy.impactCloseThroughPay("Local", "7 dic")).toBe(
      "Local termina el 7 dic: el pago del periodo va completo con ella.",
    );
    expect(copy.impactStartFirstPay("Foránea", "14 dic")).toBe(
      "Foránea empieza el 14 dic; el primer pago del periodo se calcula con ella.",
    );
    expect(copy.impactNextPay("Foránea")).toBe(
      "El pago del periodo se calcula completo con Foránea.",
    );
    expect(copy.impactCloseThroughPay("Local", "7 dic")).not.toMatch(/lunes/i);
    expect(copy.impactNextPay("Foránea")).not.toMatch(/lunes/i);
  });

  it("condiciona sueldo completo y periodo cerrado", () => {
    expect(copy.impactPendingPeriod("del 1 al 7 dic")).toBe(
      "El periodo del 1 al 7 dic aparece en Pagos como pendiente.",
    );
    expect(
      copy.impactPendingPeriod("del 1 al 7 dic", { hasSalary: true, periodClosed: true }),
    ).toBe(
      "El periodo del 1 al 7 dic que ya cerró aparece en Pagos como pendiente, con su sueldo completo.",
    );
    expect(copy.impactPendingPeriod("del 1 al 7 dic", { hasSalary: true })).toBe(
      "El periodo del 1 al 7 dic aparece en Pagos como pendiente, con su sueldo completo.",
    );
    expect(copy.impactPendingPeriod("del 1 al 7 dic", { periodClosed: true })).toBe(
      "El periodo del 1 al 7 dic que ya cerró aparece en Pagos como pendiente.",
    );
  });
});
