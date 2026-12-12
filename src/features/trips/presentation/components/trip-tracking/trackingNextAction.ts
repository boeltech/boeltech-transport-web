import type {
  CfdiEmissionIntent,
  TripCargo,
  TripStatusType,
  TripStop,
} from "@features/trips/domain";
import { CargoStatus, TripStatus } from "@features/trips/domain";
import { getCargoBlockAtStop } from "../../utils/trackingCargoGating";
import { formatRouteStopPlaceLabel } from "../../helpers/routeStopPlaceLabel";

import {
  formatArrivalButtonLabel,
  formatDepartOriginButtonLabel,
  formatDepartureButtonLabel,
  formatTripArrivalButtonLabel,
  resolveStopDisplayOrder,
} from "../trackingActionLabels";
import {
  findActiveEscalaForDeparture,
  findDestinationAwaitingTripArrival,
  findNextStopForArrival,
  findOriginAwaitingDeparture,
  isOriginStop,
} from "../trackingStopEligibility";
import {
  findStopAwaitingCargoResolution,
  resolveTrackingNextAction,
} from "./trackingOperationalHelpers";
import {
  STOP_TRANSITION_COPY,
  legendCopy,
} from "./transitionCopy";
import { trackingCopy } from "../../copy";

export type TrackingPrimaryActionKind =
  | "dispatch"
  | "arrive"
  | "depart"
  | "depart_origin"
  | "close"
  | "cargo_blocked"
  | "origin_outcome"
  | "plan_return"
  | "idle"
  | "none";

export type TrackingPrimaryAction = {
  kind: TrackingPrimaryActionKind;
  title: string;
  transitionText: string | null;
  stop?: TripStop;
  displayOrder?: number;
};

export type ResolveTrackingPrimaryActionOptions = {
  canMutateCargo?: boolean;
  /** GET aditivo — bloquea salida/cierre hasta falso o cancelar viaje. */
  originNoCargoPendingOutcome?: boolean;
  /** GET aditivo — bloquea cierre hasta replan de retorno. */
  returnReplanRequired?: boolean;
  /** ADR-0096 — copy de desenlace sin «viaje en falso» bajo Sin factura. */
  cfdiEmissionIntent?: CfdiEmissionIntent | null;
  /**
   * Sin factura + patio vacío: copy (a) solo si regularizar es elegible.
   * Ausente/false → pérdida única (sin «Con factura»).
   */
  canRegularizeSinCfdi?: boolean;
};

function resolvePlanReturnPrimaryAction(
  ordered: readonly TripStop[],
  cargos: readonly TripCargo[] | undefined,
): TrackingPrimaryAction {
  const returned = (cargos ?? []).filter(
    (c) => c.status === CargoStatus.RETURNED,
  );
  const cargo = returned[returned.length - 1];
  const cargoName = cargo?.description?.trim() || "la carga";
  let stopLabel = "la parada";
  if (cargo) {
    const delivery = cargo.movements.find((m) => m.movementType === "delivery");
    const stop =
      (delivery?.stopId
        ? ordered.find((s) => s.id === delivery.stopId)
        : undefined) ??
      (delivery ? ordered[delivery.stopIndex] : undefined);
    if (stop) stopLabel = formatRouteStopPlaceLabel(stop);
  }
  return {
    kind: "plan_return",
    title: trackingCopy.planReturn.nextTitle(cargoName),
    transitionText: trackingCopy.planReturn.nextBody(stopLabel),
  };
}

function formatStopLabel(
  stop: TripStop | undefined,
  displayOrder: number | undefined,
): string {
  if (stop?.locationName?.trim()) return stop.locationName.trim();
  if (displayOrder != null) return `parada #${displayOrder}`;
  return "esta parada";
}

