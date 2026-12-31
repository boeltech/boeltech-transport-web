/**
 * M2 C.6 — política del motor de edición (`change_policy` en GET /trips/:id).
 * Su presencia indica a la web que el motor está encendido.
 */

export type TripChangeStampingState = "in_progress" | "unresponsive";

export type TripChangeOutcome = "allowed" | "defer" | "blocked";

/** Tipos operativos que la UI de M2-3 consulta en la política. */
export type TripChangePolicyTypeKey =
  | "route_replace"
  | "route_replan"
  | "schedule"
  | "fleet"
  | "rate"
  | "cargo"
  | "route_type";

export type TripChangePolicyTypeView = {
  mode: string;
  outcome: TripChangeOutcome;
  requiresReason: boolean;
  reasonCode: string | null;
  action: string | null;
  stampingState?: TripChangeStampingState | null;
};

export type TripChangePolicyInvoice = {
  id: string | null;
  folio: string | null;
  state: string;
  stampingState: TripChangeStampingState | null;
};

export type TripChangePolicy = {
  invoice: TripChangePolicyInvoice;
  types: Partial<Record<TripChangePolicyTypeKey, TripChangePolicyTypeView>> &
    Record<string, TripChangePolicyTypeView | undefined>;
};

export type TripChangeEffectKind =
  | "none"
  | "fiscal_attention"
  | "resync_draft"
  | "mark_draft_stale"
  | "refresh_fleet_snapshot"
  | "sin_cfdi_reconcile"
  | string;

export type TripChangeEffect = {
  kind: TripChangeEffectKind;
  target?: string;
  guidance?: string;
};

/** Vista previa de un cambio (`POST …/changes:preview` con `change`). */
export type TripChangePreview = {
  outcome: TripChangeOutcome;
  requiresReason: boolean;
  reasonCode?: string;
  action?: string;
  effects: TripChangeEffect[];
  stampingState?: TripChangeStampingState | null;
};

/** Meta opcional que viaja en mutaciones con el motor encendido. */
export type TripChangeMutationMeta = {
  reason?: string;
  expectedUpdatedAt?: string;
  /** La persona ya aceptó perder las citas que la API nombró. */
  confirmLostAppointments?: boolean;
};

export function isTripChangeEngineOn(
  changePolicy: TripChangePolicy | null | undefined,
): boolean {
  return changePolicy != null;
}
