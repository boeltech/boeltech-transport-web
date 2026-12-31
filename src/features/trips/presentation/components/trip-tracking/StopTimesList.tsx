import {
  Calculator,
  CircleHelp,
  Flag,
  Info,
  type LucideIcon,
} from "lucide-react";

import type {
  StopTime,
  StopTimeKind,
  TripStop,
} from "@features/trips/domain";

import { cn } from "@shared/lib/utils/cn";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import {
  describeStopTimeConflict,
  formatStopClock,
  resolveStopTimeDisplay,
  stopPlaceName,
  type StopTimeState,
} from "../../helpers/stopTimeDisplay";
import { StopPunctualityLine } from "../trip-appointment/StopAppointmentText";
import { StopTimeLink } from "./StopTimeLink";
import { StopTimeUnderReviewNotice } from "./StopTimeNotice";

const KINDS: readonly StopTimeKind[] = ["arrival", "departure"];

const MUTED_STATES: Partial<
  Record<
    StopTimeState,
    { icon: LucideIcon; label: (kind: StopTimeKind, clock: string) => string }
  >
> = {
  calculated: {
    icon: Calculator,
    label: (kind, clock) => `${copy.calculatedAtClose[kind]} ${clock}`,
  },
  trip_close: {
    icon: Flag,
    label: (kind, clock) => `${copy.tripClose[kind]} ${clock}`,
  },
  unconfirmed: {
    icon: CircleHelp,
    label: (kind, clock) => `${copy.unconfirmed(kind)}: ${clock}`,
  },
};

export type StopTimesViewer = "office" | "operator" | "driver" | "client";

export type StopTimesListProps = {
  stop: TripStop;
  /** Hora prevista, para lo que aún no ocurre. */
  estimated?: Partial<Record<StopTimeKind, Date | null>>;
  /** La salida prevista del origen es la programada del viaje. */
  usesScheduledDeparture?: boolean;
  viewer?: StopTimesViewer;
  onCorrect?: (stopId: string, kind: StopTimeKind) => void;
  onReview?: (stopId: string, kind: StopTimeKind, reportId: string) => void;
};

/**
 * Horas de una parada según su origen. Quién puede corregir o resolver lo
 * decide la API: aquí solo se muestra el enlace cuando viene permitido.
 */
