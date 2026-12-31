import { AlertTriangle, Calendar, Check, Clock } from "lucide-react";

import type { StopPunctuality, TripStop } from "@features/trips/domain";
import { getStopAppointment } from "@features/trips/domain";
import { cn } from "@shared/lib/utils/cn";

import { appointmentCopy as copy } from "../../copy/tripDetail/appointmentCopy";
import {
  formatAppointment,
  formatAppointmentHours,
} from "../../helpers/stopAppointmentDisplay";
import { formatStopClock } from "../../helpers/stopTimeDisplay";

const ROW_CLASS = "flex items-start gap-1.5 text-xs";
const ICON_CLASS = "mt-0.5 h-3.5 w-3.5 shrink-0";

type StopWithAppointment = Pick<
  TripStop,
  "appointmentFrom" | "appointmentTo" | "punctuality"
>;

/** «Cita: 12 ene, 11:00 a 12:00». Sin cita no pinta nada. */
export function StopAppointmentLine({
  stop,
  className,
  emphasizeLabel = false,
}: {
  stop: StopWithAppointment;
  className?: string;
  /** En Ruta pesa igual que «Llegada estimada», su vecina. */
  emphasizeLabel?: boolean;
}) {
  const appointment = getStopAppointment(stop);
  if (!appointment) return null;
  return (
    <p
      className={cn(ROW_CLASS, "tabular-nums text-muted-foreground", className)}
      data-testid="stop-appointment-line"
    >
      <Calendar className={ICON_CLASS} aria-hidden />
      <span>
        <span className={cn(emphasizeLabel && "font-medium text-foreground")}>
          {copy.label}
        </span>{" "}
        {formatAppointment(appointment)}
      </span>
    </p>
  );
}

/** Puntualidad ya decidida por la API. Mientras la cita no vence, no dice nada. */
export function StopPunctualityLine({
  punctuality,
  className,
}: {
  punctuality: StopPunctuality | null | undefined;
  className?: string;
}) {
  if (!punctuality) return null;
  switch (punctuality.status) {
    case "on_time":
      return (
        <p className={cn(ROW_CLASS, "text-foreground", className)}>
          <Check className={ICON_CLASS} aria-hidden />
          <span>{copy.punctuality.onTime}</span>
        </p>
      );
    case "late":
      return (
        <p className={cn(ROW_CLASS, "tabular-nums text-foreground", className)}>
          <Clock className={ICON_CLASS} aria-hidden />
          <span>{copy.punctuality.late(punctuality.lateMinutes ?? 1)}</span>
        </p>
      );
    case "overdue":
      return (
        <p className={cn(ROW_CLASS, "text-warning-soft-foreground", className)}>
          <AlertTriangle className={ICON_CLASS} aria-hidden />
          <span>{copy.punctuality.overdue}</span>
        </p>
      );
    case "under_review":
    case "no_arrival":
      return (
        <p className={cn("text-xs text-muted-foreground", className)}>
          {punctuality.status === "under_review"
            ? copy.punctuality.underReview
            : copy.punctuality.noArrival}
        </p>
      );
    default:
      return null;
  }
}

/** «Qué sigue»: la cita de la parada que toca y si ya venció; al llegar, solo la puntualidad. */
export function NextStopAppointment({
  stop,
  now = new Date(),
}: {
  stop: StopWithAppointment | null | undefined;
  now?: Date;
}) {
  const appointment = getStopAppointment(stop);
  const punctuality = stop?.punctuality;
  if (!appointment || !punctuality) return null;
  if (punctuality.status === "on_time" || punctuality.status === "late") {
    return (
      <div className="mt-1" data-testid="next-stop-appointment">
        <StopPunctualityLine punctuality={punctuality} className="text-[13px]" />
      </div>
    );
  }
  if (punctuality.status !== "upcoming" && punctuality.status !== "overdue") {
    return null;
  }
  const hours = formatAppointmentHours(appointment, now);
  const overdue = punctuality.status === "overdue";
  return (
    <div className="mt-1 space-y-1" data-testid="next-stop-appointment">
      <p className={cn(ROW_CLASS, "text-[13px] tabular-nums text-muted-foreground")}>
        <Calendar className={ICON_CLASS} aria-hidden />
        <span>
          {overdue || !punctuality.dueAt || !appointment.to
            ? copy.window(hours)
            : copy.dueWindow(
                hours,
                formatStopClock(punctuality.dueAt, appointment.from),
              )}
        </span>
      </p>
      {overdue ? (
        <StopPunctualityLine
          punctuality={punctuality}
          className="text-[13px] font-medium"
        />
      ) : null}
    </div>
  );
}
