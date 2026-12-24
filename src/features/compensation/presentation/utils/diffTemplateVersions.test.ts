import { describe, expect, it } from "vitest";
import type { CompensationTemplate, RouteCorridorTariff } from "../../domain/entities";
import { diffTemplateVersions, type TemplateDiffSide } from "./diffTemplateVersions";
import {
  allowance,
  corridor,
  deduction,
  LODGING,
  MERIDA_CANCUN,
  rule,
  VERSION_2,
  VERSION_3,
} from "./tariffVersionFixtures";

type Overrides = Partial<CompensationTemplate>;

const BASE: CompensationTemplate = {
  ...VERSION_2,
  rules: [],
  fixedAllowances: [],
  deductions: [],
};

function side(
  overrides: Overrides,
  corridors: RouteCorridorTariff[] = [],
  missing: string[] = [],
): TemplateDiffSide {
  return { template: { ...BASE, ...overrides }, corridors: { corridors, missing } };
}

const diff = (active: TemplateDiffSide, draft: TemplateDiffSide) =>
  diffTemplateVersions(draft, active, { activeVersion: 2 });
const texts = (active: TemplateDiffSide, draft: TemplateDiffSide) =>
  diff(active, draft).changes.map((change) => change.text);

const foraneo = (...args: [Parameters<typeof rule>[1], number, number?]) => ({
  rules: [rule("long_haul", ...args)],
});
const fijo = (...args: Parameters<typeof allowance>) => ({ fixedAllowances: [allowance(...args)] });
const descuento = (...args: Parameters<typeof deduction>) => ({ deductions: [deduction(...args)] });

