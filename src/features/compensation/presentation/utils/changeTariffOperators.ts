import type { CompensationTemplate, TemplateAssignment } from "../../domain/entities";
import { getAssignmentDisplayStatus } from "./getAssignmentDisplayStatus";
import { getTemplateDisplayStatus } from "./getTemplateDisplayStatus";

export interface ChangeTariffCurrentTemplate {
  readonly id: string;
  readonly name: string;
  readonly version: number;
  /** Omitido = no se sabe; la fila no afirma nada sobre su estado. */
  readonly payability?: "active" | "superseded" | "draft" | "deactivated";
}

export interface ChangeTariffOperator {
  readonly employeeId: string;
  readonly fullName: string | null;
  /** R3-1: sueldo del empleado (`base_salary`), no heurística de texto en la tarifa. */
  readonly hasSalary?: boolean;
  /**
   * Tarifa que usa hoy, si quien abre el Sheet la conoce (evita ofrecerla como nueva).
   * Una programada no cuenta: todavía no la tiene.
   */
  readonly currentTemplate?: ChangeTariffCurrentTemplate | null;
}

export function toChangeTariffCurrentTemplate(
  template: Pick<CompensationTemplate, "id" | "name" | "version" | "status" | "inactiveReason">,
): ChangeTariffCurrentTemplate {
  const status = getTemplateDisplayStatus(template);
  return {
    id: template.id,
    name: template.name,
    version: template.version,
    payability: status === "inactive_unknown" ? undefined : status,
  };
}

/**
 * Operadores con esta tarifa vigente o programada, una vez cada uno. Solo a quien ya la usa
 * hoy se le pone como `currentTemplate`.
 */
export function changeTariffOperatorsFromAssignments(
  assignments: readonly TemplateAssignment[],
  template: ChangeTariffCurrentTemplate | null,
  today: string,
): ChangeTariffOperator[] {
  const byEmployee = new Map<string, ChangeTariffOperator>();
  for (const row of assignments) {
    const status = getAssignmentDisplayStatus(row, today);
    if (status !== "current" && status !== "scheduled") continue;
    const seen = byEmployee.get(row.employeeId);
    if (seen?.currentTemplate) continue;
    byEmployee.set(row.employeeId, {
      employeeId: row.employeeId,
      fullName: row.employeeFullName ?? null,
      currentTemplate: status === "current" ? template : null,
    });
  }
  return [...byEmployee.values()];
}
