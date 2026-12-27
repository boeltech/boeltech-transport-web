import { ROLES } from "@shared/constants/roles";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList;

export type OperatorRowActionKind =
  | "assign"
  | "reassign"
  | "view_scheduled"
  | "upgrade"
  | "change"
  | "complete_clabe"
  | "view_ficha";

export interface OperatorRowAction {
  readonly kind: OperatorRowActionKind;
  readonly label: string;
  /** Variante del botón en la fila (artboard: outline vs ghost). */
  readonly variant: "outline" | "ghost";
}

/**
 * Quién captura la CLABE: misma regla que `canEditBankFields` de `EmployeeFormInner`
 * (`@features/employees`). Si cambia allá, cambia aquí. El API es quien autoriza.
 */
export function canEditOperatorBankData(role: string | null | undefined): boolean {
  return role === ROLES.ADMIN || role === ROLES.ACCOUNTANT;
}

/**
 * Una acción por fila (Asig-Estados).
 * `no_clabe` va antes que el cambio programado: ningún cambio de tarifa la completa.
 * `canEditBankData`: sin él se ofrece la ficha, no un formulario bloqueado.
 * `hadPriorAssignment`: sin tarifa pero con historial → Reasignar.
 * `successorVersion`: versión real de la sucesora (F3-P2-1); si falta, `version + 1`.
 */
export function resolveOperatorRowAction(
  row: OperatorPaymentReadiness,
  opts: {
    hadPriorAssignment?: boolean;
    successorVersion?: number | null;
    canEditBankData?: boolean;
  } = {},
): OperatorRowAction {
  if (row.status === "no_clabe") {
    return opts.canEditBankData
      ? { kind: "complete_clabe", label: copy.completeClabe, variant: "outline" }
      : { kind: "view_ficha", label: copy.viewFicha, variant: "ghost" };
  }
  if (row.nextChange != null || row.status === "template_scheduled") {
    return { kind: "view_scheduled", label: copy.viewScheduled, variant: "outline" };
  }
  const hadPrior =
    opts.hadPriorAssignment === true ||
    Boolean(row.lastAssignment?.templateName);
  if (row.status === "no_template" || !row.template) {
    if (hadPrior) {
      return { kind: "reassign", label: copy.reassign, variant: "outline" };
    }
    return { kind: "assign", label: copy.assignSingle, variant: "outline" };
  }
  if (row.status === "version_superseded") {
    const fromApi = row.successorTemplateVersion;
    const fromOpts = opts.successorVersion;
    const nextVersion =
      (typeof fromApi === "number" && fromApi > 0 ? fromApi : null) ??
      (typeof fromOpts === "number" && fromOpts > 0 ? fromOpts : null) ??
      (row.template.version || 0) + 1;
    return {
      kind: "upgrade",
      label: copy.upgradeVersion(nextVersion),
      variant: "outline",
    };
  }
  if (row.status === "ready") {
    return { kind: "change", label: copy.changeTariff, variant: "ghost" };
  }
  return { kind: "change", label: copy.changeTariff, variant: "outline" };
}
