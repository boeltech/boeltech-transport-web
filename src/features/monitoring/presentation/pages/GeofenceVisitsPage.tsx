import { useEffect, useMemo, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { useMediaQuery } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { Breadcrumbs } from "@shared/ui/breadcrumbs";
import { Button } from "@shared/ui/button";
import { ListingPagination } from "@shared/ui/listing";
import { Skeleton } from "@shared/ui/skeleton";
import {
  useGeofenceVisitFilters,
  useGeofenceVisits,
  useGpsTrackingEntitlement,
} from "../../application";
import {
  GEOFENCES_PATH,
  type GeofenceVisitFilterOptions,
  type GeofenceVisitsList,
} from "../../domain";
import { VisitCard } from "../components/VisitCard";
import { VisitFiltersBar } from "../components/VisitFiltersBar";
import { VisitFiltersSheet } from "../components/VisitFiltersSheet";
import { VisitsTable } from "../components/VisitsTable";
import { monitoringCopy } from "../copy/monitoringCopy";
import { isGpsDisabledError } from "../hooks/useFleetTracking";
import { usePageClock } from "../hooks/usePageClock";
import { formatClockTime, isSameDay } from "../utils/formatClockTime";
import { isModuleNotEntitledError } from "../utils/isModuleNotEntitledError";
import { visitPlaceName } from "../utils/visitDisplay";
import {
  centralToday,
  DEFAULT_VISIT_FILTERS,
  hasVisitFilters,
  readVisitFilters,
  readVisitPage,
  resolveVisitRange,
  visitFiltersSummary,
  writeVisitFilters,
  type VisitFilters,
} from "../utils/visitFilters";

const copy = monitoringCopy.visits;
const PAGE_SIZE = 50;
const SKELETON_ROWS = 6;

/**
 * Opciones del API más lo que ya se ve en la lista: el filtro puesto conserva su nombre
 * aunque las opciones tarden o fallen.
 */
function mergeOptions(
  options: GeofenceVisitFilterOptions | undefined,
  list: GeofenceVisitsList | undefined,
): GeofenceVisitFilterOptions {
  if (options) return options;
  const visits = list?.items ?? [];
  return {
    vehicles: [...new Map(visits.map((v) => [v.vehicle.id, v.vehicle])).values()],
    places: [
      ...new Map(visits.map((v) => [v.place.geofenceId, v.place])).values(),
    ],
  };
}

function trackingDownText(dataUntil: string | null, nowMs: number): string {
  if (!dataUntil) return copy.trackingDown(null);
  const { sinceTime, sinceDate } = monitoringCopy.fleet.context;
  const since = isSameDay(dataUntil, nowMs) ? sinceTime : sinceDate;
  return copy.trackingDown(since(formatClockTime(dataUntil, nowMs)));
}

function Message({
  title,
  body,
  action,
  testId,
}: {
  readonly title: string;
  readonly body?: string;
  readonly action?: ReactNode;
  readonly testId: string;
}) {
  return (
    <div
      className="flex min-h-72 flex-col items-center justify-center gap-2 px-6 py-12 text-center md:rounded-xl md:border md:border-border md:bg-card"
      data-testid={testId}
    >
      <h2 className="text-balance text-base font-semibold leading-6">{title}</h2>
      {body ? (
        <p className="max-w-md text-balance text-sm text-muted-foreground">{body}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

function LoadError({
  title,
  onRetry,
}: {
  readonly title: string;
  readonly onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-sm border-l-4 border-l-destructive bg-destructive-soft px-4 py-3.5 text-destructive-soft-foreground"
      data-testid="visits-error"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            className="mt-3 text-foreground max-md:h-11"
            onClick={onRetry}
          >
            {copy.retry}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function LoadingRows() {
  return (
    <div
      role="status"
      aria-label={copy.loadingAria}
      className="space-y-2.5 xl:space-y-0 xl:overflow-hidden xl:rounded-xl xl:border xl:border-border xl:bg-card"
      data-testid="visits-loading"
    >
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <div
          key={i}
          className="flex h-36 flex-col justify-center gap-3 rounded-lg border border-border bg-card px-4 xl:h-14 xl:flex-row xl:items-center xl:justify-start xl:gap-10 xl:rounded-none xl:border-0 xl:border-b"
        >
          <Skeleton className="h-3 w-24 bg-border" />
          <Skeleton className="h-3 w-40 bg-border" />
          <Skeleton className="h-3 w-32 bg-border" />
        </div>
      ))}
    </div>
  );
}

/** Entradas y salidas de todas las unidades. Solo lectura; los filtros viven en la dirección. */
export function GeofenceVisitsPage() {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const isWide = useMediaQuery("(min-width: 1280px)");
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("gps_tracking", "execute");
  const { canUseModule } = useGpsTrackingEntitlement();
  const clock = usePageClock();
  const [params, setParams] = useSearchParams();

  const today = centralToday(clock.nowMs);
  const filters = useMemo(
    () => readVisitFilters(params, today),
    [params, today],
  );
  const page = readVisitPage(params);
  const query = useGeofenceVisits(
    {
      vehicleId: filters.vehicleId ?? undefined,
      geofenceId: filters.geofenceId ?? undefined,
      type: filters.type ?? undefined,
      ...resolveVisitRange(filters.period, today),
      page,
      pageSize: PAGE_SIZE,
    },
    { enabled: canUseModule },
  );
  const optionsQuery = useGeofenceVisitFilters({ enabled: canUseModule });
  const notEntitled = isModuleNotEntitledError(query.error);
  const data = notEntitled ? undefined : query.data;
  // Un dato recién llegado puede ser posterior al último tic.
  const nowMs = Math.max(clock.nowMs, query.dataUpdatedAt);

  const setFilters = (next: VisitFilters) =>
    setParams(writeVisitFilters(next), { replace: true });
  const clearFilters = () => setFilters(DEFAULT_VISIT_FILTERS);
  const retry = () => {
    void query.refetch();
    if (optionsQuery.isError) void optionsQuery.refetch();
  };

  // La página pedida ya no existe: se muestra la última.
  const lastPage = data?.pagination.totalPages ?? page;
  const isPastEnd = data != null && lastPage > 0 && page > lastPage;
  useEffect(() => {
    if (!isPastEnd) return;
    setParams(writeVisitFilters(filters, lastPage), { replace: true });
  }, [isPastEnd, lastPage, filters, setParams]);

  // Sin red la consulta se pausa y nunca da error.
  const hasFailed = query.isError || (!data && query.isPaused);
  const disabled = isGpsDisabledError(query.error);
  const isLoading = (!data && !hasFailed) || isPastEnd;
  const emptyReason = data?.emptyReason ?? null;
  /** Todavía no hay nada que filtrar. */
  const isFirstUse =
    emptyReason === "no_geofences" || emptyReason === "no_visits_yet";

  const options = mergeOptions(optionsQuery.data, data);
  const filterProps = {
    filters,
    options,
    isLoadingOptions: optionsQuery.isLoading,
    today,
    onChange: setFilters,
  };
  const unit = options.vehicles.find((v) => v.id === filters.vehicleId);
  const place = options.places.find((p) => p.geofenceId === filters.geofenceId);
  const pendingName = optionsQuery.isLoading
    ? monitoringCopy.fleet.context.loading
    : null;
  const summary = visitFiltersSummary(filters, {
    unit: unit?.economicNumber ?? pendingName ?? copy.filters.unitUnavailable,
    place: place
      ? visitPlaceName(place)
      : (pendingName ?? copy.filters.placeUnavailable),
  });

  let notice: { testId: string; text: string } | null = null;
  if (data && !data.recordingEnabled && data.items.length > 0) {
    // Sin registro no hay nada nuevo, responda o no el rastreo.
    notice = { testId: "visits-recording-off", text: copy.recordingOff };
  } else if (data && !data.tracking.available) {
    notice = {
      testId: "visits-tracking-down",
      text: trackingDownText(data.tracking.dataUntil, nowMs),
    };
  }

  let errorTitle: string = copy.loadError;
  if (notEntitled) errorTitle = monitoringCopy.fleet.errorNotEntitled;
  else if (disabled) errorTitle = monitoringCopy.fleet.errorDisabled;

  let content: ReactNode = null;
  if (isLoading) {
    content = <LoadingRows />;
  } else if (emptyReason === "no_geofences") {
    const { emptyTitle, emptyBody, emptyReadOnlyTitle, emptyReadOnlyBody } =
      monitoringCopy.geofences;
    content = (
      <Message
        testId="visits-no-geofences"
        title={canEdit ? emptyTitle : emptyReadOnlyTitle}
        body={canEdit ? emptyBody : emptyReadOnlyBody}
        action={
          <Button asChild variant="outline" className="max-md:h-11">
            <Link to={GEOFENCES_PATH}>{copy.goToGeofences}</Link>
          </Button>
        }
      />
    );
  } else if (emptyReason === "no_visits_yet" && !data?.recordingEnabled) {
    content = (
      <Message
        testId="visits-recording-off-empty"
        title={copy.recordingOffTitle}
      />
    );
  } else if (emptyReason === "no_visits_yet") {
    content = (
      <Message
        testId="visits-none-yet"
        title={copy.emptyTitle}
        body={copy.emptyBody}
      />
    );
  } else if (data && data.items.length === 0) {
    content = (
      <Message
        testId="visits-no-results"
        title={copy.noResults}
        action={
          hasVisitFilters(filters) ? (
            <Button
              type="button"
              variant="outline"
              className="max-md:h-11"
              onClick={clearFilters}
            >
              {copy.filters.clear}
            </Button>
          ) : null
        }
      />
    );
  } else if (data) {
    content = (
      <>
        {isWide ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <VisitsTable visits={data.items} nowMs={nowMs} />
          </div>
        ) : (
          <ul
            className="grid gap-2.5 md:grid-cols-2"
            aria-label={copy.title}
            data-testid="visits-cards"
          >
            {data.items.map((visit) => (
              <li key={visit.id}>
                <VisitCard visit={visit} nowMs={nowMs} />
              </li>
            ))}
          </ul>
        )}
        <div className="max-md:[&_button]:h-11">
          <ListingPagination
            embedded
            page={page}
            totalPages={data.pagination.totalPages}
            onPageChange={(next) => {
              setParams(writeVisitFilters(filters, next));
              window.scrollTo({ top: 0 });
            }}
          />
        </div>
      </>
    );
  }

  return (
    <div className="md:space-y-4 md:pt-2" data-testid="geofence-visits-page">
      <header className="flex items-center gap-3 max-md:-mx-4 max-md:-mt-2 max-md:border-b max-md:border-border max-md:bg-card max-md:px-4 max-md:py-2">
        <div className="min-w-0 flex-1">
          <Breadcrumbs
            className="mb-2 max-md:hidden"
            crumbs={[
              { label: monitoringCopy.geofences.title, to: GEOFENCES_PATH },
              { label: copy.title },
            ]}
          />
          <h1 className="text-xl font-bold leading-[26px] md:text-2xl md:leading-8">
            {copy.title}
          </h1>
          <p className="text-xs leading-[18px] text-muted-foreground md:mt-0.5 md:text-[13px]">
            {copy.description}
          </p>
        </div>
        {isMobile && !isFirstUse ? <VisitFiltersSheet {...filterProps} /> : null}
      </header>

      <div className="space-y-2.5 max-md:pt-3 md:space-y-4">
        {isMobile || isFirstUse ? null : <VisitFiltersBar {...filterProps} />}
        {optionsQuery.isError && !hasFailed && !isFirstUse ? (
          <p
            role="alert"
            className="flex flex-wrap items-center gap-x-2 text-balance text-[13px]"
            data-testid="visits-options-error"
          >
            {copy.filters.loadError}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-[13px] text-primary-700 underline max-md:h-11"
              onClick={() => void optionsQuery.refetch()}
            >
              {copy.retry}
            </Button>
          </p>
        ) : null}
        {notice ? (
          <p
            role="status"
            className="flex gap-2 rounded-sm border-l-4 border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground"
            data-testid={notice.testId}
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {notice.text}
          </p>
        ) : null}
        {hasFailed ? (
          <LoadError
            title={errorTitle}
            onRetry={notEntitled || disabled ? undefined : retry}
          />
        ) : null}
        {isMobile && !isFirstUse && !(hasFailed && !data) ? (
          <p
            className="text-xs leading-4 tabular-nums text-muted-foreground"
            data-testid="visits-filters-summary"
          >
            {summary}
          </p>
        ) : null}
        {content}
      </div>
    </div>
  );
}

export default GeofenceVisitsPage;
