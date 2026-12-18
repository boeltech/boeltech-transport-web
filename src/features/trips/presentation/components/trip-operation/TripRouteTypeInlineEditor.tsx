import { useEffect, useRef, useState } from "react";

import { useTripChange, useUpdateTrip } from "@features/trips/application";
import {
  isTripChangeEngineOn,
  TRIP_ROUTE_TYPE_LABELS,
  TripRouteType,
  type Trip,
  type TripRouteTypeValue,
} from "@features/trips/domain";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { FormFieldShell, getFieldErrorAriaProps } from "@shared/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";

import { operationCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { showTripDetailErrorToast } from "../../helpers/toastTripDetailError";
import { resolveTripChangeControlChrome } from "../../pages/resolveTripChangeControl";
import {
  TripChangeConfirmDialog,
  TripChangeControlBanner,
} from "../trip-change";

const copy = operationCopy;

const ROUTE_TYPE_OPTIONS = [
  TripRouteType.LONG_HAUL,
  TripRouteType.LOCAL,
  TripRouteType.TRANSFER,
] as const;

export interface TripRouteTypeInlineEditorProps {
  trip: Trip;
  readOnly: boolean;
  /** RP-8: fila clave/valor con «Cambiar» (selector no vive abierto). */
  presentation?: "row" | "form";
  /**
   * Superficies de solo lectura (portal / cancelado) siguen ocultando «Cambiar»
   * aunque `route_type` esté blocked visible.
   */
  allowBlockedChrome?: boolean;
}

function resolveRouteType(trip: Trip): TripRouteTypeValue {
  return trip.routeType ?? TripRouteType.LONG_HAUL;
}

function TripRouteTypeInlineEditorEditable({
  trip,
  presentation = "row",
}: {
  trip: Trip;
  presentation?: "row" | "form";
}) {
  const { id: tripId } = trip;
  const persisted = resolveRouteType(trip);
  const { toast } = useToast();
  const [draft, setDraft] = useState<TripRouteTypeValue>(persisted);
  const [editing, setEditing] = useState(false);
  const engineOn = isTripChangeEngineOn(trip.changePolicy);
  const changeFlow = useTripChange(trip);
  const expectedUpdatedAtRef = useRef(trip.updatedAt.toISOString());

  const updateTrip = useUpdateTrip({
    onSuccess: () => {
      toast({ title: copy.toast.routeTypeUpdated, variant: "success" });
      setEditing(false);
    },
    onError: (error) => {
      if (
        isApiError(error) &&
        error.code === "TRIP_ROUTE_TYPE_LOCKED_BY_SETTLEMENT"
      ) {
        toast({
          title: copy.toast.routeTypeUpdateError,
          description: copy.toast.routeTypeLockedBySettlement,
          variant: "error",
        });
        return;
      }
      if (isApiError(error) && error.code === "TRIP_CHANGED_CONCURRENTLY") {
        toast({
          title: tripChangeCopy.dialog.concurrentConflict,
          variant: "error",
        });
        return;
      }
      showTripDetailErrorToast(
        toast,
        error,
        copy.toast.routeTypeUpdateError,
      );
    },
  });

  const isDirty = draft !== persisted;
  const isPending = updateTrip.isPending || changeFlow.dialog.confirming;

  useEffect(() => {
    if (isDirty || changeFlow.dialog.open) return;
    setDraft(resolveRouteType(trip));
    expectedUpdatedAtRef.current = trip.updatedAt.toISOString();
  }, [trip.routeType, trip.updatedAt, isDirty, trip, changeFlow.dialog.open]);

  const handleSave = async () => {
    const diffs = [
      {
        label: copy.label.routeType,
        before: TRIP_ROUTE_TYPE_LABELS[persisted],
        after: TRIP_ROUTE_TYPE_LABELS[draft],
      },
    ];

    try {
      await changeFlow.run({
        kind: "route_type",
        changeType: "route_type",
        expectedUpdatedAt: expectedUpdatedAtRef.current,
        diffs,
        execute: async (meta) => {
          await updateTrip.mutateAsync({
            id: tripId,
            data: {
              routeType: draft,
              ...(meta.reason !== undefined ? { reason: meta.reason } : {}),
              ...(meta.expectedUpdatedAt !== undefined
                ? { expectedUpdatedAt: meta.expectedUpdatedAt }
                : {}),
            },
          });
        },
      });
    } catch {
      // Toast en onError
    }
  };

  const handleCancel = () => {
    changeFlow.cancel();
    setDraft(persisted);
    setEditing(false);
  };

  const label = TRIP_ROUTE_TYPE_LABELS[persisted];

  const confirmDialog = (
    <TripChangeConfirmDialog
      trip={trip}
      state={changeFlow.dialog}
      onReasonChange={changeFlow.setReason}
      onCancel={changeFlow.cancel}
      onConfirm={() => {
        void changeFlow.confirm().catch(() => undefined);
      }}
    />
  );

  if (presentation === "row" && !editing) {
    return (
      <div
        className="flex flex-col gap-1 py-1.5 sm:flex-row sm:items-baseline sm:gap-6"
        data-testid="trip-route-type-row"
      >
        <span className="w-40 shrink-0 text-sm text-muted-foreground">
          {copy.label.routeType}
        </span>
        <span className="text-sm">
          {label}
          {" · "}
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => {
              expectedUpdatedAtRef.current = trip.updatedAt.toISOString();
              setEditing(true);
            }}
          >
            {copy.action.changeRouteType}
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {engineOn ? <TripChangeControlBanner trip={trip} /> : null}
      <FormFieldShell
        fieldId="trip-detail-route-type"
        label={copy.label.routeType}
        description={copy.hint.routeType}
      >
        <Select
          value={draft}
          onValueChange={(value) => {
            if (
              value === TripRouteType.LOCAL ||
              value === TripRouteType.LONG_HAUL ||
              value === TripRouteType.TRANSFER
            ) {
              setDraft(value);
            }
          }}
          disabled={isPending}
        >
          <SelectTrigger
            id="trip-detail-route-type"
            {...getFieldErrorAriaProps("trip-detail-route-type")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROUTE_TYPE_OPTIONS.map((value) => (
              <SelectItem key={value} value={value}>
                {TRIP_ROUTE_TYPE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormFieldShell>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={isPending || !isDirty}
        >
          {isPending ? copy.action.savingRouteType : copy.action.saveRouteType}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleCancel}
          disabled={isPending}
        >
          {copy.action.cancel}
        </Button>
      </div>
      {confirmDialog}
    </div>
  );
}

function TripRouteTypeInlineEditorBlocked({ trip }: { trip: Trip }) {
  return (
    <div
      className="flex flex-col gap-1 py-1.5 sm:flex-row sm:items-baseline sm:gap-6"
      data-testid="trip-route-type-row"
    >
      <span className="w-40 shrink-0 text-sm text-muted-foreground">
        {copy.label.routeType}
      </span>
      <span className="text-sm">
        {TRIP_ROUTE_TYPE_LABELS[resolveRouteType(trip)]}
        {" · "}
        <button
          type="button"
          className="font-medium text-primary hover:underline disabled:pointer-events-none disabled:opacity-50"
          disabled
        >
          {copy.action.changeRouteType}
        </button>
      </span>
    </div>
  );
}

export function TripRouteTypeInlineEditor({
  trip,
  readOnly,
  presentation = "row",
  allowBlockedChrome = true,
}: TripRouteTypeInlineEditorProps) {
  const chrome = resolveTripChangeControlChrome(
    trip.changePolicy,
    "route_type",
    !readOnly,
  );

  if (readOnly && chrome.blockedVisible && allowBlockedChrome) {
    return <TripRouteTypeInlineEditorBlocked trip={trip} />;
  }

  if (readOnly) {
    return (
      <div className="flex flex-col gap-1 py-1.5 sm:flex-row sm:items-baseline sm:gap-6">
        <span className="w-40 shrink-0 text-sm text-muted-foreground">
          {copy.label.routeType}
        </span>
        <span className="text-sm">
          {TRIP_ROUTE_TYPE_LABELS[resolveRouteType(trip)]}
        </span>
      </div>
    );
  }

  return (
    <TripRouteTypeInlineEditorEditable
      trip={trip}
      presentation={presentation}
    />
  );
}