describe("diffTemplateVersions", () => {
  it("sin versión activa no marca cambios", () => {
    const result = diffTemplateVersions(side(VERSION_3), side(VERSION_2), { activeVersion: null });
    expect(result).toMatchObject({ hasAnyChange: false, changes: [], rules: [] });
  });

  it("conserva la regla anterior y la actual para la escalera", () => {
    const result = diff(side(VERSION_2), side(VERSION_3));
    expect(result.rules.find((row) => row.routeType === "long_haul")).toMatchObject({
      changed: true,
      previous: { rateValue: 3 },
      current: { rateValue: 3.2 },
    });
  });

  it("Ejemplo 1: renglones en orden y marcas 2, 1 y 1", () => {
    const result = diff(side(VERSION_2), side(VERSION_3, [MERIDA_CANCUN]));
    expect(result.changes.map((change) => change.text)).toEqual([
      "Foráneo: $3.00 → $3.20 por km.",
      "Ruta agregada: Mérida → Cancún, $1,800.00.",
      "Alimentos: ya no se paga (era $500.00).",
      "INFONAVIT: ya no se descuenta (era $250.00).",
    ]);
    expect(result.sectionChangeCount).toEqual({ trips: 2, allowances: 1, deductions: 1 });
  });

  it.each<[string, Overrides, Overrides]>([
    ["Foráneo: $3.00 → $3.20 por km.", foraneo("rate_per_km", 3), foraneo("rate_per_km", 3.2)],
    [
      "Foráneo: 10% → 12% del flete.",
      foraneo("percentage_of_freight", 10),
      foraneo("percentage_of_freight", 12),
    ],
    [
      "Local: $300.00 → $350.00 por viaje.",
      { rules: [rule("local", "fixed_per_trip", 300)] },
      { rules: [rule("local", "fixed_per_trip", 350)] },
    ],
    [
      "Foráneo: $3.00 por km → 12% del flete.",
      foraneo("rate_per_km", 3),
      foraneo("percentage_of_freight", 12),
    ],
    [
      "Foráneo: $3.00 → $3.20 por km. El mínimo de $1,500 no cambia.",
      foraneo("rate_per_km", 3, 1_500),
      foraneo("rate_per_km", 3.2, 1_500),
    ],
    [
      "Foráneo: $3.00 → $3.20 por km. Mínimo de $1,500 → $1,800.50 por viaje.",
      foraneo("rate_per_km", 3, 1_500),
      foraneo("rate_per_km", 3.2, 1_800.5),
    ],
    [
      "Foráneo: $3.00 → $3.20 por km. Mínimo nuevo de $1,500 por viaje.",
      foraneo("rate_per_km", 3),
      foraneo("rate_per_km", 3.2, 1_500),
    ],
    [
      "Foráneo: $3.00 → $3.20 por km. Se quita el mínimo de $1,500.",
      foraneo("rate_per_km", 3, 1_500),
      foraneo("rate_per_km", 3.2),
    ],
    [
      "Foráneo: mínimo de $1,500 → $1,800 por viaje.",
      foraneo("rate_per_km", 3, 1_500),
      foraneo("rate_per_km", 3, 1_800),
    ],
    [
      "Foráneo: mínimo nuevo de $1,500 por viaje.",
      foraneo("rate_per_km", 3),
      foraneo("rate_per_km", 3, 1_500),
    ],
    [
      "Foráneo: se quita el mínimo de $1,500.",
      foraneo("rate_per_km", 3, 1_500),
      foraneo("rate_per_km", 3),
    ],
    ["Foráneo: regla nueva, $3.20 por km.", {}, foraneo("rate_per_km", 3.2)],
    [
      "Foráneo: regla nueva, $3.20 por km. Mínimo nuevo de $1,500 por viaje.",
      {},
      foraneo("rate_per_km", 3.2, 1_500),
    ],
    ["Foráneo: ya no paga por viaje (pagaba $3.00 por km).", foraneo("rate_per_km", 3), {}],
    [
      "Transfer / Patio: ya no paga por viaje (pagaba $200.00 por viaje).",
      { rules: [rule("transfer", "fixed_per_trip", 200)] },
      { rules: [rule("transfer", "none", 0)] },
    ],
    [
      "Si cambia de operador a medio viaje: Pago completo a cada uno → Partes iguales.",
      {},
      { midTripPayoutPolicy: "equal_parts" },
    ],
    ["Solo sueldo: ya no paga por viaje.", {}, { salaryOnly: true }],
    ["Ya no es solo sueldo.", { salaryOnly: true }, {}],
    [
      "Alimentos: $500.00 → $600.00.",
      fijo("meals", "Alimentos", 500),
      fijo("meals", "Alimentos", 600),
    ],
    [
      "Alimentos: $500.00 → sin monto.",
      fijo("meals", "Alimentos", 500),
      fijo("meals", "Alimentos", 0),
    ],
    ["Alimentos: pago fijo nuevo de $500.00.", {}, fijo("meals", "Alimentos", 500)],
    ["Comidas: pago fijo nuevo, sin monto.", {}, fijo("meals", " ", 0)],
    ["Alimentos: ya no se paga (era $500.00).", fijo("meals", "Alimentos", 500), {}],
    [
      "INFONAVIT: descuento de $250.00 → $300.00.",
      descuento("other_deduction", "INFONAVIT", 250),
      descuento("other_deduction", "INFONAVIT", 300),
    ],
    [
      "INFONAVIT: descuento nuevo de $250.00.",
      {},
      descuento("other_deduction", "INFONAVIT", 250),
    ],
    [
      "INFONAVIT: ya no se descuenta (era $250.00).",
      descuento("other_deduction", "INFONAVIT", 250),
      {},
    ],
    [
      "«Viáticos» ahora se llama «Comidas».",
      fijo("per_diem", "Viáticos", 500),
      fijo("per_diem", "Comidas", 500),
    ],
    [
      "«Viáticos» ahora se llama «Comidas»: $500.00 → $600.00.",
      fijo("per_diem", "Viáticos", 500),
      fijo("per_diem", "Comidas", 600),
    ],
    [
      "Alimentos: periodo semanal → mensual.",
      fijo("meals", "Alimentos", 500),
      fijo("meals", "Alimentos", 500, "monthly"),
    ],
    [
      "Alimentos: $500.00 → $600.00. Periodo semanal → mensual.",
      fijo("meals", "Alimentos", 500),
      fijo("meals", "Alimentos", 600, "monthly"),
    ],
    [
      "Ritmo de pago: semanal → quincenal.",
      { paymentPeriod: "weekly" },
      { paymentPeriod: "biweekly" },
    ],
    [
      "Nombre: «Foráneos» → «Foráneos norte».",
      { name: "Foráneos" },
      { name: "Foráneos norte " },
    ],
  ])("texto: %s", (expected, active, draft) => {
    const result = texts(side(active), side(draft));
    expect(result).toEqual([expected]);
    expect(result[0]).not.toMatch(/long_haul|local\b|transfer\b/);
  });

  it("rutas: agregada, quitada, con otro importe y sin datos", () => {
    const other = corridor("cor-x", "Mérida", "Campeche", 900);
    const pricier = { ...MERIDA_CANCUN, id: "cor-mc-2", fixedAmount: 2_000 };
    expect(texts(side({}), side({}, [MERIDA_CANCUN]))).toEqual([
      "Ruta agregada: Mérida → Cancún, $1,800.00.",
    ]);
    expect(texts(side({}, [MERIDA_CANCUN, other]), side({}, [pricier]))).toEqual([
      "Ruta quitada: Mérida → Campeche, $900.00.",
      "Ruta Mérida → Cancún: $1,800.00 → $2,000.00.",
    ]);
    expect(texts(side({}, [], ["x", "z"]), side({}, [], ["y", "z"]))).toEqual([
      "Una ruta con tarifa fija agregada.",
      "Una ruta con tarifa fija quitada.",
    ]);
  });

  it("una ruta que el API no aplica sí se lista", () => {
    const branch = corridor("br", "Mérida", "Centro", 700, { destinationRefType: "branch" });
    expect(texts(side({}), side({}, [branch]))).toEqual([
      "Ruta agregada: Mérida → Centro, $700.00.",
    ]);
  });

  it.each<[string, TemplateDiffSide, TemplateDiffSide]>([
    [
      "política vacía contra el valor por defecto",
      side({ midTripPayoutPolicy: undefined }),
      side({ midTripPayoutPolicy: "pay_full_to_each" }),
    ],
    [
      "«Sin pago» contra clase ausente",
      side({}),
      side({ rules: [rule("local", "none", 0), rule("transfer", "none", 0)] }),
    ],
    [
      "espacios en la etiqueta",
      side(fijo("meals", "Alimentos ", 500)),
      side(fijo("meals", "Alimentos", 500)),
    ],
    [
      "otro orden, con repetidos",
      side({
        fixedAllowances: [
          LODGING,
          allowance("other", "Bono", 150),
          allowance("other", "Bono", 250),
        ],
      }),
      side({
        fixedAllowances: [
          allowance("other", "Bono", 250),
          allowance("other", "Bono", 150),
          LODGING,
        ],
      }),
    ],
    ["solo la descripción", side({ description: "a" }), side({ description: "b" })],
    ["nombre vacío mientras se escribe", side({ name: "Foráneo" }), side({ name: " " })],
    ["ritmo ausente contra semanal", side({}), side({ paymentPeriod: "weekly" })],
    [
      "ruta cambiada por otra igual",
      side({}, [MERIDA_CANCUN]),
      side({}, [{ ...MERIDA_CANCUN, id: "otra" }]),
    ],
  ])("no es un cambio: %s", (_label, active, draft) => {
    expect(diff(active, draft)).toMatchObject({
      hasAnyChange: false,
      changes: [],
      sectionChangeCount: {},
    });
  });

  it("dos «Bono»: el que cambia es un solo renglón", () => {
    const active = side({
      fixedAllowances: [allowance("other", "Bono", 150), allowance("other", "Bono", 250)],
    });
    const draft = side({
      fixedAllowances: [allowance("other", "Bono", 100), allowance("other", "Bono", 250)],
    });
    expect(texts(active, draft)).toEqual(["Bono: $150.00 → $100.00."]);
  });

  it("medio viaje y solo sueldo suman en el término 1; ritmo y nombre no llevan marca", () => {
    const result = diff(
      side({}),
      side({
        midTripPayoutPolicy: "equal_parts",
        salaryOnly: true,
        paymentPeriod: "monthly",
        name: "Otra",
      }),
    );
    expect(result.sectionChangeCount).toEqual({ trips: 2, identity: 2 });
  });
});
