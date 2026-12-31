/**
 * Helpers de presentación «Viajes de hoy» (I4 / D33) — sin lógica de contrato.
 */

import {
  TRIP_STATUS_LABELS,
  type TripOpsDayDelayKind,
  type TripOpsDayItem,
  type TripOpsDaySummary,
} from "@features/trips/domain";
import {
  formatDayMonth,
  formatTime,
  toMexicoDayKey,
} from "@shared/utils/dateUtils";
import { stopTimesCopy } from "@features/trips/presentation/copy/tripDetail/stopTimesCopy";

export type OpsDayBucketId =
  | "departing"
  | "in_progress"
  | "overdue"
  | "arrived";

/** Aproximación al universo del día (API no expone total único; conteos pueden solapar). */
export function opsDayApproximateTotal(
  counts: TripOpsDaySummary["counts"],
): number {
  return counts.departing + counts.inProgress + counts.arrived;
}

export function buildOpsDayAllHref(todayCdmx: string): string {
  return `/trips?opsDay=${encodeURIComponent(todayCdmx)}`;
}

export function buildOpsDayBucketHref(
  bucket: OpsDayBucketId,
  todayCdmx: string,
): string {
  switch (bucket) {
    case "departing":
      return `/trips?status=scheduled&dateFrom=${encodeURIComponent(todayCdmx)}&dateTo=${encodeURIComponent(todayCdmx)}`;
    case "in_progress":
      return "/trips?status=in_progress";
    case "overdue":
      return "/trips?overdue=1";
    case "arrived":
      return `/trips?status=completed&dateFrom=${encodeURIComponent(todayCdmx)}&dateTo=${encodeURIComponent(todayCdmx)}`;
  }
}

/** Subtexto D33 bajo la hora: `no ha salido` / `{N} h tarde` / `<1 h tarde`. */
export function formatOpsDayDelaySubtext(
  delayKind: TripOpsDayDelayKind | null,
  delayMs: number | null,
): string | null {
  if (delayKind === "departure") {
    return "salida · no ha salido";
  }
  if (delayKind === "arrival") {
    const late =
      delayMs == null || !Number.isFinite(delayMs) || delayMs < 3_600_000
        ? "<1 h tarde"
        : `${Math.floor(delayMs / 3_600_000)} h tarde`;
    return `llegada · ${late}`;
  }
  return null;
}

export type OpsDayRowBucket =
  | "overdue"
  | "departing"
  | "in_progress"
  | "arrived"
  | "other";

export function resolveOpsDayRowBucket(item: TripOpsDayItem): OpsDayRowBucket {
  if (item.delayKind != null) return "overdue";
  if (item.status === "scheduled") return "departing";
  if (item.status === "in_progress") return "in_progress";
  if (item.status === "completed") return "arrived";
  return "other";
}

export function opsDayBucketLabel(bucket: OpsDayRowBucket): string {
  switch (bucket) {
    case "overdue":
      return "Con retraso";
    case "departing":
      return "Por salir";
    case "in_progress":
      return "En ruta";
    case "arrived":
      return "Llegó";
    default:
      return "—";
  }
}

/** «Llegó» solo con la llegada registrada; si no, el estado del viaje. */
export function opsDayStatusLabel(
  item: TripOpsDayItem,
  bucket: OpsDayRowBucket,
): string {
  return bucket === "arrived" && !isArrivalRegistered(item)
    ? TRIP_STATUS_LABELS.completed
    : opsDayBucketLabel(bucket);
}

export function opsDayBucketBadgeVariant(
  bucket: OpsDayRowBucket,
): "warning" | "neutral" | "info" | "success" {
  switch (bucket) {
    case "overdue":
      return "warning";
    case "departing":
      return "neutral";
    case "in_progress":
      return "info";
    case "arrived":
      return "success";
    default:
      return "neutral";
  }
}

/** Hora de la fila; con fecha si el viaje llegó otro día y se cerró hoy. */
export function formatOpsDayHour(
  iso: string | null,
  bucket: OpsDayRowBucket,
  todayCdmx: string,
): string {
  const time = formatTime(iso);
  const day = toMexicoDayKey(iso);
  return bucket === "arrived" && day != null && day !== todayCdmx
    ? `${formatDayMonth(iso)}, ${time}`
    : time;
}

/** Sin el origen (API anterior) se toma como registrada. */
function isArrivalRegistered({ actualArrivalSource }: TripOpsDayItem): boolean {
  return (
    actualArrivalSource === undefined || actualArrivalSource === "registered"
  );
}

function resolveArrivedHour(item: TripOpsDayItem): {
  iso: string | null;
  hint: string | null;
} {
  const { actualArrival, actualArrivalSource, scheduledArrival } = item;
  if (isArrivalRegistered(item)) {
    return { iso: actualArrival ?? scheduledArrival, hint: "llegó" };
  }
  switch (actualArrivalSource) {
    case "trip_close":
      return { iso: actualArrival, hint: stopTimesCopy.tripClose.arrival };
    case "calculated_at_close":
      return {
        iso: actualArrival,
        hint: stopTimesCopy.calculatedAtClose.arrival,
      };
    case "unconfirmed":
      // La hora que llega es la del cierre, no la del conductor.
      return { iso: null, hint: stopTimesCopy.unconfirmed("arrival") };
    default:
      return { iso: null, hint: null };
  }
}

/** ISO principal a mostrar en columna Hora + hint de rol. */
export function resolveOpsDayHour(
  item: TripOpsDayItem,
  bucket: OpsDayRowBucket,
): { iso: string | null; hint: string | null } {
  const delaySub = formatOpsDayDelaySubtext(item.delayKind, item.delayMs);
  if (bucket === "overdue") {
    if (item.delayKind === "departure") {
      return { iso: item.scheduledDeparture, hint: delaySub };
    }
    return { iso: item.scheduledArrival, hint: delaySub };
  }
  if (bucket === "departing") {
    return { iso: item.scheduledDeparture, hint: "salida" };
  }
  if (bucket === "in_progress") {
    return { iso: item.scheduledArrival, hint: "llegada estimada" };
  }
  if (bucket === "arrived") {
    return resolveArrivedHour(item);
  }
  return { iso: item.scheduledDeparture, hint: null };
}
