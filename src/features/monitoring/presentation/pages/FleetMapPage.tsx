import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { config } from "@shared/config";
import { useMediaQuery } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { useFleetUnreadAlerts } from "../../application";
import type { FleetVehiclePosition, GpsAlert } from "../../domain";
import {
  FleetBottomSheet,
  type FleetSheetSize,
} from "../components/FleetBottomSheet";
import { FleetMapView, type FleetSelection } from "../components/FleetMapView";
import { FleetPanel, type FleetPanelProps } from "../components/FleetPanel";
import type { FleetPanelNoticeProps } from "../components/FleetPanelNotice";
import { monitoringCopy } from "../copy/monitoringCopy";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { useFleetTracking } from "../hooks/useFleetTracking";
import {
  buildFleetUnits,
  countFleetSignals,
  filterFleetUnits,
  searchFleetUnits,
  type FleetFilter,
} from "../utils/fleetUnits";
import { focusByAttribute } from "../utils/focusByAttribute";
import { formatClockTime, isSameDay } from "../utils/formatClockTime";
import { formatRelativeTime } from "../utils/formatRelativeTime";

const NO_POSITIONS: FleetVehiclePosition[] = [];
const NO_ALERTS: GpsAlert[] = [];
const PANEL_ID = "fleet-panel";

type UnitElement = "row" | "marker" | "detail";

const UNIT_ATTRIBUTE: Record<UnitElement, string> = {
  row: "data-fleet-row",
  marker: "data-fleet-marker-unit",
  detail: "data-fleet-detail",
};

function focusUnitElement(
  root: HTMLElement | null,
  kind: UnitElement,
  vehicleId: string,
): boolean {
  return focusByAttribute(root, UNIT_ATTRIBUTE[kind], vehicleId, {
    preventScroll: kind === "marker",
  });
}

/** «hace 15 min» no se parte entre renglones. */
function withoutBreaks(text: string): string {
  return text.replaceAll(" ", "\u00a0");
}

