import type {
  LostAppointment,
  StopAppointment,
} from "@features/trips/domain";
import { formatDayMonth, localInputToUtcIso } from "@shared/utils/dateUtils";

import { appointmentCopy as copy } from "../copy/tripDetail/appointmentCopy";
import { formatStopClock } from "./stopTimeDisplay";

/** Valores del formulario: hora local de México, `YYYY-MM-DDTHH:mm[:ss]`. */
export type AppointmentFormValues = {
  appointmentFrom?: string | null;
  appointmentTo?: string | null;
};

function localInputToDate(value: string | null | undefined): Date | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const date = new Date(localInputToUtcIso(trimmed));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function appointmentFromFormValues(
  values: AppointmentFormValues,
): StopAppointment | null {
  const from = localInputToDate(values.appointmentFrom);
  return from ? { from, to: localInputToDate(values.appointmentTo) } : null;
}

/** Los valores del formulario con la forma de una parada guardada. */
export function appointmentFieldsFromFormValues(values: AppointmentFormValues) {
  const appointment = appointmentFromFormValues(values);
  return {
    appointmentFrom: appointment?.from ?? null,
    appointmentTo: appointment?.to ?? null,
  };
}

/** «12 ene, 11:00 a 12:00»; si cruza de día, la fecha va en ambos lados. */
export function formatAppointment({ from, to }: StopAppointment): string {
  const start = `${formatDayMonth(from.toISOString())}, ${formatStopClock(from)}`;
  return to ? copy.range(start, formatStopClock(to, from)) : start;
}

/** «11:00 a 12:00»; con fecha si cruza de día o no es el día de referencia. */
export function formatAppointmentHours(
  appointment: StopAppointment,
  reference?: Date | null,
): string {
  const { from, to } = appointment;
  const start = formatStopClock(from, reference);
  if (!to) return start;
  const end = formatStopClock(to, from);
  // Cruza de día: con una sola fecha no se sabría cuál es la de inicio.
  return end.includes(",") ? formatAppointment(appointment) : copy.range(start, end);
}

export function lostAppointmentLabel({
  stopName,
  appointment,
}: LostAppointment): string {
  return copy.lost(stopName, formatAppointmentHours(appointment));
}

/** «A» debe ser posterior a «De». Las dos vienen con el mismo formato local. */
export function isAppointmentToInvalid(values: AppointmentFormValues): boolean {
  const { appointmentFrom, appointmentTo } = values;
  return Boolean(
    appointmentFrom && appointmentTo && appointmentTo <= appointmentFrom,
  );
}
