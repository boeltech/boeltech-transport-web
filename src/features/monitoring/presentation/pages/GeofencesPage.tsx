import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { config } from "@shared/config";
import { useMediaQuery } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { Button } from "@shared/ui/button";
import { useGeofences } from "../../application";
import {
  geofencePath,
  GEOFENCES_PATH,
  type FleetVehiclePosition,
  type Geofence,
} from "../../domain";
import {
  FleetBottomSheet,
  type FleetSheetSize,
} from "../components/FleetBottomSheet";
import type { FleetPanelNoticeProps } from "../components/FleetPanelNotice";
import { GeofenceDetail, type GeofenceHereNow } from "../components/GeofenceDetail";
import { GeofenceMapView } from "../components/GeofenceMapView";
import { GeofencePanel, type GeofencePanelProps } from "../components/GeofencePanel";
import { monitoringCopy } from "../copy/monitoringCopy";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { isGpsDisabledError, useFleetTracking } from "../hooks/useFleetTracking";
import { buildFleetUnits, type FleetUnit } from "../utils/fleetUnits";
import { focusByAttribute } from "../utils/focusByAttribute";
import {
  geofencesContext,
  searchGeofences,
  sortGeofences,
} from "../utils/geofenceList";
import { countGeofencePresence } from "../utils/geofencePresence";
import { isModuleNotEntitledError } from "../utils/isModuleNotEntitledError";

const NO_GEOFENCES: Geofence[] = [];
const NO_POSITIONS: FleetVehiclePosition[] = [];
const NO_UNITS: FleetUnit[] = [];
const PANEL_ID = "geofence-panel";

const ROW = "data-geofence-row";
const MARKER = "data-geofence-marker";
const DETAIL = "data-geofence-detail";

