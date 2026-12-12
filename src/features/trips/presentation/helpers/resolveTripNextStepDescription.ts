/**
 * Description del bloque next-step (F8 / D15 · F9 / D16–D20 · F11c / D28 · RP-3).
 * Enriquecer con blocker duro (Flota), variantes create/borrador o progreso split.
 */

import { tripDetailCopy } from "../copy";
import type { TripNextStepPhase } from "./resolveTripNextStepActions";

const copy = tripDetailCopy.shell.nextStep;

export type ResolveTripNextStepDescriptionInput = {
  readonly phase: TripNextStepPhase;
  /**
   * @deprecated NS7 — `assign_fleet` + `descriptionAssignFleet` cubren flota;
   * `draft_ready` solo ocurre con flota lista. Conservado por callers.
   */
  readonly fleetReady?: boolean;
  /**
   * Elevate Facturar create (D10) — variante A Programado / En ruta.
   * Caller: mismo booleano que alimenta `canInvoice` en el plan sin ATF.
   */
  readonly elevateInvoice?: boolean;
  /** Conteo de borradores ligados (F9). */
  readonly linkedDraftCount?: number;
  /** Porciones facturadas del prorrateo (F11c / D28) — solo Completado (RP-3). */
  readonly splitLegsInvoiced?: number;
  /** Total de porciones del prorrateo (F11c / D28) — solo Completado (RP-3). */
  readonly splitLegsTotal?: number;
  /** F3b — patio vacío: description de desenlace (no genérico de parada). */
  readonly originNoCargoPendingOutcome?: boolean;
  /** Con factura: primaria declarar falso. */
  readonly canDeclareFalseTrip?: boolean;
  /** Sin factura: copy (a) vs pérdida-única según elegibilidad. */
  readonly canRegularizeSinCfdiTrip?: boolean;
};

function isSplitPartial(
  invoiced: number | undefined,
  total: number | undefined,
): boolean {
  return (
    typeof invoiced === "number" &&
    typeof total === "number" &&
    invoiced > 0 &&
    invoiced < total
  );
}

export function resolveTripNextStepDescription(
  input: ResolveTripNextStepDescriptionInput,
): string {
  const {
    phase,
    elevateInvoice = false,
    linkedDraftCount = 0,
    splitLegsInvoiced,
    splitLegsTotal,
    originNoCargoPendingOutcome = false,
    canDeclareFalseTrip = false,
    canRegularizeSinCfdiTrip = false,
  } = input;

  const splitPartial = isSplitPartial(splitLegsInvoiced, splitLegsTotal);

  switch (phase) {
    case "draft_incomplete":
      // NS7: assign_fleet usa descriptionAssignFleet en el bloque; aquí incompleto genérico.
      return copy.descriptionDraftIncomplete;
    case "draft_ready":
      return copy.descriptionDraftReady;
    case "scheduled":
      // RP-3: Programado = operación; sin porciones en el cuerpo.
      if (elevateInvoice) return copy.descriptionScheduledCreate;
      if (linkedDraftCount > 1) return copy.descriptionScheduledWithDrafts;
      if (linkedDraftCount === 1) return copy.descriptionScheduledWithDraft;
      return copy.descriptionScheduledOperate;
    case "in_progress":
      // F3b: patio vacío — description de desenlace (no genérico de parada).
      if (originNoCargoPendingOutcome) {
        if (canDeclareFalseTrip) return copy.descriptionOriginOutcome;
        return canRegularizeSinCfdiTrip
          ? copy.descriptionOriginOutcomeSinCfdi
          : copy.descriptionOriginOutcomeSinCfdiNoRegularize;
      }
      // RP-3: En ruta = operación de parada; sin N de M porciones.
      if (elevateInvoice) return copy.descriptionInProgressCreate;
      if (linkedDraftCount >= 1) return copy.descriptionInProgressWithDraft;
      return copy.descriptionInProgressOperate;
    case "completed":
      if (splitPartial) {
        return copy.descriptionCompletedSplitPartial(
          splitLegsInvoiced as number,
          splitLegsTotal as number,
        );
      }
      return copy.descriptionCompleted;
  }
}
