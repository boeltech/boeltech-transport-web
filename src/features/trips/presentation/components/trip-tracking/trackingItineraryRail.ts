/**
 * Riel de paradas (F2): plan vs real + fase derivada «En espera».
 * No inventa status de BD — usa tiempos del stop y visitState operativo.
 */
import {
  hasStopArrived,
  hasStopDeparted,
  StopStatus,
  type TripStop,
} from "@features/trips/domain";
import { formatTime } from "@shared/utils/dateUtils";

import { trackingCopy } from "../../copy";
import { stopTimesCopy } from "../../copy/tripDetail/stopTimesCopy";
import { resolveStopTimeDisplay } from "../../helpers/stopTimeDisplay";
import {
  getRouteStopCategory,
  getStopOperationalVisitState,
  getStopTimeFieldsVisibility,
  type RouteStopCategory,
  type TripScheduleTimes,
} from "../trip-route/tripRouteDetailHelpers";

export type StopPlanRealKind = "arrival" | "departure";

export type StopPlanRealLine = {
  kind: StopPlanRealKind;
  /** Línea compacta lista para UI (p. ej. «Llegada plan 10:00 · real 10:25»). */
  summary: string;
  planValue: string;
  realValue: string;
};

function formatRailTime(value: Date | null | undefined): string {
  if (value == null) return "—";
  return formatTime(value.toISOString());
}

/**
 * T6: «En espera» es presentación (andén / at_stop), no status BD.
 * Criterio: visita operativa en sitio, o llegada sin salida (aunque siga por revisar).
 */
export function isStopWaitingPhase(
  stop: TripStop,
  category?: RouteStopCategory,
  tripTimes?: TripScheduleTimes,
): boolean {
  if (
    stop.status === StopStatus.SKIPPED ||
    stop.status === StopStatus.COMPLETED
  ) {
    return false;
  }

  const resolvedCategory = category ?? getRouteStopCategory(stop);
  if (
    getStopOperationalVisitState(stop, resolvedCategory, tripTimes) ===
    "at_stop"
  ) {
    return true;
  }

  return hasStopArrived(stop) && !hasStopDeparted(stop);
}

function resolvePlanDeparture(
  stop: TripStop,
  category: RouteStopCategory,
  tripTimes?: TripScheduleTimes,
): Date | null {
  if (category === "origin") {
    return (
      stop.estimatedDeparture ?? tripTimes?.scheduledDeparture ?? null
    );
  }
  return stop.estimatedDeparture ?? null;
}

function resolveRealDeparture(
  stop: TripStop,
  category: RouteStopCategory,
  tripTimes?: TripScheduleTimes,
): Date | null {
  // Con `times` no se usa la hora del viaje: puede ser la del despacho.
  if (category === "origin" && !stop.times) {
    return stop.actualDeparture ?? tripTimes?.actualDeparture ?? null;
  }
  return stop.actualDeparture ?? null;
}

/** Hora que no es la registrada: no se llama «real». */
function buildLineBySource(
  stop: TripStop,
  kind: StopPlanRealKind,
  planValue: string,
): StopPlanRealLine | null {
  const time = resolveStopTimeDisplay(stop, kind);
  if (!time || time.state === "none" || time.state === "registered") return null;

  const { compact } = stopTimesCopy;
  const realValue = formatRailTime(time.at);
  const detail = {
    calculated: compact.calculated(realValue),
    trip_close: compact.tripClose(realValue),
    under_review: compact.underReview(realValue),
    unconfirmed: compact.unconfirmed(realValue),
    awaiting: compact.awaiting,
  }[time.state];
  return {
    kind,
    planValue,
    realValue,
    summary: `${compact.planPrefix(kind, planValue)} · ${detail}`,
  };
}

/**
 * Filas plan vs real según rol de la parada (origen = salida; destino = llegada).
 */
export function buildStopPlanRealLines(
  stop: TripStop,
  category?: RouteStopCategory,
  tripTimes?: TripScheduleTimes,
): StopPlanRealLine[] {
  const resolvedCategory = category ?? getRouteStopCategory(stop);
  const visibility = getStopTimeFieldsVisibility(resolvedCategory);
  const lines: StopPlanRealLine[] = [];

  if (visibility.showArrival) {
    const planValue = formatRailTime(stop.estimatedArrival);
    const realValue = formatRailTime(stop.actualArrival);
    lines.push(
      buildLineBySource(stop, "arrival", planValue) ?? {
        kind: "arrival",
        planValue,
        realValue,
        summary: trackingCopy.label.planVsRealArrival(planValue, realValue),
      },
    );
  }

  if (visibility.showDeparture) {
    const planValue = formatRailTime(
      resolvePlanDeparture(stop, resolvedCategory, tripTimes),
    );
    const realValue = formatRailTime(
      resolveRealDeparture(stop, resolvedCategory, tripTimes),
    );
    lines.push(
      buildLineBySource(stop, "departure", planValue) ?? {
        kind: "departure",
        planValue,
        realValue,
        summary: trackingCopy.label.planVsRealDeparture(planValue, realValue),
      },
    );
  }

  return lines;
}
