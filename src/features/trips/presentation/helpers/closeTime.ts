import type { TrackingEvent, TripStop } from "@features/trips/domain";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { formatDateTime, utcIsoToLocalInput } from "@shared/utils/dateUtils";

import { isOriginStop } from "../components/trackingStopEligibility";
import { trackingCopy } from "../copy";

/** Misma tolerancia que la API (y que los pagos a operadores). */
const CLOSE_TIME_TOLERANCE_MS = 10 * 60_000;
const MINUTE_MS = 60_000;

const copy = trackingCopy.validation;

export type CloseTimeReferences = {
  actualDeparture?: Date | string | null;
  stops?: readonly Pick<TripStop, "stopType" | "actualArrival" | "actualDeparture">[];
  events?: readonly Pick<TrackingEvent, "eventType" | "occurredAt">[];
};

type CloseTimeFloor = {
  at: Date;
  message: (when: string) => string;
  /** El cierre va al menos un minuto después; sin esto, el mismo minuto se acepta. */
  afterMinute?: boolean;
};

const minuteOf = (date: Date) => Math.floor(date.getTime() / MINUTE_MS);

/** Primer minuto que acepta el cierre. */
const firstMinute = (floor: CloseTimeFloor) =>
  minuteOf(floor.at) + (floor.afterMinute ? 1 : 0);

/** La más reciente; una referencia futura se ignora. */
function latest(
  values: readonly (Date | string | null | undefined)[],
  message: CloseTimeFloor["message"],
  now: Date,
  current: CloseTimeFloor | null = null,
): CloseTimeFloor | null {
  return values.reduce<CloseTimeFloor | null>((floor, value) => {
    if (!value) return floor;
    const at = new Date(value);
    if (Number.isNaN(at.getTime()) || at > now) return floor;
    return !floor || at > floor.at ? { at, message } : floor;
  }, current);
}

const stopTimes = (stops: NonNullable<CloseTimeReferences["stops"]>) =>
  stops.flatMap((stop) => [stop.actualArrival, stop.actualDeparture]);

const dispatchTimes = (events: NonNullable<CloseTimeReferences["events"]>) =>
  events
    .filter((event) => event.eventType === "trip_dispatched")
    .map((event) => event.occurredAt);

/**
 * Mínimo del viaje en falso, que no lleva Carta Porte. Lo más reciente entre la salida real y lo registrado en una parada; si no hay, el
 * despacho. Nunca la salida programada. Una referencia futura se ignora: dejaría el
 * viaje sin poder cerrarse.
 */
function resolveFalseTripFloor(
  { actualDeparture, stops = [], events = [] }: CloseTimeReferences,
  now: Date,
): CloseTimeFloor | null {
  const departure = latest([actualDeparture], copy.closureBeforeDeparture, now);
  return (
    latest(stopTimes(stops), copy.closureBeforeLastStop, now, departure) ??
    latest(dispatchTimes(events), copy.closureBeforeDispatch, now)
  );
}

/**
 * Mínimo del cierre rápido y de la llegada al destino. La Carta Porte exige que la
 * salida del origen sea anterior al cierre: salida real o, si no hay, lo más reciente
 * entre el despacho y la llegada al origen. Las paradas aceptan el mismo minuto.
 */
function resolveArrivalFloor(
  { actualDeparture, stops = [], events = [] }: CloseTimeReferences,
  now: Date,
): CloseTimeFloor | null {
  const origin =
    latest([actualDeparture], copy.closureTooCloseToDeparture, now) ??
    latest(
      stops.filter(isOriginStop).map((stop) => stop.actualArrival),
      copy.closureTooCloseToOriginArrival,
      now,
      latest(dispatchTimes(events), copy.closureTooCloseToDispatch, now),
    );
  const departure = origin && { ...origin, afterMinute: true };
  const registered = latest(stopTimes(stops), copy.closureBeforeLastStop, now);
  if (!departure || !registered) return departure ?? registered;
  return firstMinute(registered) > firstMinute(departure) ? registered : departure;
}

/**
 * Hora propuesta para el cierre: la actual o, si comparte minuto con la salida del
 * origen, el minuto siguiente.
 */
export function proposeArrivalTimeLocal(
  references: CloseTimeReferences,
  now: Date = new Date(),
): string {
  const floor = resolveArrivalFloor(references, now);
  const minute = Math.max(minuteOf(now), floor ? firstMinute(floor) : 0);
  return utcIsoToLocalInput(new Date(minute * MINUTE_MS).toISOString());
}

/** Error de la hora del cierre, o `null`. El mínimo se compara al minuto. */
export function validateCloseTime(
  occurredAtIso: string,
  references: CloseTimeReferences,
  kind: "arrival" | "false_trip",
  now: Date = new Date(),
): string | null {
  const closeMs = new Date(occurredAtIso).getTime();
  if (closeMs > now.getTime() + CLOSE_TIME_TOLERANCE_MS) {
    return copy.closureInFuture;
  }
  const floor =
    kind === "arrival"
      ? resolveArrivalFloor(references, now)
      : resolveFalseTripFloor(references, now);
  if (floor && Math.floor(closeMs / MINUTE_MS) < firstMinute(floor)) {
    return floor.message(formatDateTime(floor.at.toISOString()));
  }
  return null;
}

/** Rechazo de la API por la hora: va en el campo, no en un aviso aparte. */
export function resolveCloseTimeApiError(error: unknown): string | null {
  if (!isApiError(error)) return null;
  if (error.code === "CLOSE_TIME_IN_FUTURE") return copy.closureInFuture;
  return error.code === "CLOSE_TIME_BEFORE_FLOOR" ? error.message : null;
}
