import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, useMatch, useNavigate, useParams } from "react-router-dom";
import { config } from "@shared/config";
import { useMediaQuery } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { Button } from "@shared/ui/button";
import { UnsavedChangesDialog } from "@shared/ui/form/UnsavedChangesDialog";
import { useGeofences, useGpsAlertSettings } from "../../application";
import {
  GEOFENCE_NEW_PATH,
  geofenceEditPath,
  geofencePath,
  GEOFENCES_PATH,
  geofenceVisitsPath,
  type FleetVehiclePosition,
  type Geofence,
} from "../../domain";
import { DeleteGeofenceDialog } from "../components/DeleteGeofenceDialog";
import {
  FleetBottomSheet,
  type FleetSheetSize,
} from "../components/FleetBottomSheet";
import type { FleetPanelNoticeProps } from "../components/FleetPanelNotice";
import { GeofenceActionsMenu } from "../components/GeofenceActionsMenu";
import { GeofenceDetail, type GeofenceHereNow } from "../components/GeofenceDetail";
import { GeofenceForm } from "../components/GeofenceForm";
import { GeofenceFormNotice } from "../components/GeofenceFormNotice";
import { GeofenceMapView } from "../components/GeofenceMapView";
import { GeofenceRecentVisits } from "../components/GeofenceRecentVisits";
import { GeofencePanel, type GeofencePanelProps } from "../components/GeofencePanel";
import { LongStopOffer } from "../components/LongStopOffer";
import { monitoringCopy } from "../copy/monitoringCopy";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { isGpsDisabledError, useFleetTracking } from "../hooks/useFleetTracking";
import { useGeofenceEditor } from "../hooks/useGeofenceEditor";
import { buildFleetUnits, type FleetUnit } from "../utils/fleetUnits";
import { focusByAttribute } from "../utils/focusByAttribute";
import {
  geofencesContext,
  searchGeofences,
  sortGeofences,
} from "../utils/geofenceList";
import { countGeofencePresence } from "../utils/geofencePresence";
import { isModuleNotEntitledError } from "../utils/isModuleNotEntitledError";
import { SHOW_LONG_STOP_OFFER } from "../utils/longStopOffer";

const NO_GEOFENCES: Geofence[] = [];
const NO_POSITIONS: FleetVehiclePosition[] = [];
const NO_UNITS: FleetUnit[] = [];
const PANEL_ID = "geofence-panel";

const ROW = "data-geofence-row";
const MARKER = "data-geofence-marker";
const DETAIL = "data-geofence-detail";
const MENU = "data-geofence-menu";
const CREATE = "data-geofence-create";

