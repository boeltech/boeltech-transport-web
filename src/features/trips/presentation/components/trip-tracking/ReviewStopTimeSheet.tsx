import { useState } from "react";
import { CheckCircle2, Info, Loader2 } from "lucide-react";

import { useResolveStopTimeReport } from "@features/trips/application";
import type {
  ResolveStopTimeReportAction,
  StopTimeKind,
  TripStop,
} from "@features/trips/domain";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import {
  describeStopTimeConflict,
  formatStopClock,
  stopPlaceName,
} from "../../helpers/stopTimeDisplay";
import { StopTimeCartaPorteNotice } from "./StopTimeCartaPorteNotice";
import { StopTimeUnderReviewNotice } from "./StopTimeNotice";
import {
  STOP_TIME_SHEET_BUTTON_CLASS,
  STOP_TIME_SHEET_CONTENT_CLASS,
  STOP_TIME_SHEET_HEADER_CLASS,
  STOP_TIME_STAMPING_ID,
} from "./stopTimeSheetLayout";
import { StopTimeSheetFooter } from "./StopTimeSheetFooter";
import { TRACKING_SHEET_BODY_CLASS } from "./trackingSheetLayout";
import type {
  CorrectStopTimeTarget,
  ReviewStopTimeTarget,
  StopTimeTarget,
} from "./useStopTimeSheets";

type TimeRow = {
  key: string;
  at: Date;
  kind: StopTimeKind;
  place: string;
  author: string | null;
  /** Sin destino, el renglón solo informa. */
  target?: CorrectStopTimeTarget;
};

/** La hora con la que choca o, si ya no choca, la anterior que la limita. */
function resolveOtherRow(
  stops: readonly TripStop[],
  target: StopTimeTarget,
): TimeRow | null {
  const report = stops.find((stop) => stop.id === target.stopId)?.times?.[
    target.kind
  ].report;
  const ref = report?.conflict ?? report?.correction?.minFrom;
  const at = report?.conflict ? report.conflict.at : report?.correction?.minAt;
  if (!ref?.kind || !at) return null;

  const stop = stops.find((candidate) => candidate.id === ref.stopId);
  const time = stop?.times?.[ref.kind];
  const place = stop
    ? stopPlaceName(stop)
    : (ref.stopName?.trim() ?? copy.thisStop);
  return {
    key: "other",
    at: time?.at ?? at,
    kind: ref.kind,
    place,
    author: time?.registeredByName ?? null,
    ...(stop && time?.correction
      ? { target: { stopId: stop.id, kind: ref.kind } }
      : {}),
  };
}

