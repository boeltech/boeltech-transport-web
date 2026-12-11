import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { TripRouteType } from "@features/settlements";
import type { CompensationTemplate } from "../../domain/entities";

const ROUTE_SHORT: Partial<Record<TripRouteType, string>> = {
  local: "local",
  long_haul: "foráneo",
  transfer: "patio",
};

/**
 * R3-1: la tarifa solo declara sueldo con el flag `salaryOnly`.
 * El sueldo operativo vive en el empleado (`base_salary` → `hasSalary` en el Sheet);
 * no se infiere por el texto «sueldo» en prestaciones.
 */
export function templateIncludesSalary(
  template: Pick<CompensationTemplate, "salaryOnly"> | null | undefined,
): boolean {
  return Boolean(template?.salaryOnly);
}

/**
 * Resumen corto para la tarjeta del Sheet «Cambiar tarifa»
 * (p. ej. «$180 por viaje local · sin sueldo»).
 * El sueldo base vive en Empleados; aquí no se inventa por etiqueta.
 */
export function buildTariffOptionSummary(
  template: Pick<CompensationTemplate, "rules" | "fixedAllowances" | "salaryOnly">,
): string {
  if (template.salaryOnly) return "Solo sueldo";

  const parts: string[] = [];
  for (const rule of template.rules ?? []) {
    if (!rule?.routeType) continue;
    const route = ROUTE_SHORT[rule.routeType as TripRouteType] ?? String(rule.routeType);
    const rate =
      typeof rule.rateValue === "number" && Number.isFinite(rule.rateValue) ? rule.rateValue : 0;
    if (rule.commissionType === "fixed_per_trip") {
      parts.push(`${formatMxCurrency(rate)} por viaje ${route}`);
    } else if (rule.commissionType === "rate_per_km") {
      parts.push(`${formatMxCurrency(rate)}/km ${route}`);
    } else if (rule.commissionType === "percentage_of_freight") {
      parts.push(`${rate}% del flete ${route}`);
    } else if (rule.commissionType === "none") {
      parts.push(`sin pago por viaje ${route}`);
    }
  }

  if (parts.length > 0) {
    parts.push("sin sueldo");
  }

  return parts.slice(0, 2).join(" · ");
}
