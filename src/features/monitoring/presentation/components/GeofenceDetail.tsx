import type { ReactNode } from "react";
import { TriangleAlert, X } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { formatRelativeTime } from "../utils/formatRelativeTime";
import { geofenceCreated, geofenceSummary } from "../utils/geofenceList";
import type { GeofencePresence } from "../utils/geofencePresence";

const copy = monitoringCopy.geofences.detail;

/** `unknown`: el servidor respondió, pero no pudo leer las geocercas. */
export type GeofenceHereNow =
  | { readonly kind: "loading" | "trackingDown" | "unknown" }
  | { readonly kind: "counts"; readonly presence: GeofencePresence };

function HereNow({
  hereNow,
  nowMs,
}: {
  readonly hereNow: GeofenceHereNow;
  readonly nowMs: number;
}) {
  if (hereNow.kind === "loading") {
    return (
      <div role="status" aria-label={copy.hereNowLoading} className="py-1">
        <Skeleton className="h-3 w-36 bg-border" />
      </div>
    );
  }
  if (hereNow.kind !== "counts") {
    return (
      <p className="text-[13px] leading-[18px]">
        {hereNow.kind === "trackingDown" ? copy.trackingDown : copy.unknown}
      </p>
    );
  }
  const { stopped, lastKnown, lastKnownAt } = hereNow.presence;
  return (
    <>
      <p className="text-[13px] font-medium leading-[18px] tabular-nums">
        {copy.stopped(stopped)}
      </p>
      {lastKnown > 0 ? (
        <p
          className="mt-0.5 flex gap-1.5 text-xs leading-4 text-warning-soft-foreground"
          data-testid="geofence-last-known"
        >
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          {copy.lastKnown(
            lastKnown,
            formatRelativeTime(lastKnownAt, nowMs).toLowerCase(),
            stopped > 0,
          )}
        </p>
      ) : null}
    </>
  );
}

export interface GeofenceDetailProps {
  readonly geofence: Geofence;
  readonly hereNow: GeofenceHereNow;
  readonly nowMs: number;
  readonly compact: boolean;
  readonly onClose: () => void;
  /** Últimas entradas y salidas del lugar. */
  readonly recentVisits?: ReactNode;
  /** Menú «Más», a la izquierda de la X. */
  readonly menu?: ReactNode;
  /** Sin permiso o en celular no se pasa: el botón no se muestra apagado. */
  readonly onEdit?: () => void;
  /** Sin mapa no se puede confirmar el punto. */
  readonly editDisabled?: boolean;
}

/** Ficha de la geocerca elegida. */
export function GeofenceDetail({
  geofence,
  hereNow,
  nowMs,
  compact,
  onClose,
  recentVisits,
  menu,
  onEdit,
  editDisabled = false,
}: GeofenceDetailProps) {
  return (
    <section
      aria-label={monitoringCopy.fleet.detail.title(geofence.name)}
      tabIndex={-1}
      className={cn(
        "shrink-0 bg-card pb-3 text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        compact
          ? "border-b border-border"
          : "max-h-[60%] overflow-y-auto border-t border-border pt-2",
      )}
      data-geofence-detail={geofence.id}
      data-testid="geofence-detail"
    >
      <div className="flex min-h-7 items-center gap-1 px-4 max-md:min-h-11">
        <h2 className="mr-auto min-w-0 truncate text-sm font-semibold">
          {geofence.name}
        </h2>
        {menu}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={monitoringCopy.fleet.detail.close}
          onClick={onClose}
          className="-mr-1.5 size-7 shrink-0 text-muted-foreground max-md:-mr-3 max-md:size-11"
          data-testid="geofence-detail-close"
        >
          <X aria-hidden />
        </Button>
      </div>
      <div className="px-4">
        <p className="text-xs leading-4 tabular-nums text-muted-foreground">
          {geofenceSummary(geofence)}
        </p>
        <div className="mt-2" data-testid="geofence-here-now">
          <h3 className="text-xs font-normal leading-4 text-muted-foreground">
            {copy.hereNow}
          </h3>
          <HereNow hereNow={hereNow} nowMs={nowMs} />
        </div>
        {recentVisits}
        <p className="mt-2 text-xs leading-4">{copy.noLongStop}</p>
        <p className="text-xs leading-4 text-muted-foreground">
          {geofenceCreated(geofence)}
        </p>
        {onEdit ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={editDisabled}
            onClick={onEdit}
            className="mt-3 h-7"
          >
            {monitoringCopy.geofences.edit}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
