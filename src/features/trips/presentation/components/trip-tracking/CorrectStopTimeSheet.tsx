import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { useCorrectStopTime } from "@features/trips/application";
import type { StopTimeCorrection, TripStop } from "@features/trips/domain";
import {
  getErrorMessage,
  isApiError,
} from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import {
  DateTimeField,
  FieldInlineError,
  getFieldErrorAriaProps,
} from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { localInputToUtcIso, utcIsoToLocalInput } from "@shared/utils/dateUtils";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import {
  describeStopTimeLimit,
  formatStopClock,
  stopPlaceName,
} from "../../helpers/stopTimeDisplay";
import {
  FiscalCorrectionReasonField,
  isFiscalCorrectionReasonValid,
} from "../trip-fiscal/sections/FiscalCorrectionReasonField";
import { StopTimeCartaPorteNotice } from "./StopTimeCartaPorteNotice";
import {
  STOP_TIME_SHEET_BUTTON_CLASS,
  STOP_TIME_SHEET_CONTENT_CLASS,
  STOP_TIME_SHEET_HEADER_CLASS,
  STOP_TIME_STAMPING_ID,
} from "./stopTimeSheetLayout";
import { StopTimeNotice } from "./StopTimeNotice";
import { StopTimeSheetFooter } from "./StopTimeSheetFooter";
import { TRACKING_SHEET_BODY_CLASS } from "./trackingSheetLayout";
import type { CorrectStopTimeTarget } from "./useStopTimeSheets";
import { revealFocusedField, useVisibleSheetArea } from "./useVisibleSheetArea";

const TIME_FIELD_ID = "stop-time-corrected-at";
const REASON_FIELD_ID = "stop-time-reason";

type CurrentTime = {
  at: Date;
  registeredByName: string | null;
  correction: StopTimeCorrection | null;
};

/** La hora a corregir según el último dato; `null` si ya no se puede. */
function resolveCurrentTime(
  stops: readonly TripStop[],
  { stopId, kind, reportId }: CorrectStopTimeTarget,
): CurrentTime | null {
  const time = stops.find((stop) => stop.id === stopId)?.times?.[kind];
  if (!time) return null;
  if (reportId) {
    const { report } = time;
    if (report?.id !== reportId || !report.reportedAt) return null;
    return {
      at: report.reportedAt,
      registeredByName: null,
      correction: report.correction,
    };
  }
  if (!time.at) return null;
  return {
    at: time.at,
    registeredByName: time.registeredByName,
    correction: time.correction,
  };
}

type FormErrors = { time?: string; reason?: string; form?: string };

/** El aviso general va arriba: se muestra al aparecer, aunque la hoja esté desplazada. */
const revealNotice = (node: HTMLElement | null) =>
  node?.scrollIntoView?.({ block: "nearest" });

function resolveSaveErrors(error: unknown): FormErrors {
  if (isApiError(error) && (error.status === 0 || error.status >= 500)) {
    return { form: copy.saveRetry };
  }
  const message = getErrorMessage(error);
  if (isApiError(error) && error.status === 400) {
    if (error.code?.startsWith("TRIP_TIME_")) return { time: message };
    if (/motivo/i.test(message)) return { reason: message };
  }
  return { form: message };
}