export function resolveTrackingPrimaryAction(
  tripStatus: TripStatusType,
  stops: readonly TripStop[],
  cargos?: readonly TripCargo[],
  options?: ResolveTrackingPrimaryActionOptions,
): TrackingPrimaryAction {
  const ordered = [...stops];
  const originNoCargoPendingOutcome =
    options?.originNoCargoPendingOutcome === true;
  const returnReplanRequired = options?.returnReplanRequired === true;

  if (tripStatus === TripStatus.SCHEDULED) {
    const origin = ordered.find((stop) => isOriginStop(stop));
    return {
      kind: "dispatch",
      title: trackingCopy.action.start,
      transitionText: STOP_TRANSITION_COPY.dispatch,
      stop: origin,
      displayOrder: origin
        ? resolveStopDisplayOrder(ordered, origin.id)
        : undefined,
    };
  }

  if (tripStatus !== TripStatus.IN_PROGRESS) {
    return {
      kind: "none",
      title: trackingCopy.state.readOnly,
      transitionText: null,
    };
  }

  if (originNoCargoPendingOutcome) {
    const sinCfdi = options?.cfdiEmissionIntent === "sin_cfdi_efectivo";
    const canRegularize = options?.canRegularizeSinCfdi === true;
    return {
      kind: "origin_outcome",
      title: trackingCopy.hint.originNoCargoOutcomeTitle,
      transitionText: sinCfdi
        ? canRegularize
          ? trackingCopy.hint.originNoCargoOutcomeBodySinCfdi
          : trackingCopy.hint.originNoCargoOutcomeBodySinCfdiNoRegularize
        : trackingCopy.hint.originNoCargoOutcomeBody,
    };
  }

  const next = resolveTrackingNextAction(ordered, cargos, tripStatus);

  if (next === "resolve_cargo_at_stop") {
    const stop = cargos?.length
      ? findStopAwaitingCargoResolution(ordered, cargos)
      : undefined;
    const displayOrder = stop
      ? resolveStopDisplayOrder(ordered, stop.id)
      : undefined;
    const block = stop
      ? getCargoBlockAtStop(stop, cargos ?? [], ordered)
      : { blocked: true, pendingCount: 0, descriptions: [] };
    const stopLabel = formatStopLabel(stop, displayOrder);
    const canMutateCargo = options?.canMutateCargo !== false;
    return {
      kind: "cargo_blocked",
      title: canMutateCargo
        ? trackingCopy.hint.cargoBlockedTitle(stopLabel)
        : trackingCopy.hint.cargoBlockedTitleDriver(stopLabel),
      transitionText: canMutateCargo
        ? trackingCopy.hint.cargoBlockedBody(block.pendingCount)
        : trackingCopy.hint.cargoBlockedBodyDriver,
      stop,
      displayOrder,
    };
  }

  if (next === "depart_origin") {
    const stop = findOriginAwaitingDeparture(ordered);
    const displayOrder = stop
      ? resolveStopDisplayOrder(ordered, stop.id)
      : undefined;
    return {
      kind: "depart_origin",
      title: formatDepartOriginButtonLabel(stop, displayOrder),
      transitionText: STOP_TRANSITION_COPY.departOrigin,
      stop,
      displayOrder,
    };
  }

  if (next === "register_departure") {
    const stop = findActiveEscalaForDeparture(ordered);
    const displayOrder = stop
      ? resolveStopDisplayOrder(ordered, stop.id)
      : undefined;
    return {
      kind: "depart",
      title: formatDepartureButtonLabel(stop, displayOrder),
      transitionText: STOP_TRANSITION_COPY.depart,
      stop,
      displayOrder,
    };
  }

  if (next === "register_arrival") {
    const stop = findNextStopForArrival(ordered);
    const displayOrder = stop
      ? resolveStopDisplayOrder(ordered, stop.id)
      : undefined;
    return {
      kind: "arrive",
      title: formatArrivalButtonLabel(stop, displayOrder),
      transitionText: STOP_TRANSITION_COPY.arrive,
      stop,
      displayOrder,
    };
  }

  if (next === "close_at_destination") {
    if (returnReplanRequired) {
      return resolvePlanReturnPrimaryAction(ordered, cargos);
    }
    const stop = findDestinationAwaitingTripArrival(ordered);
    const displayOrder = stop
      ? resolveStopDisplayOrder(ordered, stop.id)
      : undefined;
    return {
      kind: "close",
      title: formatTripArrivalButtonLabel(stop, displayOrder),
      transitionText: STOP_TRANSITION_COPY.close,
      stop,
      displayOrder,
    };
  }

  if (returnReplanRequired) {
    return resolvePlanReturnPrimaryAction(ordered, cargos);
  }

  return {
    kind: "idle",
    title: legendCopy.nextAction.idle,
    transitionText: null,
  };
}

/**
 * CTA corto (verbo + objeto) para Qué sigue — el título contextual largo
 * sigue en `TrackingPrimaryAction.title` (P2-1 / F5c).
 */
export function resolveTrackingPrimaryCtaLabel(
  action: TrackingPrimaryAction,
): string {
  switch (action.kind) {
    case "dispatch":
      return trackingCopy.action.start;
    case "arrive":
      return trackingCopy.action.arrive;
    case "depart":
      return trackingCopy.action.depart;
    case "depart_origin":
      return trackingCopy.action.departOrigin;
    case "close":
      return trackingCopy.action.close;
    case "cargo_blocked":
      return trackingCopy.action.goToCargos;
    case "origin_outcome":
      return trackingCopy.action.declareFalseTrip;
    case "plan_return":
      return trackingCopy.action.planReturn;
    case "idle":
    case "none":
      return action.title;
  }
}
