/**
 * Horas de llegada y salida de una parada (ADR-0117).
 *
 * - «Real»: solo la hora registrada (`actualArrival` / `actualDeparture`).
 * - «Presencia»: hora real o una que mandó el conductor y sigue por revisar.
 *
 * El origen de cada hora, sus límites y sus permisos los decide la API. Si no
 * manda `times`, la pantalla se comporta como antes.
 */
import type { TripStop } from "./entities";

export type StopTimeKind = "arrival" | "departure";

export type StopTimeSource =
  | "registered"
  | "calculated_at_close"
  | "trip_close";

export type StopTimeReportStatus = "pending" | "unconfirmed" | "repeated";

export type StopTimeConflictReason =
  | "future"
  | "before_previous"
  | "before_own_arrival"
  | "after_own_departure"
  | "after_next"
  | "destination_too_close";

/** Otra hora del viaje: límite o choque. */
export interface StopTimeRef {
  readonly stopId: string | null;
  readonly stopName: string | null;
  readonly kind: StopTimeKind;
}

export interface StopTimeConflict {
  /** Vacío si la hora ya estaba registrada o hay otra por revisar. */
  readonly reason: StopTimeConflictReason | null;
  readonly stopId: string | null;
  readonly stopName: string | null;
  readonly kind: StopTimeKind | null;
  readonly at: Date | null;
}

export interface StopTimeCorrection {
  readonly allowed: boolean;
  readonly blockedReason: "stamping" | null;
  readonly cartaPorteNotice: boolean;
  readonly minAt: Date | null;
  readonly minFrom: StopTimeRef | null;
  /** `null`: el límite es la hora actual. */
  readonly maxAt: Date | null;
  readonly maxFrom: StopTimeRef | null;
}

export interface StopTimeReport {
  /** El cliente recibe solo el estado. */
  readonly id: string | null;
  readonly status: StopTimeReportStatus;
  readonly reportedAt: Date | null;
  readonly reportedByName: string | null;
  readonly canResolve: boolean;
  readonly canAccept: boolean;
  readonly conflict: StopTimeConflict | null;
  readonly correction: StopTimeCorrection | null;
}

export interface StopTime {
  readonly at: Date | null;
  readonly source: StopTimeSource | null;
  readonly eventId: string | null;
  readonly registeredByName: string | null;
  /** `null`: no se ofrece corregir. */
  readonly correction: StopTimeCorrection | null;
  readonly report: StopTimeReport | null;
}

export interface StopTimes {
  readonly arrival: StopTime;
  readonly departure: StopTime;
}

export interface CorrectStopTimeInput {
  kind: StopTimeKind;
  correctedAt: string;
  reason: string;
  /** La hora que veía la persona. */
  expectedAt: string;
  /** Solo al corregir una hora por revisar. */
  reportId: string | null;
}

export type ResolveStopTimeReportAction = "accept" | "keep";

type StopWithTimes = Pick<TripStop, "actualArrival" | "actualDeparture"> & {
  readonly times?: StopTimes | null;
};

/** Ocurrió, pero la respuesta no trae la hora (cliente). Solo se usa como señal. */
const PRESENT_WITHOUT_TIME = new Date(0);

/** La hora que mandó el conductor sigue sin resolverse, con el viaje abierto o cerrado. */
function isUnresolved(report: StopTimeReport | null | undefined): boolean {
  return report?.status === "pending" || report?.status === "unconfirmed";
}

/**
 * Presencia de llegada o salida. No es una hora para mostrar: dice si la parada
 * ya avanzó. Para mostrar, usar `stop.times`.
 */
export function stopTimePresence(
  stop: StopWithTimes,
  kind: StopTimeKind,
): Date | null {
  const actual =
    (kind === "arrival" ? stop.actualArrival : stop.actualDeparture) ?? null;
  if (actual) return actual;
  const report = stop.times?.[kind].report;
  if (!isUnresolved(report)) return null;
  return report?.reportedAt ?? PRESENT_WITHOUT_TIME;
}

export function hasStopArrived(stop: StopWithTimes): boolean {
  return stopTimePresence(stop, "arrival") !== null;
}

export function hasStopDeparted(stop: StopWithTimes): boolean {
  return stopTimePresence(stop, "departure") !== null;
}

/** La API ya manda el origen de cada hora: sin respaldos por la hora del viaje. */
export function stopsReportTimes(
  stops: readonly StopWithTimes[] | null | undefined,
): boolean {
  return (stops ?? []).some((stop) => stop.times != null);
}

export type PendingStopTime<S extends StopWithTimes = TripStop> = {
  stop: S;
  kind: StopTimeKind;
};

/** Horas por revisar del viaje, en el orden recibido. */
export function listPendingStopTimes<S extends StopWithTimes>(
  stops: readonly S[],
): PendingStopTime<S>[] {
  return stops.flatMap((stop) =>
    (["arrival", "departure"] as const)
      .filter((kind) => stop.times?.[kind].report?.status === "pending")
      .map((kind) => ({ stop, kind })),
  );
}
