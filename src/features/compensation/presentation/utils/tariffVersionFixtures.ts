import type {
  CompensationTemplateRule,
  RouteCorridorTariff,
  TemplateDeduction,
  TemplateFixedAllowance,
} from "../../domain/entities";
import { makeCompensationTemplate } from "./makeCompensationTemplate";

/** Fixtures de prueba de la tarifa «Foráneo estándar»: v2 en uso y v3 en borrador. */

export function rule(
  routeType: CompensationTemplateRule["routeType"],
  commissionType: CompensationTemplateRule["commissionType"],
  rateValue: number,
  minimumGuaranteedAmount = 0,
): CompensationTemplateRule {
  return { routeType, commissionType, rateValue, minimumGuaranteedAmount };
}

export function allowance(
  allowanceType: TemplateFixedAllowance["allowanceType"],
  label: string,
  amount: number,
  period: TemplateFixedAllowance["period"] = "weekly",
): TemplateFixedAllowance {
  return { allowanceType, label, amount, period, isMandatory: true };
}

export function deduction(
  deductionType: TemplateDeduction["deductionType"],
  label: string,
  amount: number,
  period: TemplateDeduction["period"] = "weekly",
): TemplateDeduction {
  return { deductionType, label, amount, period, isMandatory: true };
}

export function corridor(
  id: string,
  origin: string,
  destination: string,
  fixedAmount: number,
  overrides: Partial<RouteCorridorTariff> = {},
): RouteCorridorTariff {
  return {
    id,
    name: `${origin} → ${destination}`,
    originRefType: "city_label",
    originRefValue: origin.toLowerCase(),
    destinationRefType: "city_label",
    destinationRefValue: destination.toLowerCase(),
    fixedAmount,
    isActive: true,
    ...overrides,
  };
}

export const MERIDA_CANCUN = corridor(
  "7d3f1c52-0b8e-4c1a-9a55-3f6e2b1d9c01",
  "Mérida",
  "Cancún",
  1_800,
);

export const LODGING = allowance("lodging", "Hospedaje", 400);

export const VERSION_2 = makeCompensationTemplate({
  id: "tpl-v2",
  familyId: "fam-1",
  name: "Foráneo estándar",
  version: 2,
  rules: [rule("long_haul", "rate_per_km", 3), rule("local", "fixed_per_trip", 300)],
  fixedAllowances: [allowance("meals", "Alimentos", 500), LODGING],
  deductions: [deduction("other_deduction", "INFONAVIT", 250)],
});

export const VERSION_3 = makeCompensationTemplate({
  id: "tpl-v3",
  familyId: "fam-1",
  name: "Foráneo estándar",
  version: 3,
  status: "draft",
  rules: [rule("long_haul", "rate_per_km", 3.2), rule("local", "fixed_per_trip", 300)],
  fixedAllowances: [LODGING],
  corridorIds: [MERIDA_CANCUN.id],
  corridors: [MERIDA_CANCUN],
});