/** Lista, mapa, ficha y formulario. Lo que se ve vive en la dirección. */
export function GeofencesPage() {
  const copy = monitoringCopy.geofences;
  const fleetCopy = monitoringCopy.fleet;
  const mapboxToken = config.geolocation.mapboxPublicToken;
  const { geofenceId: selectedId = null } = useParams();
  const isNewPath = useMatch(GEOFENCE_NEW_PATH) != null;
  const isEditPath = useMatch(`${GEOFENCES_PATH}/:geofenceId/edit`) != null;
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
  const [mapReady, setMapReady] = useState(false);
  /** La que se va a eliminar. Las cifras esperan a la consulta que sale al abrir. */
  const [removing, setRemoving] = useState<{
    readonly geofence: Geofence;
    readonly answer: "waiting" | "ok" | "failed";
  } | null>(null);
  const removedRef = useRef(false);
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

  const isMapAvailable = Boolean(mapboxToken) && !mapFailed;
  const canManage = canEdit && !isMobile;
  let mode: "create" | "edit" | null = null;
  if (canEdit && isNewPath) mode = "create";
  else if (canEdit && isEditPath) mode = "edit";
  const editor = useGeofenceEditor({
    // En celular no se muestra, pero lo escrito sigue ahí si la ventana vuelve a crecer.
    mode,
    geofenceId: selectedId,
    list: query.data ?? null,
    isMapReady: isMapAvailable && mapReady,
    reload: async () => {
      const result = await query.refetch();
      return result.isError ? null : (result.data ?? null);
    },
    onSaved: (geofenceId) => {
      setSearch("");
      setPickCount((count) => count + 1);
      navigate(geofencePath(geofenceId), { replace: true });
    },
  });
  const { session } = editor;
  const isFormOpen = mode != null && session != null && !isMobile;

  // Al cerrar el formulario el foco va a la ficha o, si no hay, al botón que lo abrió.
  const wasFormOpenRef = useRef(false);
  useEffect(() => {
    const wasFormOpen = wasFormOpenRef.current;
    wasFormOpenRef.current = isFormOpen;
    if (!wasFormOpen || isFormOpen) return;
    if (selectedId) focusByAttribute(rootRef.current, DETAIL, selectedId);
    else focusByAttribute(rootRef.current, CREATE, "");
  }, [isFormOpen, selectedId]);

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

  // Sin clientes, cada descarga larga avisaría: hacen falta los dos tipos.
  const canOfferLongStop =
    SHOW_LONG_STOP_OFFER &&
    canManage &&
    geofences.some((g) => g.type === "yard") &&
    geofences.some((g) => g.type === "client");
  const alertSettings = useGpsAlertSettings({
    enabled: canUseModule && canOfferLongStop,
  });
  const longStop = alertSettings.data?.settings.find(
    (s) => s.alertType === "long_stop",
  );
  const offer =
    canOfferLongStop && longStop?.enabled === false && longStop.thresholdValue ? (
      <LongStopOffer
        thresholdMinutes={longStop.thresholdValue}
        canTurnOn={hasPermission("gps_tracking", "admin")}
        onClosed={() => {
          if (matches[0]) focusByAttribute(rootRef.current, ROW, matches[0].id);
        }}
      />
    ) : null;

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
  useEscapeToClose(rootRef, selectedId != null && !isFormOpen, closeDetail);

  const cancelForm = () => {
    setPickCount((count) => count + 1);
    navigate(selectedId ? geofencePath(selectedId) : GEOFENCES_PATH, {
      replace: true,
    });
  };
  const leaveToList = () => {
    editor.allowLeave();
    navigate(GEOFENCES_PATH, { replace: true });
  };
  const openRemoval = async (geofence: Geofence) => {
    removedRef.current = false;
    const opening = { geofence, answer: "waiting" } as const;
    setRemoving(opening);
    const { isError } = await tracking.refetch();
    // Si se cerró y se abrió otra, esta respuesta ya no es la suya.
    setRemoving((current) =>
      current === opening
        ? { geofence, answer: isError ? "failed" : "ok" }
        : current,
    );
  };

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
        recentVisits={
          <GeofenceRecentVisits geofence={selected} nowMs={nowMs} />
        }
        menu={
          canManage ? (
            <GeofenceActionsMenu
              geofenceId={selected.id}
              onRemove={() => void openRemoval(selected)}
            />
          ) : null
        }
        onEdit={
          canManage ? () => navigate(geofenceEditPath(selected.id)) : undefined
        }
        editDisabled={!isMapAvailable}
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

  let removalPresence = hereNow;
  if (removing?.answer === "waiting") removalPresence = { kind: "loading" };
  else if (removing?.answer === "failed") {
    removalPresence = { kind: "trackingDown" };
  }

  let title: string = copy.title;
  if (isFormOpen) {
    title = session.base ? copy.form.editTitle(session.base.name) : copy.create;
  }
  let context: string | null = null;
  if (isFormOpen) context = null;
  else if (query.data) context = geofencesContext(geofences);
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
      offer={offer}
      detail={detail}
      onSearchChange={setSearch}
      onSelect={(geofenceId) => select(geofenceId, false)}
      onOpenDetail={openDetail}
      onCreate={canManage ? () => navigate(GEOFENCE_NEW_PATH) : undefined}
      createDisabled={!isMapAvailable}
    />
  );
  const showSidePanel = !isMobile && (isDesktop || panelOpen || isFormOpen);

  let sideContent = panel("side");
  if (isFormOpen && session.isFull) {
    sideContent = (
      <div className="p-4">
        <GeofenceFormNotice
          role="alert"
          testId="geofence-limit"
          action={
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-foreground"
              onClick={cancelForm}
            >
              {copy.backToList}
            </Button>
          }
        >
          <p>{copy.form.limit(editor.limit)}</p>
        </GeofenceFormNotice>
      </div>
    );
  } else if (isFormOpen) {
    sideContent = (
      <GeofenceForm
        key={session.id}
        editor={editor}
        onCancel={cancelForm}
        onBackToList={leaveToList}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      className="flex h-full flex-col overflow-hidden bg-background text-foreground"
      data-testid="geofences-page"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-4 py-2 md:px-6 md:py-3">
        <div className="mr-auto min-w-0">
          <h1 className="truncate text-xl font-bold leading-[26px] md:text-2xl md:leading-8">
            {title}
          </h1>
          <p className="min-h-[18px] text-xs leading-[18px] tabular-nums text-muted-foreground md:mt-0.5 md:text-[13px]">
            {context}
          </p>
        </div>
        {!isMobile && !isDesktop && !isFormOpen ? (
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
        {isFormOpen ? null : (
          <Button
            asChild
            variant="outline"
            className="shrink-0 max-md:h-11 max-md:px-3"
          >
            <Link to={geofenceVisitsPath()} data-testid="geofences-view-visits">
              {monitoringCopy.visits.title}
            </Link>
          </Button>
        )}
        {canManage && !isFormOpen ? (
          <Button
            type="button"
            disabled={!isMapAvailable || state === "error"}
            onClick={() => navigate(GEOFENCE_NEW_PATH)}
            {...{ [CREATE]: "" }}
          >
            {copy.create}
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
              form={isFormOpen ? editor.map : null}
              compact={isMobile}
              hideNames={isMobile && sheetSize === "full"}
              onSelect={(geofenceId) => select(geofenceId, true)}
              onPointChange={editor.placePoint}
              onReady={() => setMapReady(true)}
              onUnavailable={() => {
                setMapFailed(true);
                setMapReady(false);
              }}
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
            {sideContent}
          </aside>
        ) : null}
      </div>

      {removing ? (
        <DeleteGeofenceDialog
          geofence={removing.geofence}
          presence={removalPresence}
          nowMs={nowMs}
          onClose={() => setRemoving(null)}
          onRemoved={() => {
            removedRef.current = true;
            setRemoving(null);
            navigate(GEOFENCES_PATH, { replace: true });
          }}
          onReturnFocus={() => {
            if (removedRef.current) {
              focusByAttribute(rootRef.current, CREATE, "");
            } else {
              focusByAttribute(rootRef.current, MENU, removing.geofence.id);
            }
          }}
        />
      ) : null}
      <UnsavedChangesDialog blocker={editor.blocker} />
      {/* Rutas hijas sin contenido: solo revisan el permiso de crear y editar. */}
      <Outlet />
    </div>
  );
}

export default GeofencesPage;
