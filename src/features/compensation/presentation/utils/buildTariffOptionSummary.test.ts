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

  it("R3-1: prestación etiquetada «sueldo» no añade sueldo al resumen", () => {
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
    ).toBe("$180.00 por viaje local · sin sueldo");
  });
});

describe("templateIncludesSalary (R3-1)", () => {
  it("solo el flag salaryOnly; no infiere por texto «sueldo» en prestaciones", () => {
    expect(templateIncludesSalary({ salaryOnly: true })).toBe(true);
    expect(templateIncludesSalary({ salaryOnly: false })).toBe(false);
    expect(templateIncludesSalary(null)).toBe(false);
    expect(
      templateIncludesSalary({
        salaryOnly: false,
      }),
    ).toBe(false);
  });
});

describe("tariffCopy.change impactBackwardDays (R2-6)", () => {
  it("no afirma conteo de viajes; usa «lo que haya trabajado»", () => {
    const text = tariffCopy.change.impactBackwardDays(7, "7 dic", "13 dic", "Local v3");
    expect(text).toBe(
      "Aplica hacia atrás 7 días: lo que haya trabajado del 7 dic al 13 dic, aún sin pagar, se paga con Local v3.",
    );
    expect(text).not.toMatch(/sus viajes/i);
    expect(text).not.toMatch(/\d+\s+viaje/i);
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
      "Todo el periodo se calcula con Foránea.",
    );
    expect(copy.impactCloseThroughPay("Local", "7 dic")).not.toMatch(/lunes/i);
    expect(copy.impactNextPay("Foránea")).not.toMatch(/lunes/i);
  });

  it("condiciona el sueldo y el periodo cerrado", () => {
    expect(copy.impactPendingPeriod("del 1 al 7 dic")).toBe(
      "El periodo del 1 al 7 dic aparece en Pagos como pendiente.",
    );
    expect(
      copy.impactPendingPeriod("del 1 al 7 dic", { hasSalary: true, periodClosed: true }),
    ).toBe(
      "El periodo del 1 al 7 dic que ya cerró aparece en Pagos como pendiente, con el sueldo que le corresponda.",
    );
    expect(copy.impactPendingPeriod("del 1 al 7 dic", { hasSalary: true })).toBe(
      "El periodo del 1 al 7 dic aparece en Pagos como pendiente, con el sueldo que le corresponda.",
    );
    expect(copy.impactPendingPeriod("del 1 al 7 dic", { periodClosed: true })).toBe(
      "El periodo del 1 al 7 dic que ya cerró aparece en Pagos como pendiente.",
    );
  });
});
