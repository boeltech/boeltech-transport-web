import type {
  StopTimeConflict,
  StopTimeCorrection,
  StopTimeKind,
  TrackingEvent,
  TripStop,
} from "@features/trips/domain";
import {
  formatDayMonth,
  toMexicoDayKey,
  utcIsoToLocalInput,
} from "@shared/utils/dateUtils";

import { stopTimesCopy as copy } from "../copy/tripDetail/stopTimesCopy";

export type StopTimeState =
  | "registered"
  | "calculated"
  | "trip_close"
  | "under_review"
  | "unconfirmed"
  /** Ocurrió, sin hora confirmada para quien mira. */
  | "awaiting"
  | "none";

export type StopTimeDisplay = { state: StopTimeState; at: Date | null };

/** Qué se sabe de una hora según la API. `null` si no manda el origen. */
export function resolveStopTimeDisplay(
  stop: Pick<TripStop, "times">,
  kind: StopTimeKind,
): StopTimeDisplay | null {
  const time = stop.times?.[kind];
  if (!time) return null;

  const { report } = time;
  // Va antes que la hora: al cerrar, el destino sin confirmar toma la del cierre.
  if (report?.status === "pending" || report?.status === "unconfirmed") {
    if (!report.reportedAt) return { state: "awaiting", at: null };
    return {
      state: report.status === "pending" ? "under_review" : "unconfirmed",
      at: report.reportedAt,
    };
  }
  if (!time.at) return { state: "none", at: null };
  if (time.source === "calculated_at_close") {
    return { state: "calculated", at: time.at };
  }
  if (time.source === "trip_close") return { state: "trip_close", at: time.at };
  return { state: "registered", at: time.at };
}

/** Origen de una hora que no es la registrada: «Hora del cierre», «Llegada sin confirmar»… */
export function stopTimeSourceLabel(
  state: Exclude<StopTimeState, "registered" | "none">,
  kind: StopTimeKind,
): string {
  return {
    calculated: copy.calculatedAtClose[kind],
    trip_close: copy.tripClose[kind],
    under_review: copy.underReview(kind),
    unconfirmed: copy.unconfirmed(kind),
    awaiting: copy.awaiting(kind),
  }[state];
}

function isAnotherDay(at: Date, reference?: Date | null): boolean {
  return (
    reference != null &&
    toMexicoDayKey(at.toISOString()) !==
      toMexicoDayKey(reference.toISOString())
  );
}

/** HH:mm de México en 24 h, como la API; con fecha si no es el día de referencia. */
export function formatStopClock(at: Date, reference?: Date | null): string {
  const iso = at.toISOString();
  const clock = utcIsoToLocalInput(iso).slice(11, 16);
  return isAnotherDay(at, reference)
    ? `${formatDayMonth(iso)}, ${clock}`
    : clock;
}

export function stopPlaceName(
  stop: Pick<TripStop, "locationName" | "city">,
  fallback = "la parada",
): string {
  return stop.locationName?.trim() || stop.city?.trim() || fallback;
}

/** «La mandó el conductor, pero es anterior a la salida de Bodega Lindero (10:30).» */
export function describeStopTimeConflict(
  conflict: StopTimeConflict | null,
  reportedAt: Date | null,
): string {
  if (!conflict) return copy.noConflict;
  if (!conflict.reason) return copy.sentByDriverOnly;
  if (conflict.reason === "future") return copy.conflictFuture;
  if (!conflict.at) return copy.sentByDriverOnly;

  const time = formatStopClock(conflict.at, reportedAt);
  if (conflict.reason === "destination_too_close") {
    return copy.conflictTooClose(time);
  }
  if (conflict.reason === "before_own_arrival") {
    return copy.conflictBefore(copy.timeAt("arrival", copy.thisStop), time);
  }
  if (conflict.reason === "after_own_departure") {
    return copy.conflictAfter(copy.timeAt("departure", copy.thisStop), time);
  }
  const other = copy.timeAt(
    conflict.kind ?? "departure",
    conflict.stopName?.trim() || copy.thisStop,
  );
  return conflict.reason === "before_previous"
    ? copy.conflictBefore(other, time)
    : copy.conflictAfter(other, time);
}

/** Límites tal como los manda la API; la web no calcula el orden. */
export function describeStopTimeLimit(
  { minAt, maxAt }: Pick<StopTimeCorrection, "minAt" | "maxAt">,
  reference: Date | null,
): string {
  const min = minAt ? formatStopClock(minAt, reference) : null;
  const max = maxAt ? formatStopClock(maxAt, reference) : null;
  if (min && max) return copy.limitBetween(min, max);
  if (min) {
    return isAnotherDay(minAt!, reference)
      ? copy.limitAfterDated(min)
      : copy.limitAfter(min);
  }
  if (max) {
    return isAnotherDay(maxAt!, reference)
      ? copy.limitBeforeDated(max)
      : copy.limitBefore(max);
  }
  return copy.limitNotFuture;
}

const KIND_BY_EVENT: Partial<Record<TrackingEvent["eventType"], StopTimeKind>> =
  {
    stop_arrived: "arrival",
    trip_arrived: "arrival",
    stop_departed: "departure",
    trip_departed: "departure",
  };

/** Parada del evento; la salida y el fin del viaje pueden venir sin ella. */
function eventStop(
  event: Pick<TrackingEvent, "eventType" | "stopId">,
  stops: readonly TripStop[],
): TripStop | undefined {
  if (event.stopId) return stops.find((stop) => stop.id === event.stopId);
  if (event.eventType === "trip_departed") return stops[0];
  if (event.eventType === "trip_arrived") return stops.at(-1);
  return undefined;
}

/** Evento que dejó una llegada o una salida. */
export function isStopTimeEvent(event: Pick<TrackingEvent, "eventType">) {
  return KIND_BY_EVENT[event.eventType] !== undefined;
}

/**
 * Bitácora: «Llegada a Bodega Lindero» y, si se corrigió,
 * «Llegada a Bodega Lindero corregida: 09:25 → 09:05». `null` sin `times`.
 */
export function formatStopTimeEventTitle(
  event: TrackingEvent,
  stops: readonly TripStop[],
): string | null {
  const kind = KIND_BY_EVENT[event.eventType];
  const stop = eventStop(event, stops);
  if (!kind || !stop?.times) return null;
  const place = stopPlaceName(stop);
  if (!event.correction) return copy.timeAtTitle(kind, place);
  const { previousOccurredAt } = event.correction;
  // Se usó tal cual la hora del conductor: no hay antes y después.
  if (previousOccurredAt.getTime() === event.occurredAt.getTime()) {
    return copy.timeAtTitle(kind, place);
  }
  return copy.corrected(
    kind,
    place,
    formatStopClock(previousOccurredAt, event.occurredAt),
    formatStopClock(event.occurredAt, previousOccurredAt),
  );
}