export type ReviewStopTimeSheetProps = {
  tripId: string;
  stops: readonly TripStop[];
  target: ReviewStopTimeTarget;
  onCorrect: (target: CorrectStopTimeTarget) => void;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** «Revisar hora»: choca (3A), ya no choca (3B) o llegó repetida (3C). */
export function ReviewStopTimeSheet({
  tripId,
  stops,
  target,
  onCorrect,
  onClose,
  onCloseAutoFocus,
}: ReviewStopTimeSheetProps) {
  const { toast } = useToast();
  const mutation = useResolveStopTimeReport(tripId);
  const [saving, setSaving] = useState(false);

  const stopIndex = stops.findIndex((stop) => stop.id === target.stopId);
  const stop = stops[stopIndex];
  const time = stop?.times?.[target.kind];
  const [opened] = useState(time);
  // Mientras se guarda, el refresco ya no trae el reporte: se mantiene lo visto.
  const shown = saving ? (time?.report ? time : opened) : time;
  const report = shown?.report;
  const isRepeated = report?.status === "repeated";
  if (
    !stop ||
    !shown ||
    !report?.reportedAt ||
    report.id !== target.reportId ||
    (report.status !== "pending" && !isRepeated)
  ) {
    return null;
  }

  const place = stopPlaceName(stop);
  const { reportedAt, conflict, correction } = report;
  const stamping =
    (isRepeated ? shown.correction : correction)?.blockedReason === "stamping";

  // Timbrando, la API niega `can_accept`: «Usar» se muestra deshabilitado y explicado.
  const showsUse = report.canAccept || (stamping && !isRepeated && !conflict);
  const blockedBy = stamping ? STOP_TIME_STAMPING_ID : undefined;

  const handleResolve = async (action: ResolveStopTimeReportAction) => {
    setSaving(true);
    try {
      const { message } = await mutation.mutateAsync({
        stopId: target.stopId,
        reportId: target.reportId,
        action,
      });
      toast({
        title:
          message ??
          (action === "accept"
            ? copy.toast.timeRegistered
            : copy.toast.timeKept),
        variant: "success",
      });
      onClose();
    } catch (error) {
      setSaving(false);
      toast({
        title: copy.toast.saveFailed,
        description: getErrorMessage(error),
        variant: "error",
      });
    }
  };

  const reportedRow: TimeRow = {
    key: "reported",
    at: reportedAt,
    kind: target.kind,
    place,
    author: copy.sentByDriver,
    ...(!isRepeated && correction ? { target } : {}),
  };
  const otherRow: TimeRow | null = isRepeated
    ? shown.at
      ? {
          key: "registered",
          at: shown.at,
          kind: target.kind,
          place,
          author: shown.registeredByName,
        }
      : null
    : resolveOtherRow(stops, target);
  const rows = [otherRow, reportedRow];

  const cancelButton = (
    <Button
      variant="outline"
      className={STOP_TIME_SHEET_BUTTON_CLASS}
      onClick={onClose}
      disabled={saving}
    >
      {copy.action.cancel}
    </Button>
  );

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <SheetContent
        className={STOP_TIME_SHEET_CONTENT_CLASS}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className={STOP_TIME_SHEET_HEADER_CLASS}>
          <SheetDescription className="text-xs">
            {copy.stopEyebrow(place, stopIndex + 1, stops.length)}
          </SheetDescription>
          <SheetTitle>{copy.reviewTitle}</SheetTitle>
        </SheetHeader>

        <div className={TRACKING_SHEET_BODY_CLASS}>
          {isRepeated ? (
            <p className="flex gap-2 text-sm text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                {`${copy.repeated(
                  formatStopClock(reportedAt, shown.at),
                  shown.at ? formatStopClock(shown.at, reportedAt) : "",
                )}.`}
              </span>
            </p>
          ) : showsUse ? (
            <p className="flex items-center gap-2 text-sm" role="status">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-success"
                aria-hidden
              />
              {copy.noLongerConflicts}
            </p>
          ) : (
            <StopTimeUnderReviewNotice
              kind={target.kind}
              reportedAt={reportedAt}
              detail={describeStopTimeConflict(conflict, reportedAt)}
              className="text-sm"
            />
          )}

          <ul className="divide-y rounded-md border">
            {rows.map((row) =>
              row ? (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-3 px-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="shrink-0 text-base font-semibold tabular-nums">
                      {formatStopClock(row.at, reportedAt)}
                    </span>
                    <div className="min-w-0 text-sm">
                      <p>{copy.timeAtTitle(row.kind, row.place)}</p>
                      {row.author ? (
                        <p className="text-xs text-muted-foreground">
                          {row.author}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {row.target ? (
                    <Button
                      variant="outline"
                      className="h-11 shrink-0 sm:h-8 sm:px-3 sm:text-xs"
                      aria-label={copy.correctLinkLabel(row.kind, row.place)}
                      disabled={saving}
                      onClick={() => row.target && onCorrect(row.target)}
                    >
                      {copy.action.correct}
                    </Button>
                  ) : null}
                </li>
              ) : null,
            )}
          </ul>

          {!stamping && report.canAccept && correction?.cartaPorteNotice ? (
            <StopTimeCartaPorteNotice />
          ) : null}
        </div>

        <StopTimeSheetFooter stamping={stamping}>
          {isRepeated && shown.at ? (
            <>
              <Button
                variant="outline"
                className={STOP_TIME_SHEET_BUTTON_CLASS}
                disabled={saving || !report.canResolve}
                aria-describedby={blockedBy}
                onClick={() => void handleResolve("keep")}
              >
                {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {copy.action.keep(formatStopClock(shown.at, reportedAt))}
              </Button>
              {shown.correction ? (
                <Button
                  variant="outline"
                  className={STOP_TIME_SHEET_BUTTON_CLASS}
                  disabled={saving}
                  onClick={() =>
                    onCorrect({ stopId: target.stopId, kind: target.kind })
                  }
                >
                  {copy.action.correct}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {cancelButton}
              {showsUse ? (
                <Button
                  className={STOP_TIME_SHEET_BUTTON_CLASS}
                  disabled={saving || !report.canResolve || !report.canAccept}
                  aria-describedby={blockedBy}
                  onClick={() => void handleResolve("accept")}
                >
                  {saving ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : null}
                  {copy.action.use(formatStopClock(reportedAt))}
                </Button>
              ) : null}
            </>
          )}
        </StopTimeSheetFooter>
      </SheetContent>
    </Sheet>
  );
}
