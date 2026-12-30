import type { TrackingEvent, TripStop } from "@features/trips/domain";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { formatDateTime } from "@shared/utils/dateUtils";

import { trackingCopy } from "../copy";

/** Misma tolerancia que la API (y que los pagos a operadores). */
const CLOSE_TIME_TOLERANCE_MS = 10 * 60_000;
const MINUTE_MS = 60_000;

const copy = trackingCopy.validation;

export type CloseTimeReferences = {
  actualDeparture?: Date | string | null;
  stops?: readonly Pick<TripStop, "actualArrival" | "actualDeparture">[];
  events?: readonly Pick<TrackingEvent, "eventType" | "occurredAt">[];
};

type CloseTimeFloor = {
  at: Date;
  message: (when: string) => string;
};

/**
 * Lo más reciente entre la salida real y lo registrado en una parada; si no hay, el
 * despacho. Nunca la salida programada. Una referencia futura se ignora: dejaría el
 * viaje sin poder cerrarse.
 */
function resolveCloseTimeFloor(
  { actualDeparture, stops = [], events = [] }: CloseTimeReferences,
  now: Date,
): CloseTimeFloor | null {
  const latest = (
    values: readonly (Date | string | null | undefined)[],
    message: CloseTimeFloor["message"],
    current: CloseTimeFloor | null,
  ) =>
    values.reduce<CloseTimeFloor | null>((floor, value) => {
      if (!value) return floor;
      const at = new Date(value);
      if (Number.isNaN(at.getTime()) || at > now) return floor;
      return !floor || at > floor.at ? { at, message } : floor;
    }, current);

  const departure = latest([actualDeparture], copy.closureBeforeDeparture, null);
  const registered = latest(
    stops.flatMap((stop) => [stop.actualArrival, stop.actualDeparture]),
    copy.closureBeforeLastStop,
    departure,
  );
  return (
    registered ??
    latest(
      events
        .filter((event) => event.eventType === "trip_dispatched")
        .map((event) => event.occurredAt),
      copy.closureBeforeDispatch,
      null,
    )
  );
}

/** Error de la hora del cierre, o `null`. El mínimo se compara al minuto. */
export function validateCloseTime(
  occurredAtIso: string,
  references: CloseTimeReferences,
  now: Date = new Date(),
): string | null {
  const closeMs = new Date(occurredAtIso).getTime();
  if (closeMs > now.getTime() + CLOSE_TIME_TOLERANCE_MS) {
    return copy.closureInFuture;
  }
  const floor = resolveCloseTimeFloor(references, now);
  if (
    floor &&
    Math.floor(closeMs / MINUTE_MS) < Math.floor(floor.at.getTime() / MINUTE_MS)
  ) {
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
