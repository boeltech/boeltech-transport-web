import {
  isTripChangeEngineOn,
  type TripChangeOutcome,
  type TripChangePolicy,
  type TripChangePolicyTypeKey,
} from "@features/trips/domain";
import { tripChangeCopy } from "../copy/tripChangeCopy";

export type TripChangeControlState = {
  /** El control se renderiza (salvo FORBIDDEN). */
  visible: boolean;
  /** Interactivo (allowed). */
  enabled: boolean;
  outcome: TripChangeOutcome | "legacy";
  requiresReason: boolean;
  reasonCode: string | null;
  action: string | null;
  /** Motivo visible cuando está bloqueado. */
  blockedMessage: string | null;
};

const FORBIDDEN = "FORBIDDEN";

function isCompletedRouteOrScheduleType(type: TripChangePolicyTypeKey): boolean {
  return type === "route_replace" || type === "route_replan" || type === "schedule";
}

function blockedMessageFor(
  type: TripChangePolicyTypeKey,
  reasonCode: string | null,
): string {
  if (
    isCompletedRouteOrScheduleType(type) &&
    (reasonCode === "CORRECTION_TYPE_RESERVED" ||
      reasonCode === "TRIP_STATUS_NOT_ALLOWED")
  ) {
    return tripChangeCopy.blocked.completedRoute;
  }
  return tripChangeCopy.blocked.generic;
}

/**
 * Resuelve el estado de un control a partir de `change_policy`.
 * Sin política → `legacy` (el caller usa las reglas actuales).
 */
export function resolveTripChangeControl(
  changePolicy: TripChangePolicy | null | undefined,
  type: TripChangePolicyTypeKey,
): TripChangeControlState {
  if (changePolicy == null) {
    return {
      visible: true,
      enabled: true,
      outcome: "legacy",
      requiresReason: false,
      reasonCode: null,
      action: null,
      blockedMessage: null,
    };
  }

  const view = changePolicy.types[type];
  if (!view) {
    return {
      visible: true,
      enabled: false,
      outcome: "blocked",
      requiresReason: false,
      reasonCode: null,
      action: null,
      blockedMessage: tripChangeCopy.blocked.generic,
    };
  }

  if (view.reasonCode === FORBIDDEN) {
    return {
      visible: false,
      enabled: false,
      outcome: "blocked",
      requiresReason: view.requiresReason,
      reasonCode: view.reasonCode,
      action: view.action,
      blockedMessage: null,
    };
  }

  if (view.outcome === "allowed") {
    return {
      visible: true,
      enabled: true,
      outcome: "allowed",
      requiresReason: view.requiresReason,
      reasonCode: view.reasonCode,
      action: view.action,
      blockedMessage: null,
    };
  }

  if (view.outcome === "defer") {
    return {
      visible: true,
      enabled: true,
      outcome: "defer",
      requiresReason: view.requiresReason,
      reasonCode: view.reasonCode,
      action: view.action,
      blockedMessage: null,
    };
  }

  return {
    visible: true,
    enabled: false,
    outcome: "blocked",
    requiresReason: view.requiresReason,
    reasonCode: view.reasonCode,
    action: view.action,
    blockedMessage: blockedMessageFor(type, view.reasonCode),
  };
}

export type TripChangeControlChrome = {
  /** El control se pinta (puede mutar o blocked visible). */
  show: boolean;
  /** No puede mutar. */
  disabled: boolean;
  /** Motor on + visible + outcome blocked (p. ej. INVOICE_STAMPING). */
  blockedVisible: boolean;
};

/**
 * Chrome de un control: `show = canMutar || blockedVisible`.
 * `canMutate` sigue siendo «puede mutar»; no se pone true en blocked.
 * FORBIDDEN permanece oculto (`resolveTripChangeControl.visible === false`).
 */
export function resolveTripChangeControlChrome(
  changePolicy: TripChangePolicy | null | undefined,
  type: TripChangePolicyTypeKey,
  canMutate: boolean,
): TripChangeControlChrome {
  const control = resolveTripChangeControl(changePolicy, type);
  const blockedVisible =
    isTripChangeEngineOn(changePolicy) &&
    control.visible &&
    control.outcome === "blocked";
  return {
    show: canMutate || blockedVisible,
    disabled: !canMutate,
    blockedVisible,
  };
}
