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

/** HH:mm de México en 24 h, como la API; con fecha si no es el día de referencia. */
export function formatStopClock(at: Date, reference?: Date | null): string {
  const iso = at.toISOString();
  const clock = utcIsoToLocalInput(iso).slice(11, 16);
  if (
    reference &&
    toMexicoDayKey(iso) !== toMexicoDayKey(reference.toISOString())
  ) {
    return `${formatDayMonth(iso)}, ${clock}`;
  }
  return clock;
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
  if (!conflict?.reason) return copy.noConflict;
  if (conflict.reason === "future") return copy.conflictFuture;
  if (!conflict.at) return copy.noConflict;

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
  if (min) return copy.limitAfter(min);
  return max ? copy.limitBefore(max) : copy.limitNotFuture;
}

const KIND_BY_EVENT: Partial<Record<TrackingEvent["eventType"], StopTimeKind>> =
  {
    stop_arrived: "arrival",
    trip_arrived: "arrival",
    stop_departed: "departure",
    trip_departed: "departure",
  };

/** Evento que dejó una llegada o una salida. */
export function isStopTimeEvent(event: Pick<TrackingEvent, "eventType">) {
  return KIND_BY_EVENT[event.eventType] !== undefined;
}

/** Bitácora: «Llegada a Bodega Lindero corregida: 09:25 → 09:05». */
export function formatCorrectedEventTitle(
  event: TrackingEvent,
  stop: Pick<TripStop, "locationName" | "city"> | undefined,
): string | null {
  const kind = KIND_BY_EVENT[event.eventType];
  if (!event.correction || !kind) return null;
  const { previousOccurredAt } = event.correction;
  // Se usó tal cual la hora del conductor: no hay antes y después.
  if (previousOccurredAt.getTime() === event.occurredAt.getTime()) return null;
  return copy.corrected(
    kind,
    stop ? stopPlaceName(stop) : "la parada",
    formatStopClock(previousOccurredAt, event.occurredAt),
    formatStopClock(event.occurredAt, previousOccurredAt),
  );
}