export function FleetMapPage() {
  const copy = monitoringCopy.fleet;
  const mapboxToken = config.geolocation.mapboxPublicToken;
  const {
    canUseModule,
    data,
    nowMs,
    notEntitled,
    disabled,
    trackingDown,
    rechecking,
    hasNoData,
    refetch,
  } = useFleetTracking();
  const [searchParams, setSearchParams] = useSearchParams();
  const entryVehicleId = searchParams.get("vehicleId");

  const isMobile = useMediaQuery("(max-width: 767px)");
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  /** `undefined`: aún manda la unidad de la dirección; `null`: se cerró la ficha. */
  const [picked, setPicked] = useState<FleetSelection | null>();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FleetFilter>("all");
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetSize, setSheetSize] = useState<FleetSheetSize>("half");
  const [mapFailed, setMapFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pickedOnMapRef = useRef(false);
  /** Elemento que recibe el foco cuando termine de pintarse. */
  const pendingFocusRef = useRef<{ kind: UnitElement; id: string } | null>(null);

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    pendingFocusRef.current = null;
    focusUnitElement(rootRef.current, pending.kind, pending.id);
  });

  const entrySelection = useMemo(
    () => (entryVehicleId ? { vehicleId: entryVehicleId } : null),
    [entryVehicleId],
  );
  const selection = picked === undefined ? entrySelection : picked;

  const positions = data?.positions ?? NO_POSITIONS;
  const alertsQuery = useFleetUnreadAlerts({
    enabled:
      canUseModule &&
      positions.some((p) => (p.unreadAlertCount ?? 0) > 0),
  });
  const alerts = alertsQuery.data?.items ?? NO_ALERTS;

  const units = useMemo(
    () => buildFleetUnits({ positions, alerts, trackingDown, nowMs }),
    [positions, alerts, trackingDown, nowMs],
  );
  const matches = useMemo(
    () => searchFleetUnits(units, search),
    [units, search],
  );
  // Con el rastreo caído no hay filtros: todas son última posición conocida.
  const activeFilter = trackingDown ? "all" : filter;
  const mapUnits = useMemo(
    () =>
      filterFleetUnits(matches, activeFilter).filter((unit) => unit.hasLocation),
    [matches, activeFilter],
  );

  const refresh = () => {
    void refetch();
    if (alertsQuery.isEnabled) void alertsQuery.refetch();
  };
  const select = (vehicleId: string, onMap: boolean) => {
    pickedOnMapRef.current = onMap;
    setPicked({ vehicleId });
    if (onMap) setPanelOpen(true);
    if (!isMobile) return;
    if (sheetSize === "full") setSheetSize("half");
    // En celular la fila elegida cambia de lugar y perdería el foco.
    if (!onMap) pendingFocusRef.current = { kind: "row", id: vehicleId };
  };
  const openDetail = (vehicleId: string) => {
    if (isMobile && sheetSize !== "half") {
      pendingFocusRef.current = { kind: "detail", id: vehicleId };
      setSheetSize("half");
    } else {
      focusUnitElement(rootRef.current, "detail", vehicleId);
    }
  };
  const closeDetail = () => {
    if (!selection) return;
    const { vehicleId } = selection;
    // El marcador se enfoca antes: si vuelve a un grupo, el mapa pasa el foco al grupo.
    const isBackOnMap =
      pickedOnMapRef.current &&
      focusUnitElement(rootRef.current, "marker", vehicleId);
    if (!isBackOnMap) pendingFocusRef.current = { kind: "row", id: vehicleId };
    setPicked(null);
    if (searchParams.has("vehicleId")) {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete("vehicleId");
          return next;
        },
        { replace: true },
      );
    }
  };
  useEscapeToClose(rootRef, selection != null, closeDetail);

  const lastData = data
    ? {
        since: isSameDay(data.fetchedAt, nowMs)
          ? copy.context.sinceTime(formatClockTime(data.fetchedAt, nowMs))
          : copy.context.sinceDate(formatClockTime(data.fetchedAt, nowMs)),
        relative: formatRelativeTime(data.fetchedAt, nowMs).toLowerCase(),
      }
    : null;

  let notice: FleetPanelNoticeProps | null = null;
  if (notEntitled) notice = { title: copy.errorNotEntitled };
  else if (disabled) notice = { title: copy.errorDisabled };
  else if (trackingDown && !rechecking && lastData) {
    notice = {
      title: copy.trackingDownTitle,
      body: copy.trackingDownBody(
        lastData.since,
        withoutBreaks(lastData.relative),
      ),
      onRetry: refresh,
    };
  } else if (hasNoData) {
    notice = {
      title: copy.errorTitle,
      body: copy.errorBody,
      onRetry: refresh,
    };
  }

  const panelState: FleetPanelProps["state"] = data
    ? units.length === 0
      ? "empty"
      : "ready"
    : hasNoData
      ? "error"
      : "loading";

  const counts = countFleetSignals(units);
  let context: string | null = null;
  if (trackingDown && lastData) {
    context = [
      copy.linked(units.length),
      copy.context.noNewDataSince(lastData.since),
    ].join(" · ");
  } else if (lastData) {
    context = [
      copy.context.online(counts.online),
      copy.context.stale(counts.stale),
      copy.context.offline(counts.offline),
      counts.waiting > 0 ? copy.context.waiting(counts.waiting) : null,
      withoutBreaks(copy.context.fetched(lastData.relative)),
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (!hasNoData) {
    context = copy.context.loading;
  } else if (!notEntitled && !disabled) {
    context = copy.context.noConnection;
  }

  const panel = (size: FleetPanelProps["size"]) => (
    <FleetPanel
      size={size}
      state={panelState}
      total={units.length}
      matches={matches}
      search={search}
      filter={activeFilter}
      selectedId={selection?.vehicleId ?? null}
      notice={notice}
      trackingDown={trackingDown}
      rechecking={rechecking}
      nowMs={nowMs}
      onSearchChange={setSearch}
      onFilterChange={setFilter}
      onSelect={(vehicleId) => select(vehicleId, false)}
      onOpenDetail={openDetail}
      onCloseDetail={closeDetail}
    />
  );
  const showSidePanel = !isMobile && (isDesktop || panelOpen);

  return (
    <div
      ref={rootRef}
      className="flex h-full flex-col overflow-hidden bg-background text-foreground"
      data-testid="fleet-map-page"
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
            data-testid="fleet-panel-toggle"
          >
            {panelOpen ? copy.collapsePanel : copy.expandPanel}
          </Button>
        ) : null}
        {isMobile ? null : (
          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            disabled={!canUseModule}
          >
            {copy.refresh}
          </Button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1 bg-muted">
          {mapboxToken && !mapFailed ? (
            <FleetMapView
              token={mapboxToken}
              units={mapUnits}
              selection={selection}
              compact={isMobile}
              onSelect={(vehicleId) => select(vehicleId, true)}
              onUnavailable={() => setMapFailed(true)}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-3">
              <div
                role="status"
                className="flex w-[280px] flex-col items-center gap-2 rounded-lg border border-border bg-card p-5 text-center max-md:p-3"
                data-testid="fleet-map-unavailable"
              >
                <p className="text-sm font-semibold">
                  {copy.mapUnavailableTitle}
                </p>
                {data && !trackingDown ? (
                  <p className="text-[13px] text-muted-foreground">
                    {copy.mapUnavailableBody}
                  </p>
                ) : null}
                {mapboxToken ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-1 max-md:h-11"
                    onClick={() => setMapFailed(false)}
                  >
                    {copy.retry}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {isMobile ? (
          <FleetBottomSheet size={sheetSize} onSizeChange={setSheetSize}>
            {panel(sheetSize)}
          </FleetBottomSheet>
        ) : null}
        {showSidePanel ? (
          <aside
            id={PANEL_ID}
            aria-label={copy.panelTitle}
            className="flex w-80 shrink-0 flex-col border-l border-border bg-card"
          >
            {panel("side")}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export default FleetMapPage;
