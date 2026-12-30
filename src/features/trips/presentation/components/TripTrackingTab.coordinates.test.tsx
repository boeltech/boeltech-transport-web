import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { StopType, TripStatus, type TripStop } from "@features/trips/domain";

import { trackingCopy } from "../copy";
import { TripTrackingTab } from "./TripTrackingTab";

const mocks = vi.hoisted(() => ({
  timeline: { current: undefined as unknown },
  geolocation: { mapboxPublicToken: "token" },
  mapView: vi.fn(),
}));

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return { default: { ...actual.default, geolocation: mocks.geolocation } };
});

vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  usePermissions: () => ({ hasPermission: () => false }),
  useRole: () => "contador",
}));

vi.mock("@features/trips/application", async (importOriginal) => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    ...(await importOriginal<typeof import("@features/trips/application")>()),
    useTripTimeline: () => ({
      data: mocks.timeline.current,
      isLoading: false,
      isError: false,
      isFetching: false,
      dataUpdatedAt: Date.now(),
      refetch: vi.fn(),
    }),
    useSyncTripDetailOnTimelineEvents: () => vi.fn(),
    useUpdateCargo: mutation,
    useCompleteTripCargoMovement: mutation,
  };
});

vi.mock("./trip-tracking/TripTrackingMapView", () => ({
  TripTrackingMapView: (props: unknown) => {
    mocks.mapView(props);
    return <div data-testid="map-view" />;
  },
}));

const stop = (id: string, sequenceOrder: number, type: string, lat: number) =>
  ({
    id,
    sequenceOrder,
    stopType: [type],
    locationName: `Lugar ${id}`,
    address: "",
    city: "",
    status: "pending",
    latitude: lat,
    longitude: -102,
    estimatedArrival: null,
    actualArrival: null,
    estimatedDeparture: null,
    actualDeparture: null,
  }) as unknown as TripStop;

function setTimeline(
  coords: Record<string, unknown>,
  lastKnownPosition: unknown = null,
) {
  mocks.timeline.current = {
    trip: {
      id: "trip-1",
      tripCode: "TRP-1",
      status: TripStatus.IN_PROGRESS,
      scheduledDeparture: null,
      scheduledArrival: null,
      actualDeparture: null,
      actualArrival: null,
      startMileage: null,
      endMileage: null,
      hasOpenIncident: false,
      totalDistRec: null,
    },
    progress: {
      stopsTotal: 2,
      stopsCompleted: 0,
      percentComplete: 0,
      distancePlannedKm: null,
      distanceActualKm: null,
      estimatedArrival: null,
    },
    stops: [
      stop("a", 1, StopType.ORIGIN, 21),
      stop("b", 2, StopType.DESTINATION, 25),
    ],
    events: [
      {
        id: "e1",
        tenantId: "t",
        tripId: "trip-1",
        stopId: "a",
        eventType: "stop_arrived",
        eventCategory: "operational",
        occurredAt: new Date("2026-12-28T20:30:00Z"),
        recordedAt: new Date("2026-12-28T20:30:00Z"),
        mileage: null,
        payload: {},
        notes: null,
        capturedBy: null,
        capturedByName: null,
        capturedVia: "web",
        idempotencyKey: null,
        ...coords,
      },
    ],
    statusHistory: [],
    map: { routeGeojson: null, lastKnownPosition },
  };
}

const renderTab = () =>
  render(
    <MemoryRouter>
      <TripTrackingTab
        tripId="trip-1"
        tripCode="TRP-1"
        status={TripStatus.IN_PROGRESS}
      />
    </MemoryRouter>,
  );

describe("Seguimiento — coordenadas de eventos por permiso", () => {
  beforeEach(() => {
    mocks.mapView.mockClear();
    mocks.geolocation.mapboxPublicToken = "token";
  });

  it.each([
    ["null", { latitude: null, longitude: null, accuracyMeters: null }],
    ["ausentes", {}],
  ])("coordenadas %s: quedan las paradas, sin rastro de ubicación", async (_c, coords) => {
    setTimeline(coords);
    const { container } = renderTab();

    expect(await screen.findByTestId("map-view")).toBeInTheDocument();
    expect(mocks.mapView.mock.lastCall?.[0]).toMatchObject({
      stops: [{ id: "a" }, { id: "b" }],
      lastKnownPosition: null,
    });
    expect(screen.getByText(trackingCopy.sheet.mapLegendStop)).toBeInTheDocument();
    for (const text of [
      trackingCopy.sheet.mapLegendEvent,
      trackingCopy.sheet.lastKnownPosition,
      trackingCopy.hint.timelineLocationSaved,
    ]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(container.querySelector("#tracking-bitacora")).toHaveTextContent(
      "Lugar a",
    );
  });

  it("sin mapa disponible: lista las paradas y omite la última posición", () => {
    mocks.geolocation.mapboxPublicToken = "";
    setTimeline({});
    renderTab();

    expect(
      screen.getByText(trackingCopy.sheet.mapFallbackStopsTitle),
    ).toBeInTheDocument();
    expect(screen.getByText("21.000000, -102.000000")).toBeInTheDocument();
    expect(
      screen.queryByText(trackingCopy.sheet.mapFallbackLastKnown),
    ).not.toBeInTheDocument();
  });

  it("con permiso se conservan evento, leyendas y última posición", async () => {
    setTimeline(
      { latitude: 22, longitude: -101, accuracyMeters: 10 },
      {
        latitude: 22,
        longitude: -101,
        accuracyMeters: 10,
        occurredAt: new Date("2026-12-28T20:30:00Z"),
        eventId: "e1",
      },
    );
    renderTab();

    expect(await screen.findByTestId("map-view")).toBeInTheDocument();
    for (const text of [
      trackingCopy.sheet.mapLegendEvent,
      trackingCopy.sheet.lastKnownPosition,
      trackingCopy.hint.timelineLocationSaved,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});
