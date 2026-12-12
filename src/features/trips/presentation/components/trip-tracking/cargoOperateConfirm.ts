import { tripDetailCopy } from "../../copy";
import type { CargoManualAction } from "../../utils/cargoStatusActions";

/** Opción B (Daniel): Entregar + Devolver + Cancelar. Recoger no confirma. */
export type CargoOperateConfirmAction = Extract<
  CargoManualAction,
  "deliver" | "return" | "cancel"
>;

export type PendingConfirmCargoAction = {
  cargoId: string;
  action: CargoOperateConfirmAction;
  movementId?: string;
};

const CONFIRM_ACTIONS = new Set<CargoManualAction>([
  "deliver",
  "return",
  "cancel",
]);

export function requiresCargoOperateConfirm(
  action: CargoManualAction,
): action is CargoOperateConfirmAction {
  return CONFIRM_ACTIONS.has(action);
}

export type CargoOperateConfirmCopy = {
  title: string;
  description: string;
  confirmLabel: string;
  discardLabel: string;
  destructive: boolean;
};

/**
 * Copy ES de confirmación Operate (PRD confirmaciones cargas · opción B).
 * Cita descripción cuando existe (P2); cuerpo genérico sin variante origen/descarga (P3).
 */
export function resolveCargoOperateConfirmCopy(
  action: CargoOperateConfirmAction,
  cargoDescription?: string | null,
): CargoOperateConfirmCopy {
  const copy = tripDetailCopy.cargo.action;
  const description = cargoDescription?.trim() || null;

  switch (action) {
    case "deliver":
      return {
        title: copy.confirmDeliverTitle,
        description: copy.confirmDeliverBody(description),
        confirmLabel: copy.confirmDeliver,
        discardLabel: copy.keepOperateState,
        destructive: false,
      };
    case "return":
      return {
        title: copy.confirmReturnTitle,
        description: copy.confirmReturnBody(description),
        confirmLabel: copy.confirmReturn,
        discardLabel: copy.keepOperateState,
        destructive: false,
      };
    case "cancel":
      return {
        title: copy.confirmCancelTitle,
        description: copy.confirmCancelBody(description),
        confirmLabel: copy.confirmCancel,
        discardLabel: copy.keepOperateState,
        destructive: true,
      };
  }
}
