import { useId } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@shared/ui/skeleton";
import { useGeofenceVisits } from "../../application";
import { geofenceVisitsPath, type Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { describeRecentVisit } from "../utils/visitDisplay";
import { centralToday, lastDays, VISITS_MAX_DAYS } from "../utils/visitFilters";

const copy = monitoringCopy.visits;
const RECENT_COUNT = 3;

/** Tres renglones en la ficha del lugar. Sin visitas en 31 días el bloque no aparece. */
export function GeofenceRecentVisits({
  geofence,
  nowMs,
}: {
  readonly geofence: Geofence;
  readonly nowMs: number;
}) {
  const titleId = useId();
  const query = useGeofenceVisits({
    geofenceId: geofence.id,
    ...lastDays(VISITS_MAX_DAYS, centralToday(nowMs)),
    pageSize: RECENT_COUNT,
  });
  const visits = query.data?.items;
  if (visits?.length === 0) return null;

  let content = (
    <div role="status" aria-label={copy.loadingAria} className="space-y-2 py-1">
      <Skeleton className="h-3 w-52 bg-border" />
      <Skeleton className="h-3 w-44 bg-border" />
    </div>
  );
  if (visits) {
    content = (
      <ul className="space-y-1.5" aria-labelledby={titleId}>
        {visits.map((visit) => (
          <li
            key={visit.id}
            className="text-[13px] leading-[18px] tabular-nums"
          >
            <span className="font-semibold">{visit.vehicle.economicNumber}</span>
            {" · "}
            {describeRecentVisit(visit, nowMs)}
          </li>
        ))}
      </ul>
    );
  } else if (query.isError || query.isPaused) {
    content = <p className="text-[13px] leading-[18px]">{copy.loadError}</p>;
  }

  return (
    <div className="mt-2" data-testid="geofence-recent-visits">
      <h3
        id={titleId}
        className="mb-0.5 text-xs font-normal leading-4 text-muted-foreground"
      >
        {copy.recent.title}
      </h3>
      {content}
      <Link
        to={geofenceVisitsPath({ geofenceId: geofence.id })}
        aria-label={copy.recent.seeAllAria(geofence.name)}
        className="mt-1.5 inline-flex items-center rounded-sm text-[13px] font-medium leading-[18px] text-primary-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-md:mt-0 max-md:min-h-11"
      >
        {copy.recent.seeAll}
      </Link>
    </div>
  );
}