/** Lista, mapa y ficha. La elegida vive en la dirección: `/monitoring/geofences/:geofenceId`. */
export function GeofencesPage() {
  const copy = monitoringCopy.geofences;
  const fleetCopy = monitoringCopy.fleet;
  const mapboxToken = config.geolocation.mapboxPublicToken;
  const { geofenceId: selectedId = null } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("gps_tracking", "execute");

  const tracking = useFleetTracking();
  const { trackingDown, rechecking, hasNoData, nowMs, canUseModule } = tracking;
  const query = useGeofences({ enabled: canUseModule });

  const isMobile = useMediaQuery("(max-width: 767px)");
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [search, setSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetSize, setSheetSize] = useState<FleetSheetSize>("half");
  const [mapFailed, setMapFailed] = useState(false);
  /** Cambia en cada elección: volver a elegir la misma la trae a la vista. */
  const [pickCount, setPickCount] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pickedOnMapRef = useRef(false);
  /** Elemento que recibe el foco cuando termine de pintarse. */
  const pendingFocusRef = useRef<{ attribute: string; id: string } | null>(
    null,
  );

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    pendingFocusRef.current = null;
    focusByAttribute(rootRef.current, pending.attribute, pending.id);
  });

  const geofences = useMemo(
    () => sortGeofences(query.data?.geofences ?? NO_GEOFENCES),
    [query.data],
  );
  const matches = useMemo(
    () => searchGeofences(geofences, search),
    [geofences, search],
  );
  const selected = geofences.find((g) => g.id === selectedId) ?? null;
  const selection = useMemo(
    () => (selectedId ? { geofenceId: selectedId, pickCount } : null),
    [selectedId, pickCount],
  );

  const isListError = !query.data && (query.isError || query.isPaused);
  const state: GeofencePanelProps["state"] = query.data
    ? "ready"
    : isListError
      ? "error"
      : "loading";
  // Mientras se vuelve a consultar aún puede aparecer.
  const isMissing =
    selectedId != null && !selected && query.isSuccess && !query.isFetching;

  const positions = tracking.data?.positions ?? NO_POSITIONS;
  /** Con el rastreo caído el mapa no muestra unidades: su punto no es actual. */
  const units = useMemo(
    () =>
      trackingDown
        ? NO_UNITS
        : buildFleetUnits({ positions, alerts: [], trackingDown, nowMs }).filter(
            (unit) => unit.hasLocation,
          ),
    [positions, trackingDown, nowMs],
  );
  const hasNoVehicles =
    tracking.data != null && !trackingDown && positions.length === 0;

  const retry = () => {
    void query.refetch();
    void tracking.refetch();
  };

  const listError = query.isError ? query.error : null;
  let notice: FleetPanelNoticeProps | null = null;
  if (tracking.notEntitled || isModuleNotEntitledError(listError)) {
    notice = { title: fleetCopy.errorNotEntitled };
  } else if (tracking.disabled || isGpsDisabledError(listError)) {
    notice = { title: fleetCopy.errorDisabled };
  } else if (query.isError || isListError) {
    notice = { title: copy.loadError, onRetry: retry };
  } else if ((trackingDown && !rechecking) || hasNoData) {
    notice = { title: fleetCopy.trackingDownTitle, onRetry: retry };
  }

  const select = (geofenceId: string, onMap: boolean) => {
    pickedOnMapRef.current = onMap;
    setPickCount((count) => count + 1);
    // Recorrer la lista no llena el historial del navegador.
    navigate(geofencePath(geofenceId), { replace: selectedId != null });
    if (onMap) setPanelOpen(true);
    if (isMobile && sheetSize === "full") setSheetSize("half");
  };
  const openDetail = (geofenceId: string) => {
    if (isMobile && sheetSize === "peek") {
      pendingFocusRef.current = { attribute: DETAIL, id: geofenceId };
      setSheetSize("half");
    } else {
      focusByAttribute(rootRef.current, DETAIL, geofenceId);
    }
  };
  const closeDetail = () => {
    if (!selectedId) return;
    const isBackOnMap =
      pickedOnMapRef.current &&
      focusByAttribute(rootRef.current, MARKER, selectedId, {
        preventScroll: true,
      });
    if (!isBackOnMap) {
      pendingFocusRef.current = { attribute: ROW, id: selectedId };
    }
    navigate(GEOFENCES_PATH, { replace: true });
  };
  useEscapeToClose(rootRef, selectedId != null, closeDetail);

  let hereNow: GeofenceHereNow = { kind: "loading" };
  if (selected && tracking.data && !trackingDown) {
    const presence = countGeofencePresence(positions, selected.id);
    hereNow = presence ? { kind: "counts", presence } : { kind: "unknown" };
  } else if (
    hasNoData ||
    tracking.notEntitled ||
    (trackingDown && !rechecking)
  ) {
    hereNow = { kind: "trackingDown" };
  }

  let detail = null;
  if (selected) {
    detail = (
      <GeofenceDetail
        geofence={selected}
        hereNow={hereNow}
        nowMs={nowMs}
        compact={isMobile && sheetSize === "half"}
        onClose={closeDetail}
      />
    );
  } else if (isMissing) {
    detail = (
      <div
        role="alert"
        className="shrink-0 space-y-3 border-y border-border bg-card p-4 text-[13px] max-md:pt-6"
        data-testid="geofence-missing"
      >
        <p>{copy.missing}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="max-md:h-11"
          onClick={() => navigate(GEOFENCES_PATH, { replace: true })}
        >
          {copy.backToList}
        </Button>
      </div>
    );
  }

  let context: string | null = null;
  if (query.data) context = geofencesContext(geofences);
  else if (!isListError) context = fleetCopy.context.loading;

  const panel = (size: GeofencePanelProps["size"]) => (
    <GeofencePanel
      size={size}
      state={state}
      total={geofences.length}
      matches={matches}
      search={search}
      selectedId={selectedId}
      notice={notice}
      canEdit={canEdit}
      hasNoVehicles={hasNoVehicles}
      detail={detail}
      onSearchChange={setSearch}
      onSelect={(geofenceId) => select(geofenceId, false)}
      onOpenDetail={openDetail}
    />
  );
  const showSidePanel = !isMobile && (isDesktop || panelOpen);

  return (
    <div
      ref={rootRef}
      className="flex h-full flex-col overflow-hidden bg-background text-foreground"
      data-testid="geofences-page"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-4 py-2 md:px-6 md:py-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-bold leading-[26px] md:text-2xl md:leading-8">
            {copy.title}
          </h1>
          <p className="min-h-[18px] text-xs leading-[18px] tabular-nums text-muted-foreground md:mt-0.5 md:text-[13px]">
            {context}
          </p>
        </div>
        {!isMobile && !isDesktop ? (
          <Button
            type="button"
            variant="outline"
            aria-expanded={panelOpen}
            aria-controls={PANEL_ID}
            onClick={() => setPanelOpen((open) => !open)}
          >
            {panelOpen ? fleetCopy.collapsePanel : fleetCopy.expandPanel}
          </Button>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1 bg-muted">
          {mapboxToken && !mapFailed ? (
            <GeofenceMapView
              token={mapboxToken}
              geofences={state === "loading" ? null : geofences}
              units={units}
              selection={selection}
              compact={isMobile}
              onSelect={(geofenceId) => select(geofenceId, true)}
              onUnavailable={() => setMapFailed(true)}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-3">
              <div
                role="status"
                className="flex w-[280px] flex-col items-center gap-3 rounded-lg border border-border bg-card p-5 text-center max-md:p-3"
                data-testid="geofence-map-unavailable"
              >
                <p className="text-[13px]">
                  {canEdit && !isMobile
                    ? copy.mapUnavailableEdit
                    : copy.mapUnavailable}
                </p>
                {mapboxToken ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="max-md:h-11"
                    onClick={() => setMapFailed(false)}
                  >
                    {fleetCopy.retry}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {isMobile ? (
          <FleetBottomSheet
            size={sheetSize}
            onSizeChange={setSheetSize}
            title={copy.title}
            sizeLabels={copy.sheetSize}
            narrowHandle
          >
            {panel(sheetSize)}
          </FleetBottomSheet>
        ) : null}
        {showSidePanel ? (
          <aside
            id={PANEL_ID}
            aria-label={copy.title}
            className="flex w-80 shrink-0 flex-col border-l border-border bg-card"
          >
            {panel("side")}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export default GeofencesPage;
