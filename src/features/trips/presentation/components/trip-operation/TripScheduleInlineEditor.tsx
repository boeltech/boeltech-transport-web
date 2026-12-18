import { useEffect, useRef, useState } from "react";

import {
  useReplaceTripStops,
  useTripChange,
  useUpdateTrip,
} from "@features/trips/application";
import {
  isTripChangeEngineOn,
  type Trip,
} from "@features/trips/domain";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import {
  DateTimeField,
  FieldInlineError,
  FormFieldShell,
  getFieldErrorAriaProps,
} from "@shared/ui/form";
import { InfoRow } from "@shared/ui/data-display";
import { formatDateTime } from "@shared/utils/dateUtils";
import { utcIsoToLocalInput } from "@shared/utils/dateUtils";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";

import { operationCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { showTripDetailErrorToast } from "../../helpers/toastTripDetailError";
import { tripScheduleDateTimeFieldProps } from "../../scheduleDateTimeField";
import {
  TripChangeConfirmDialog,
  TripChangeControlBanner,
} from "../trip-change";

import {
  buildScheduleDestinationEtaReplaceStops,
  buildScheduleUpdateInput,
  type TripScheduleFormValues,
} from "../trip-detail-patch";
import {
  formatTripApiValidationForUser,
  validateUpdateTripApiPayload,
} from "../../pages/create/validateTripApiPayload";

export interface TripScheduleInlineEditorProps {
  trip: Trip;
  readOnly: boolean;
}

function tripToScheduleFormValues(trip: Trip): TripScheduleFormValues {
  return {
    scheduledDeparture: utcIsoToLocalInput(trip.scheduledDeparture.toISOString()),
    scheduledArrival: trip.scheduledArrival
      ? utcIsoToLocalInput(trip.scheduledArrival.toISOString())
      : "",
  };
}

function TripScheduleInlineEditorEditable({ trip }: { trip: Trip }) {
  const { id: tripId } = trip;
  const persisted = tripToScheduleFormValues(trip);
  const { toast } = useToast();
  const [draft, setDraft] = useState<TripScheduleFormValues>(persisted);
  const [departureError, setDepartureError] = useState<string | null>(null);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const scheduleFieldProps = tripScheduleDateTimeFieldProps(operationCopy.preset);
  const engineOn = isTripChangeEngineOn(trip.changePolicy);
  const changeFlow = useTripChange(trip);
  const expectedUpdatedAtRef = useRef(trip.updatedAt.toISOString());
  const inProgressOnlyArrival =
    engineOn && trip.status === "in_progress";

  const clearErrors = () => {
    setDepartureError(null);
    setArrivalError(null);
    setFormError(null);
  };

  const updateTrip = useUpdateTrip({
    onError: (error) => {
      showTripDetailErrorToast(
        toast,
        error,
        operationCopy.toast.scheduleUpdateError,
      );
    },
  });

  const replaceStops = useReplaceTripStops(tripId, {
    onError: (error) => {
      showTripDetailErrorToast(
        toast,
        error,
        operationCopy.toast.scheduleUpdateError,
      );
    },
  });

  const isPending =
    updateTrip.isPending ||
    replaceStops.isPending ||
    changeFlow.dialog.confirming;

  const isDirty =
    draft.scheduledDeparture !== persisted.scheduledDeparture ||
    draft.scheduledArrival !== persisted.scheduledArrival;

  useEffect(() => {
    if (isDirty || changeFlow.dialog.open) return;
    setDraft(tripToScheduleFormValues(trip));
    expectedUpdatedAtRef.current = trip.updatedAt.toISOString();
  }, [
    trip.scheduledDeparture.getTime(),
    trip.scheduledArrival?.getTime(),
    trip.updatedAt,
    isDirty,
    trip,
    changeFlow.dialog.open,
  ]);

  const handleSave = async () => {
    clearErrors();
    if (!inProgressOnlyArrival && !draft.scheduledDeparture.trim()) {
      setDepartureError(operationCopy.error.departureRequired);
      return;
    }

    const payload = buildScheduleUpdateInput(trip, draft);
    if (inProgressOnlyArrival) {
      delete (payload as { scheduledDeparture?: string }).scheduledDeparture;
    }
    const validation = validateUpdateTripApiPayload(payload);
    if (!validation.ok) {
      const message = formatTripApiValidationForUser(validation.fieldErrors, 2);
      const paths = Object.keys(validation.fieldErrors);
      if (paths.some((path) => /^scheduled_arrival/i.test(path))) {
        setArrivalError(message);
      } else if (paths.some((path) => /^scheduled_departure/i.test(path))) {
        setDepartureError(message);
      } else {
        setFormError(message);
      }
      return;
    }

    const diffs = [
      {
        label: operationCopy.label.scheduledDeparture,
        before: persisted.scheduledDeparture || "—",
        after: draft.scheduledDeparture || "—",
      },
      {
        label: operationCopy.label.scheduledArrival,
        before: persisted.scheduledArrival || "—",
        after: draft.scheduledArrival || "—",
      },
    ].filter((line) => line.before !== line.after);

    try {
      await changeFlow.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: expectedUpdatedAtRef.current,
        diffs,
        execute: async (meta) => {
          await updateTrip.mutateAsync({
            id: tripId,
            data: {
              ...payload,
              ...(meta.reason !== undefined ? { reason: meta.reason } : {}),
              ...(meta.expectedUpdatedAt !== undefined
                ? { expectedUpdatedAt: meta.expectedUpdatedAt }
                : {}),
            },
          });

          // Motor apagado: segunda llamada para ETA del destino (como hoy).
          // Motor encendido: la API mueve la ETA en el mismo PUT (N10).
          if (!engineOn) {
            const replacePayload = buildScheduleDestinationEtaReplaceStops(
              trip,
              draft,
            );
            if (replacePayload) {
              await replaceStops.mutateAsync(replacePayload);
            }
          }

          toast({
            title: operationCopy.toast.scheduleUpdated,
            variant: "success",
          });
        },
      });
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code)
          : null;
      if (code === "TRIP_CHANGED_CONCURRENTLY") {
        toast({
          title: tripChangeCopy.dialog.concurrentConflict,
          variant: "error",
        });
      }
    }
  };

  const handleCancel = () => {
    setDraft(persisted);
    clearErrors();
  };

  return (
    <div className="space-y-4">
      <TripChangeControlBanner trip={trip} />
      <FormFieldShell
        fieldId="trip-schedule-departure"
        label={operationCopy.label.scheduledDeparture}
        required={!inProgressOnlyArrival}
        errorMessage={departureError ?? undefined}
      >
        <DateTimeField
          id="trip-schedule-departure"
          value={draft.scheduledDeparture}
          onChange={(scheduledDeparture) =>
            setDraft((prev) => ({ ...prev, scheduledDeparture }))
          }
          disabled={isPending || inProgressOnlyArrival}
          error={Boolean(departureError)}
          {...scheduleFieldProps}
          {...getFieldErrorAriaProps(
            "trip-schedule-departure",
            departureError ?? undefined,
          )}
        />
      </FormFieldShell>
      <FormFieldShell
        fieldId="trip-schedule-arrival"
        label={operationCopy.label.scheduledArrival}
        errorMessage={arrivalError ?? undefined}
      >
        <DateTimeField
          id="trip-schedule-arrival"
          value={draft.scheduledArrival}
          onChange={(scheduledArrival) =>
            setDraft((prev) => ({ ...prev, scheduledArrival }))
          }
          disabled={isPending}
          error={Boolean(arrivalError)}
          {...scheduleFieldProps}
          {...getFieldErrorAriaProps(
            "trip-schedule-arrival",
            arrivalError ?? undefined,
          )}
        />
      </FormFieldShell>
      {formError ? (
        <FieldInlineError fieldId="trip-schedule-form" message={formError} />
      ) : null}
      {isDirty ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave()}
            disabled={isPending}
          >
            {isPending
              ? operationCopy.action.savingSchedule
              : operationCopy.action.saveSchedule}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCancel}
            disabled={isPending}
          >
            {operationCopy.action.cancelSchedule}
          </Button>
        </div>
      ) : null}

      <TripChangeConfirmDialog
        trip={trip}
        state={changeFlow.dialog}
        onReasonChange={changeFlow.setReason}
        onCancel={changeFlow.cancel}
        onConfirm={() => {
          void changeFlow.confirm().catch((error) => {
            toast({
              title: operationCopy.toast.scheduleUpdateError,
              description: getErrorMessage(error),
              variant: "error",
            });
          });
        }}
      />
    </div>
  );
}

export function TripScheduleInlineEditor({
  trip,
  readOnly,
}: TripScheduleInlineEditorProps) {
  if (readOnly) {
    return (
      <div className="space-y-2">
        <InfoRow
          label={operationCopy.label.scheduledDeparture}
          value={formatDateTime(trip.scheduledDeparture.toISOString())}
        />
        <InfoRow
          label={operationCopy.label.scheduledArrival}
          value={
            trip.scheduledArrival
              ? formatDateTime(trip.scheduledArrival.toISOString())
              : "—"
          }
        />
      </div>
    );
  }

  return <TripScheduleInlineEditorEditable trip={trip} />;
}
