import { describe, expect, it } from "vitest";
import { shortAppliedRule, type ShortRuleCopy } from "./shortAppliedRule";

const copy: ShortRuleCopy = {
  kmTimesRate: (km, rate) => `${km} km × ${rate}`,
  fixedRoute: "Ruta con tarifa fija",
  fixedPerTrip: "Monto fijo por viaje",
  percentOfFreight: (p) => `${p}% del flete`,
  minimumGuaranteed: "Mínimo garantizado",
  noRule: "Sin regla para esta clase",
  noTripPay: "Sin pago por viaje",
  fallback: "Estándar",
};
const money = (n: number) => `$${n.toFixed(2)}`;

describe("shortAppliedRule (addendum A1-3)", () => {
  it("corredor: no repite la ruta ni el monto", () => {
    expect(
      shortAppliedRule(
        { appliedRule: "Corredor: Tecnológico de Monterrey Campus Santa Fe → Nissan Planta A1 — $800.00" },
        money,
        copy,
      ),
    ).toBe("Ruta con tarifa fija");
  });

  it("por km: km × tarifa", () => {
    expect(
      shortAppliedRule({ distanceKm: 920, ratePerKm: 3, appliedRule: "Tarifa por km ($3/km)" }, money, copy),
    ).toBe("920 km × $3.00");
  });

  it("mínimo garantizado gana sobre la regla", () => {
    expect(
      shortAppliedRule({ distanceKm: 100, ratePerKm: 3, minimumGuaranteedApplied: true }, money, copy),
    ).toBe("Mínimo garantizado");
  });

  it("fija, porcentaje, sin pago y ruta genérica sin código técnico", () => {
    expect(shortAppliedRule({ appliedRule: "Tarifa fija ($650)" }, money, copy)).toBe("Monto fijo por viaje");
    expect(shortAppliedRule({ appliedRule: "12% del flete" }, money, copy)).toBe("12% del flete");
    expect(shortAppliedRule({ appliedRule: "Sin pago por viaje" }, money, copy)).toBe("Sin pago por viaje");
    expect(shortAppliedRule({ appliedRule: "Ruta long_haul sin regla específica" }, money, copy)).toBe(
      "Sin regla para esta clase",
    );
  });

  it("sin datos → respaldo", () => {
    expect(shortAppliedRule(null, money, copy)).toBe("Estándar");
  });
});
