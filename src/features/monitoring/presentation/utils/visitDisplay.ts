import type {
  GeofenceVisit,
  GeofenceVisitMoment,
  GeofenceVisitPlace,
} from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import {
  formatClock,
  formatClockTime,
  formatShortDate,
  formatShortDateTime,
  isSameDay,
} from "./formatClockTime";
import { formatRelativeTime } from "./formatRelativeTime";

const copy = monitoringCopy.visits;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;

export interface VisitMomentText {
  /** «12 ene, 11:30» o «12 ene, aprox. 11:30». */
  readonly time: string;
  /** «entre 11:05 y 11:30»; solo si es aproximada. */
  readonly range: string | null;
}

export type VisitExitText =
  | ({ readonly kind: "time" } & VisitMomentText)
  | { readonly kind: "inside" | "noData" };

export interface VisitNote {
  readonly text: string;
  /** Hay duda de lo que pasó: lleva ícono. */
  readonly isDoubt: boolean;
}

export interface VisitText {
  /** `null`: sin dato. */
  readonly entry: VisitMomentText | null;
  readonly exit: VisitExitText;
  /** `null`: sin dato. */
  readonly duration: string | null;
  readonly notes: readonly VisitNote[];
}

export function visitPlaceName(place: GeofenceVisitPlace): string {
  return place.deleted ? `${place.name} ${copy.deleted}` : place.name;
}

/** Una fecha o una hora no se parte en dos renglones. */
function keepTogether(text: string): string {
  return text.replaceAll(" ", "\u00a0");
}

function sameDay(a: string, b: string): boolean {
  return isSameDay(a, Date.parse(b));
}

function describeMoment(moment: GeofenceVisitMoment): VisitMomentText {
  if (!moment.approximate) {
    return { time: formatShortDateTime(moment.at), range: null };
  }
  const { at, notBefore } = moment;
  let range: string | null = null;
  if (notBefore) {
    // De un día a otro, dos horas solas se leerían como del mismo día.
    const format = sameDay(notBefore, at) ? formatClock : formatShortDateTime;
    range = copy.range(
      keepTogether(format(notBefore)),
      keepTogether(format(at)),
    );
  }
  return {
    time: `${formatShortDate(at)}, ${copy.approximate(formatClock(at))}`,
    range,
  };
}

/** «35 min», «4 h 10 min»; desde un día completo, «9 días 6 h». */
export function formatVisitDuration(minutes: number): string {
  if (minutes >= DAY_MIN) {
    const hours = Math.floor((minutes % DAY_MIN) / HOUR_MIN);
    const days = copy.duration.days(Math.floor(minutes / DAY_MIN));
    return hours > 0 ? `${days}\u00a0${copy.duration.hours(hours)}` : days;
  }
  if (minutes < HOUR_MIN) return copy.duration.minutes(minutes);
  const hours = copy.duration.hours(Math.floor(minutes / HOUR_MIN));
  const rest = minutes % HOUR_MIN;
  return rest > 0 ? `${hours}\u00a0${copy.duration.minutes(rest)}` : hours;
}

function describeDuration(visit: GeofenceVisit): string | null {
  if (visit.durationMin == null) return null;
  const value = formatVisitDuration(visit.durationMin);
  const time = visit.durationApproximate ? copy.approximate(value) : value;
  return visit.status === "exited"
    ? time
    : `${time}, ${copy.duration.untilLastData}`;
}

function describeExit({ status, exit }: GeofenceVisit): VisitExitText {
  if (status === "inside") return { kind: "inside" };
  if (status === "exited" && exit) {
    return { kind: "time", ...describeMoment(exit) };
  }
  return { kind: "noData" };
}

function closedWhen({ closedAt, entry }: GeofenceVisit): string {
  // Con la fecha de entrada a la vista basta la hora; si cerró otro día, se dice cuál.
  return closedAt && entry && sameDay(entry.at, closedAt)
    ? copy.notes.atTime(formatClock(closedAt))
    : copy.notes.onDate(formatShortDateTime(closedAt));
}

function describeNotes(visit: GeofenceVisit, nowMs: number): VisitNote[] {
  const notes: VisitNote[] = [];
  if (visit.status === "no_recent_data") {
    const age = formatRelativeTime(visit.lastInsideAt, nowMs).toLowerCase();
    notes.push({ text: copy.notes.noRecentData(keepTogether(age)), isDoubt: true });
  }
  if (visit.status === "exit_unconfirmed") {
    notes.push({ text: copy.notes.exitUnconfirmed, isDoubt: true });
  }
  if (visit.status === "closed" && visit.closeReason) {
    notes.push({
      text: copy.notes.closed[visit.closeReason](
        keepTogether(closedWhen(visit)),
      ),
      isDoubt: false,
    });
  }
  if (!visit.entry) {
    notes.push({ text: copy.notes.alreadyInside, isDoubt: false });
  }
  if (visit.hasGap) notes.push({ text: copy.notes.gap, isDoubt: true });
  if (visit.isCorrected) {
    notes.push({ text: copy.notes.corrected, isDoubt: false });
  }
  return notes;
}

/** Textos de una visita para la tabla y la tarjeta. */
export function describeVisit(visit: GeofenceVisit, nowMs: number): VisitText {
  return {
    entry: visit.entry ? describeMoment(visit.entry) : null,
    exit: describeExit(visit),
    duration: describeDuration(visit),
    notes: describeNotes(visit, nowMs),
  };
}

/** «10:05» si es del día de referencia; si no, «10 ene, 08:30». */
function shortMoment(moment: GeofenceVisitMoment, referenceMs: number): string {
  if (!moment.approximate) return formatClockTime(moment.at, referenceMs);
  const clock = copy.approximate(formatClock(moment.at));
  return isSameDay(moment.at, referenceMs)
    ? clock
    : `${formatShortDate(moment.at)}, ${clock}`;
}

/** «entró 07:40 · salió 09:15», sin la unidad. */
export function describeRecentVisit(
  visit: GeofenceVisit,
  nowMs: number,
): string {
  const recent = copy.recent;
  const { entry, exit, status } = visit;
  const parts = [
    entry ? recent.entered(shortMoment(entry, nowMs)) : recent.noData,
  ];
  if (status === "inside") {
    parts.push(recent.inside);
  } else if (status === "exited" && exit) {
    // La salida lleva fecha solo si no fue el mismo día que la entrada.
    const referenceMs = entry ? Date.parse(entry.at) : nowMs;
    parts.push(recent.exited(shortMoment(exit, referenceMs)));
  } else if (entry) {
    parts.push(recent.noData);
  }
  if (visit.hasGap) parts.push(recent.gap);
  return parts.join(" · ");
}