export function StopTimesList({
  stop,
  estimated,
  usesScheduledDeparture = false,
  viewer = "office",
  onCorrect,
  onReview,
}: StopTimesListProps) {
  const { times } = stop;
  if (!times) return null;

  const place = stopPlaceName(stop);
  const scheduleDay = estimated?.arrival ?? estimated?.departure;
  // Referencia del día: una hora de otro día se muestra con fecha.
  const reference =
    times.arrival.at ??
    times.arrival.report?.reportedAt ??
    times.departure.at ??
    times.departure.report?.reportedAt ??
    null;

  const renderReviewLink = (kind: StopTimeKind, time: StopTime) => {
    const { report } = time;
    const reportId = report?.id;
    // Repetida: mientras se timbra no se puede resolver, y la hoja lo explica.
    const waitsStamping =
      viewer === "office" &&
      report?.status === "repeated" &&
      time.correction?.blockedReason === "stamping";
    if (
      !onReview ||
      !reportId ||
      !(report.canResolve || report.correction || waitsStamping)
    ) {
      return null;
    }
    return (
      <>
        <span aria-hidden className="hidden sm:inline">
          {" · "}
        </span>
        <StopTimeLink
          label={copy.reviewLinkLabel(kind, place)}
          onClick={() => onReview(stop.id, kind, reportId)}
          className="flex"
        >
          {copy.action.review}
        </StopTimeLink>
      </>
    );
  };

  const renderTime = (kind: StopTimeKind) => {
    const time = times[kind];
    const display = resolveStopTimeDisplay(stop, kind);
    if (!display) return null;
    const { state, at } = display;

    if (state === "none") {
      const plan = estimated?.[kind];
      return plan ? (
        <p className="text-xs tabular-nums text-muted-foreground">
          {kind === "departure" && usesScheduledDeparture
            ? copy.scheduledDeparture
            : copy.estimated(kind)}{" "}
          {formatStopClock(plan, scheduleDay)}
        </p>
      ) : null;
    }
    if (state === "awaiting" || !at) {
      return (
        <p className="text-xs text-muted-foreground">{copy.awaiting(kind)}</p>
      );
    }
    if (state === "under_review") {
      const detail =
        viewer === "driver"
          ? null
          : describeStopTimeConflict(time.report?.conflict ?? null, at);
      return (
        <div className="space-y-1">
          <StopTimeUnderReviewNotice
            kind={kind}
            reportedAt={at}
            detail={detail}
            action={renderReviewLink(kind, time)}
            className="relative z-[1] -ml-11 sm:ml-0"
          />
          {viewer === "operator" ? (
            <p className="text-xs text-muted-foreground">{copy.askOffice}</p>
          ) : null}
        </div>
      );
    }

    const clock = formatStopClock(at, reference);
    const muted = MUTED_STATES[state];
    if (muted) {
      const Icon = muted.icon;
      return (
        <p className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {muted.label(kind, clock)}
        </p>
      );
    }
    return (
      <p className="flex items-center justify-between gap-2 text-sm tabular-nums text-foreground sm:justify-start">
        <span>
          {copy.registered[kind]}{" "}
          <span className="font-semibold">{clock}</span>
        </span>
        {time.correction && onCorrect ? (
          <StopTimeLink
            label={copy.correctLinkLabel(kind, place)}
            onClick={() => onCorrect(stop.id, kind)}
          >
            {copy.action.correct}
          </StopTimeLink>
        ) : null}
      </p>
    );
  };

  const renderRepeated = (kind: StopTimeKind) => {
    const time = times[kind];
    const reportedAt = time.report?.reportedAt;
    if (time.report?.status !== "repeated" || !reportedAt || !time.at) {
      return null;
    }
    return (
      <div
        className={cn(
          "relative z-[1] -ml-11 flex gap-1.5 text-xs text-muted-foreground sm:ml-0",
          // En celular la línea entre paradas termina aquí: se tapa hasta el
          // final de la fila, que la recorta, con el mismo fondo de la fila.
          "max-sm:before:absolute max-sm:before:left-0 max-sm:before:top-0 max-sm:before:-z-[1] max-sm:before:h-screen max-sm:before:w-8 max-sm:before:bg-card max-sm:before:content-['']",
          "max-sm:before:bg-[image:linear-gradient(var(--stop-row-tint,transparent),var(--stop-row-tint,transparent))]",
        )}
        data-stop-time-repeated=""
      >
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <div className="min-w-0">
          <span className="tabular-nums">
            {copy.repeated(
              formatStopClock(reportedAt, time.at),
              formatStopClock(time.at, reportedAt),
            )}
          </span>
          {renderReviewLink(kind, time)}
        </div>
      </div>
    );
  };

  const punctuality = <StopPunctualityLine punctuality={stop.punctuality} />;
  // La puntualidad va antes del aviso que la explica.
  const firstUnderReview = KINDS.find(
    (kind) => resolveStopTimeDisplay(stop, kind)?.state === "under_review",
  );

  return (
    <div
      className="space-y-1.5 focus:outline-none"
      data-stop-times={stop.id}
      tabIndex={-1}
    >
      {KINDS.map((kind) => (
        <div key={kind} className="space-y-1.5 empty:hidden">
          {kind === firstUnderReview ? punctuality : null}
          {renderTime(kind)}
        </div>
      ))}
      {firstUnderReview ? null : punctuality}
      {KINDS.map((kind) => (
        <div key={kind} className="empty:hidden">
          {renderRepeated(kind)}
        </div>
      ))}
    </div>
  );
}
