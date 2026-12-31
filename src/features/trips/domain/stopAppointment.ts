/**
 * Cita del cliente: hora pactada en una parada. Es opcional, no se mezcla con la
 * llegada estimada y no pasa por el motor de edición del viaje.
 */
import type { TripStop } from "./entities";

/** Lo decide la API; la web solo elige el texto. */
export type StopPunctualityStatus =
  | "upcoming"
  | "overdue"
  | "on_time"
  | "late"
  | "under_review"
  | "no_arrival";

export interface StopPunctuality {
  readonly status: StopPunctualityStatus;
  /** Solo en `late`. */
  readonly lateMinutes: number | null;
  readonly dueAt: Date | null;
}

/** Ventana pactada. Sin «De» no hay cita. */
export interface StopAppointment {
  readonly from: Date;
  readonly to: Date | null;
}

export interface SetStopAppointmentInput {
  /** ISO con zona; `null` quita la cita. */
  appointmentFrom: string | null;
  appointmentTo: string | null;
  /** Obligatorio desde programado. */
  reason?: string;
}

export interface LostAppointment {
  readonly stopName: string;
  readonly appointment: StopAppointment;
}

type StopWithAppointment = Pick<TripStop, "appointmentFrom" | "appointmentTo">;

export function getStopAppointment(
  stop: StopWithAppointment | null | undefined,
): StopAppointment | null {
  if (!stop?.appointmentFrom) return null;
  return { from: stop.appointmentFrom, to: stop.appointmentTo ?? null };
}

export function isSameAppointment(
  a: StopAppointment,
  b: StopAppointment,
): boolean {
  return (
    a.from.getTime() === b.from.getTime() &&
    (a.to?.getTime() ?? null) === (b.to?.getTime() ?? null)
  );
}

/** La API no manda las claves a quien no debe ver la cita (ni una API anterior). */
export function stopsReportAppointments(
  stops: readonly StopWithAppointment[],
): boolean {
  return stops.some((stop) => stop.appointmentFrom !== undefined);
}

/** Una parada vence antes de que empiece la cita de otra anterior en la ruta. */
export function isStopOrderAgainstAppointments(
  appointments: readonly (StopAppointment | null)[],
): boolean {
  let latestStart = Number.NEGATIVE_INFINITY;
  for (const appointment of appointments) {
    if (!appointment) continue;
    const due = (appointment.to ?? appointment.from).getTime();
    if (due < latestStart) return true;
    latestStart = Math.max(latestStart, appointment.from.getTime());
  }
  return false;
}

const TRIP_APPOINTMENTS_WOULD_BE_LOST = "TRIP_APPOINTMENTS_WOULD_BE_LOST";
export const TRIP_CLONE_APPOINTMENTS_NOT_COPIED =
  "TRIP_CLONE_APPOINTMENTS_NOT_COPIED";

function readErrorCode(error: unknown): string | null {
  if (error == null || typeof error !== "object" || !("code" in error)) {
    return null;
  }
  return String((error as { code?: unknown }).code);
}

export function isAppointmentsWouldBeLostError(error: unknown): boolean {
  return readErrorCode(error) === TRIP_APPOINTMENTS_WOULD_BE_LOST;
}

function toValidDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Citas que la API dice que se perderían, en el orden de la ruta. */
export function readLostAppointments(error: unknown): LostAppointment[] {
  if (!isAppointmentsWouldBeLostError(error)) return [];
  const details = (error as { details?: unknown }).details;
  if (details == null || typeof details !== "object") return [];
  const record = details as Record<string, unknown>;
  const rows = record.lost_appointments ?? record.lostAppointments;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row: Record<string, unknown>) => {
    const from = toValidDate(row?.appointment_from);
    if (!from) return [];
    return [
      {
        stopName: typeof row.stop_name === "string" ? row.stop_name : "",
        appointment: { from, to: toValidDate(row.appointment_to) },
      },
    ];
  });
}
