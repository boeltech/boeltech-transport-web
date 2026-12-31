import {
  stopsReportTimes,
  type StopTimeConflict,
  type TrackingEvent,
  type TripStop,
} from "@features/trips/domain";
import {
  mapApiStopTimeConflict,
  type ApiStopTimeConflict,
} from "@features/trips/infrastructure";
import { isApiError } from "@shared/api/interceptors/error-handler";

import { stopTimesCopy as copy } from "../copy/tripDetail/stopTimesCopy";
import { formatStopClock } from "./stopTimeDisplay";

/** La API rechazó la hora: el mensaje va en el campo. */
export type StopTimeRejection = {
  message: string;
  /** La otra hora con la que choca. */
  conflict: StopTimeConflict | null;
};

const ALREADY_REGISTERED = new Set([
  "STOP_ALREADY_ARRIVED",
  "STOP_ALREADY_DEPARTED",
]);

export function readStopTimeRejection(
  error: unknown,
  stops: readonly TripStop[],
): StopTimeRejection | null {
  if (!isApiError(error) || !error.code) return null;
  const isTimeError =
    error.code.startsWith("TRIP_TIME_") ||
    (ALREADY_REGISTERED.has(error.code) && stopsReportTimes(stops));
  if (!isTimeError) return null;

  const conflict = error.details?.conflict;
  return {
    message: error.message,
    conflict:
      conflict && typeof conflict === "object"
        ? mapApiStopTimeConflict(conflict as ApiStopTimeConflict)
        : null,
  };
}

type TimeWarnings = {
  /** En lote y en registro suelto vienen en el nivel superior. */
  warnings?: readonly { code: string; message: string }[];
};

/** Avisos de una hora que sí se guardó pero es anterior a las cargas o al despacho. */
export function stopTimeWarningMessages(
  result: TimeWarnings | undefined,
): string[] {
  return (result?.warnings ?? [])
    .filter((warning) => warning.code.startsWith("TIME_BEFORE_"))
    .map((warning) => warning.message);
}

/** «Llegada por revisar: 10:15.» si la hora del conductor quedó por revisar. */
export function pendingReviewMessage(
  result: { event: TrackingEvent } | undefined,
  kind: "arrival" | "departure",
): string | null {
  if (!result?.event?.pendingReview) return null;
  return copy.underReviewAt(kind, formatStopClock(result.event.occurredAt));
}