export type CorrectStopTimeSheetProps = {
  tripId: string;
  stops: readonly TripStop[];
  target: CorrectStopTimeTarget;
  onClose: () => void;
  onCorrected?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** «Corregir llegada a…»: la hora registrada (2A) o la que sigue por revisar (3G). */
export function CorrectStopTimeSheet({
  tripId,
  stops,
  target,
  onClose,
  onCorrected,
  onCloseAutoFocus,
}: CorrectStopTimeSheetProps) {
  const { toast } = useToast();
  const mutation = useCorrectStopTime(tripId);
  const latest = resolveCurrentTime(stops, target);
  /** Lo que se veía al abrir: si cambia, se avisa sin borrar lo escrito. */
  const [opened] = useState(latest);
  const current = latest ?? opened;
  const [correctedAt, setCorrectedAt] = useState(() =>
    opened ? utcIsoToLocalInput(opened.at.toISOString()) : "",
  );
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const visibleArea = useVisibleSheetArea();
  const visibleHeight = visibleArea?.height;

  // Al abrirse el teclado o salir un error de campo, el campo queda sobre los
  // botones. Un error general no lo mueve: taparía su propio aviso.
  useEffect(() => {
    revealFocusedField(bodyRef.current);
  }, [visibleHeight, errors.time, errors.reason]);

  const stopIndex = stops.findIndex((stop) => stop.id === target.stopId);
  const stop = stops[stopIndex];
  if (!stop || !current) return null;

  const place = stopPlaceName(stop);
  const { correction } = current;
  const changed =
    !saving && latest?.at.getTime() !== opened?.at.getTime();
  const stamping = correction?.blockedReason === "stamping";
  const canSave = Boolean(latest && correction?.allowed);
  const formError = changed ? copy.timeChanged : errors.form;

  const clearError = (field: keyof FormErrors) =>
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );

  const focusFirstError = (next: FormErrors) => {
    const id = next.time ? TIME_FIELD_ID : next.reason ? REASON_FIELD_ID : null;
    if (id) document.getElementById(id)?.focus();
  };

  const handleSave = async () => {
    const next: FormErrors = {
      time: correctedAt.trim() ? undefined : copy.timeRequired,
      reason: isFiscalCorrectionReasonValid(reason)
        ? undefined
        : copy.reasonTooShort,
    };
    if (next.time || next.reason) {
      // El rechazo de la hora sigue vigente mientras no se cambie.
      setErrors((previous) => ({
        time: next.time ?? previous.time,
        reason: next.reason,
      }));
      focusFirstError(next);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const { message } = await mutation.mutateAsync({
        stopId: target.stopId,
        kind: target.kind,
        correctedAt: localInputToUtcIso(correctedAt),
        reason: reason.trim(),
        expectedAt: current.at.toISOString(),
        reportId: target.reportId ?? null,
      });
      toast({
        title:
          message ??
          (target.reportId
            ? copy.toast.timeRegistered
            : copy.toast.timeCorrected),
        variant: "success",
      });
      onCorrected?.();
      onClose();
    } catch (error) {
      const failed = resolveSaveErrors(error);
      setSaving(false);
      setErrors(failed);
      focusFirstError(failed);
    }
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <SheetContent
        className={STOP_TIME_SHEET_CONTENT_CLASS}
        style={visibleArea}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className={STOP_TIME_SHEET_HEADER_CLASS}>
          <SheetDescription className="text-xs">
            {copy.stopEyebrow(place, stopIndex + 1, stops.length)}
          </SheetDescription>
          <SheetTitle>{copy.correctTitle(target.kind, place)}</SheetTitle>
        </SheetHeader>

        <div
          ref={bodyRef}
          className={TRACKING_SHEET_BODY_CLASS}
          onFocus={(event) => revealFocusedField(event.currentTarget)}
        >
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            {target.reportId ? copy.reportedPrefix : copy.registeredPrefix}{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {formatStopClock(current.at)}
            </span>
            {target.reportId
              ? copy.reportedSuffix
              : current.registeredByName
                ? copy.registeredBy(current.registeredByName)
                : null}
          </p>

          {formError ? (
            <div ref={revealNotice}>
              <StopTimeNotice role="alert" className="text-sm">
                {formError}
              </StopTimeNotice>
            </div>
          ) : null}

          <div className="space-y-2" data-sheet-field="">
            <Label htmlFor={TIME_FIELD_ID}>{copy.timeLabel}</Label>
            <DateTimeField
              id={TIME_FIELD_ID}
              // Menos de 16 px hace que iPhone acerque la pantalla al enfocar.
              className="max-sm:[&_input]:text-base"
              value={correctedAt}
              onChange={(next) => {
                setCorrectedAt(next);
                clearError("time");
              }}
              disabled={saving}
              error={Boolean(errors.time)}
              {...getFieldErrorAriaProps(TIME_FIELD_ID, errors.time)}
            />
            {correction ? (
              <p className="text-xs tabular-nums text-muted-foreground">
                {describeStopTimeLimit(correction, current.at)}
              </p>
            ) : null}
            <FieldInlineError fieldId={TIME_FIELD_ID} message={errors.time} />
          </div>

          <div data-sheet-field="">
            <FiscalCorrectionReasonField
              id={REASON_FIELD_ID}
              label={copy.reasonLabel}
              placeholder={tripChangeCopy.dialog.reasonPlaceholder}
              value={reason}
              onChange={(next) => {
                setReason(next);
                clearError("reason");
              }}
              error={errors.reason}
              disabled={saving}
            />
          </div>

          {!stamping && correction?.cartaPorteNotice ? (
            <StopTimeCartaPorteNotice />
          ) : null}
        </div>

        <StopTimeSheetFooter stamping={stamping}>
          <Button
            variant="outline"
            className={STOP_TIME_SHEET_BUTTON_CLASS}
            onClick={onClose}
            disabled={saving}
          >
            {copy.action.cancel}
          </Button>
          <Button
            className={STOP_TIME_SHEET_BUTTON_CLASS}
            onClick={() => void handleSave()}
            disabled={saving || !canSave}
            aria-describedby={stamping ? STOP_TIME_STAMPING_ID : undefined}
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {copy.action.save}
          </Button>
        </StopTimeSheetFooter>
      </SheetContent>
    </Sheet>
  );
}
