import type { CompensationTemplate } from "../../domain/entities";
import { tariffCopy } from "../copy/tariffCopy";

/**
 * Por qué no se puede eliminar una tarifa (addendum ADR-0085 F8, PRD D13), dicho antes
 * del clic. `null` si se puede o si la API aún no manda el dato (F5).
 */
export function templateDeleteBlockedText(template: CompensationTemplate): string | null {
  if (template.deletable !== false) return null;
  if (template.deleteBlockedReason === "used_in_settlements") {
    return tariffCopy.usage.usedInPayments(template.settlementsCount ?? 0);
  }
  if (template.deleteBlockedReason === "has_assignments") {
    return tariffCopy.usage.hasAssignments(template.assignmentsCount ?? 0);
  }
  return tariffCopy.usage.cannotDelete;
}
