import type { Trip } from "@features/trips/domain";
import { toUtcIsoInstantForParse } from "@shared/utils/dateUtils";

import { operationCopy } from "../../copy";
import {
  resolveTripActualTime,
  type TripActualTime,
} from "../../helpers/tripActualTime";

const copy = operationCopy.scheduleTable;
const empty = operationCopy.state.emptyDash;
const SCHEDULE_TZ = "America/Mexico_City";

function formatOdometerKm(value: number | null | undefined): string {
  if (value == null) return empty;
  return value.toLocaleString("es-MX");
}

/** RP-7: `12 nov 2026, 06:00` (24 h, sin a.m./p.m.). */
function formatScheduleDateTime(iso: string | null | undefined): string {
  if (!iso) return empty;
  const normalized = toUtcIsoInstantForParse(iso);
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return empty;
  const raw = d.toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: SCHEDULE_TZ,
  });
  return raw.replace(/\s*(a\.?\s*m\.?|p\.?\s*m\.?)/gi, "").trim();
}

export type ScheduleComparisonRowId = "departure" | "arrival";

export interface ScheduleComparisonRow {
  readonly id: ScheduleComparisonRowId;
  readonly event: string;
  readonly scheduled: string;
  readonly actual: string;
  /** De dónde salió, si no es la hora registrada: «Hora del cierre». */
  readonly actualSource: string | null;
  readonly difference: string;
  readonly mileageKm: string;
}

function formatDurationLabel(totalMinutes: number): string {
  const abs = Math.abs(totalMinutes);
  if (abs < 60) return `${abs} min`;
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

export function formatScheduleDifference(
  scheduled: Date | null | undefined,
  actual: Date | null | undefined,
): string {
  if (!scheduled || !actual) return empty;
  const diffMin = Math.round(
    (actual.getTime() - scheduled.getTime()) / 60_000,
  );
  if (diffMin === 0) return copy.onTime;
  const label = formatDurationLabel(diffMin);
  return diffMin > 0 ? copy.after(label) : copy.before(label);
}

export function formatTripDuration(
  start: Date | null | undefined,
  end: Date | null | undefined,
): string | null {
  if (!start || !end) return null;
  const diffMin = Math.round((end.getTime() - start.getTime()) / 60_000);
  if (diffMin < 0) return null;
  return formatDurationLabel(diffMin);
}

function actualTimeLabel({ shownAt, source }: TripActualTime): string {
  return !shownAt && source
    ? source
    : formatScheduleDateTime(shownAt?.toISOString());
}

export function buildScheduleComparisonRows(trip: Trip): ScheduleComparisonRow[] {
  const departure = resolveTripActualTime(trip, "departure");
  const arrival = resolveTripActualTime(trip, "arrival");
  return [
    {
      id: "departure",
      event: copy.departure,
      scheduled: trip.scheduledDeparture
        ? formatScheduleDateTime(trip.scheduledDeparture.toISOString())
        : empty,
      actual: actualTimeLabel(departure),
      actualSource: departure.shownAt ? departure.source : null,
      difference: formatScheduleDifference(
        trip.scheduledDeparture,
        departure.at,
      ),
      mileageKm: formatOdometerKm(trip.mileage.start),
    },
    {
      id: "arrival",
      event: copy.arrival,
      scheduled: trip.scheduledArrival
        ? formatScheduleDateTime(trip.scheduledArrival.toISOString())
        : empty,
      actual: actualTimeLabel(arrival),
      actualSource: arrival.shownAt ? arrival.source : null,
      difference: formatScheduleDifference(trip.scheduledArrival, arrival.at),
      mileageKm: formatOdometerKm(trip.mileage.end),
    },
  ];
}

export function buildScheduleFooterText(trip: Trip): string | null {
  const start = trip.mileage.start;
  const end = trip.mileage.end;
  const actualKm =
    start != null && end != null && end >= start
      ? `${Math.round(end - start).toLocaleString("es-MX")} km`
      : null;
  const planned =
    trip.totalDistRec != null && trip.totalDistRec > 0
      ? `${Math.round(trip.totalDistRec).toLocaleString("es-MX")} km`
      : null;
  const departure = resolveTripActualTime(trip, "departure");
  const duration = formatTripDuration(
    departure.at ?? (departure.fromStop ? null : trip.scheduledDeparture),
    resolveTripActualTime(trip, "arrival").at,
  );
  if (!actualKm && !planned && !duration) return null;
  return copy.footer({ actualKm, plannedKm: planned, duration });
}
