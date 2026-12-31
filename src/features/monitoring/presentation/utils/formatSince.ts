import type { FleetPlaceSince } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { formatClock, formatShortDate, isSameDay } from "./formatClockTime";

/** «desde las 10:05», «desde el 28 dic, 18:10» o «desde aprox. 10:05». */
export function formatSince(since: FleetPlaceSince, nowMs: number): string {
  const copy = monitoringCopy.fleet.since;
  const clock = formatClock(since.at);
  const time = since.approximate ? copy.approximate(clock) : clock;
  if (!isSameDay(since.at, nowMs)) {
    return copy.onDate(formatShortDate(since.at), time);
  }
  return since.approximate ? copy.approximateTime(time) : copy.atTime(time);
}
