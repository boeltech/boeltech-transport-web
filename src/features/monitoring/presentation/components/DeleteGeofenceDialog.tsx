import { useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Skeleton } from "@shared/ui/skeleton";
import { useDeleteGeofence } from "../../application";
import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { formatRelativeTime } from "../utils/formatRelativeTime";
import type { GeofenceHereNow } from "./GeofenceDetail";

const geofencesCopy = monitoringCopy.geofences;
const copy = geofencesCopy.remove;

function Inside({
  presence,
  nowMs,
}: {
  readonly presence: GeofenceHereNow;
  readonly nowMs: number;
}) {
  if (presence.kind === "loading") {
    return (
      <div
        role="status"
        aria-label={geofencesCopy.detail.hereNowLoading}
        className="py-1"
      >
        <Skeleton className="h-3 w-48" />
      </div>
    );
  }
  if (presence.kind !== "counts") {
    return (
      <p>{presence.kind === "unknown" ? copy.unknown : copy.trackingDown}</p>
    );
  }
  const { inside, lastKnown, lastKnownAt } = presence.presence;
  return (
    <>
      <p className="font-medium tabular-nums" data-testid="geofence-inside">
        {copy.inside(inside)}
      </p>
      {lastKnown > 0 ? (
        <p
          className="flex gap-1.5 text-warning-soft-foreground"
          data-testid="geofence-inside-last-known"
        >
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {geofencesCopy.detail.lastKnown(
            lastKnown,
            formatRelativeTime(lastKnownAt, nowMs).toLowerCase(),
            inside > 0,
          )}
        </p>
      ) : null}
    </>
  );
}

export interface DeleteGeofenceDialogProps {
  readonly geofence: Geofence;
  /** `loading` hasta que responda la consulta que sale al abrir. */
  readonly presence: GeofenceHereNow;
  readonly nowMs: number;
  readonly onClose: () => void;
  readonly onRemoved: () => void;
  /** A dónde regresa el foco al cerrar. */
  readonly onReturnFocus: () => void;
}

/** Confirmación de eliminar. Las dos cifras van aparte y nunca se suman. */
export function DeleteGeofenceDialog({
  geofence,
  presence,
  nowMs,
  onClose,
  onRemoved,
  onReturnFocus,
}: DeleteGeofenceDialogProps) {
  const { toast } = useToast();
  const [hasFailed, setHasFailed] = useState(false);
  const removal = useDeleteGeofence({
    onSuccess: () => {
      toast({ title: copy.removed, variant: "success" });
      onRemoved();
    },
    onError: (error) => {
      if (isApiError(error) && error.code === "GPS_GEOFENCE_NOT_FOUND") {
        toast({ title: geofencesCopy.missing, variant: "info" });
        onRemoved();
        return;
      }
      setHasFailed(true);
    },
  });

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !removal.isPending) onClose();
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onReturnFocus();
        }}
        data-testid="geofence-delete-dialog"
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {copy.title(geofence.name)}
          </AlertDialogTitle>
          <div className="space-y-2 text-left text-sm">
            <Inside presence={presence} nowMs={nowMs} />
          </div>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>{copy.consequence}</p>
              <p className="text-foreground">{copy.visitsKept}</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {hasFailed ? (
          <p role="alert" className="text-sm text-destructive">
            {copy.failed}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={removal.isPending}>
            {copy.cancel}
          </AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={removal.isPending}
            aria-busy={removal.isPending}
            onClick={(event) => {
              event.preventDefault();
              setHasFailed(false);
              removal.mutate(geofence.id);
            }}
          >
            {removal.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : null}
            {copy.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
