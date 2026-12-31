import {
  calculateTripDuration,
  getOrderedStops,
  type StopTimeKind,
  type Trip,
  type TripStop,
} from "@features/trips/domain";

import { resolveStopTimeDisplay, stopTimeSourceLabel } from "./stopTimeDisplay";

export type TripActualTime = {
  /** Hora que se muestra. */
  shownAt: Date | null;
  /** Hora con la que se calcula diferencia y duración. */
  at: Date | null;
  /** De dónde salió, si no es la registrada: «Hora del cierre». */
  source: string | null;
  /** `false` si la API no manda `times`: es la hora del viaje. */
  fromStop: boolean;
};

/**
 * Salida del origen o llegada al destino. La hora del cierre lleva su etiqueta y sí
 * se calcula: así cierran casi todos los viajes. Sin confirmar, por revisar o
 * calculada al cerrar, no se calcula.
 */
export function resolveTripActualTime(
  trip: Pick<Trip, "actualDeparture" | "actualArrival"> & {
    readonly stops?: readonly TripStop[];
  },
  kind: StopTimeKind,
): TripActualTime {
  const stops = getOrderedStops(trip.stops ?? []);
  const stop = kind === "departure" ? stops[0] : stops.at(-1);
  const time = stop ? resolveStopTimeDisplay(stop, kind) : null;
  if (!time) {
    const at =
      (kind === "departure" ? trip.actualDeparture : trip.actualArrival) ??
      null;
    return { shownAt: at, at, source: null, fromStop: false };
  }
  if (time.state === "registered" || time.state === "none") {
    return { shownAt: time.at, at: time.at, source: null, fromStop: true };
  }
  return {
    shownAt: time.at,
    at: time.state === "trip_close" ? time.at : null,
    source: stopTimeSourceLabel(time.state, kind),
    fromStop: true,
  };
}

/** Horas de viaje. Con `times`, solo entre dos horas con las que se puede calcular. */
export function resolveTripDurationHours(trip: Trip): number | null {
  const departure = resolveTripActualTime(trip, "departure");
  const arrival = resolveTripActualTime(trip, "arrival");
  if (!departure.fromStop && !arrival.fromStop) {
    return calculateTripDuration(trip);
  }
  if (!departure.at || !arrival.at) return null;
  return calculateTripDuration({
    ...trip,
    actualDeparture: departure.at,
    actualArrival: arrival.at,
  });
}
