import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { FleetVehiclePosition } from "../../domain";
import { SETTLE_MS } from "../hooks/usePageClock";
import { FleetMapPage } from "./FleetMapPage";

const { getFleetPositions, toast } = vi.hoisted(() => ({
  getFleetPositions: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("sonner", () => ({ toast }));
vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: { getFleetPositions },
}));
vi.mock("@features/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/billing")>()),
  useEntitlement: () => ({ state: "active" }),
}));
vi.mock("@shared/config", () => ({
  config: {
    geolocation: { mapboxPublicToken: "pk.test" },
    api: { baseUrl: "http://localhost:3000/api/v1", timeout: 30000, headers: {} },
  },
}));
vi.mock("../components/FleetMapView", () => ({
  FleetMapView: ({
    units,
  }: {
    units: { id: string; signal: string; courseDeg: number | null }[];
  }) => (
    <output data-testid="map">
      {units.map((u) => `${u.signal}:${u.courseDeg}`).join()}
    </output>
  ),
}));

const START = new Date("2027-01-12T14:20:00-06:00").getTime();
const MINUTE = 60_000;
const NOTICE = "El rastreo no responde";
let hidden = false;

function response() {
  const at = new Date().toISOString();
  return {
    positions: [
      {
        vehicleId: "A",
        vehicleEconomicNumber: "ECO-205",
        latitude: 25.54,
        longitude: -100.95,
        speedKmh: 78,
        courseDeg: 90,
        recordedAt: at,
        status: "online",
        movementStatus: "moving",
        batteryPct: 87,
        odometerKm: 84512,
        address: "Ramos Arizpe",
        unreadAlertCount: 0,
      } as FleetVehiclePosition,
    ],
    summary: {},
    fetchedAt: at,
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const never = () => new Promise(() => {});
const page = () => screen.getByTestId("fleet-map-page");
const notice = () => screen.queryByTestId("fleet-panel-notice");
const setOnline = (online: boolean) =>
  act(async () => onlineManager.setOnline(online));

function setHidden(value: boolean) {
  hidden = value;
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
}

async function openPage({ pick = true } = {}) {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter>
        <FleetMapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await wait(SETTLE_MS + 1_000);
  if (pick) fireEvent.click(screen.getByTestId("fleet-panel-row-A"));
}

function expectCurrent() {
  expect(screen.getByTestId("fleet-panel-row-A")).toHaveTextContent("78 km/h");
  expect(screen.getByTestId("map")).toHaveTextContent("moving:90");
  expect(screen.getByTestId("fleet-unit-detail-time")).toHaveTextContent(
    /^Datos de las/,
  );
  expect(notice()).toBeNull();
}

function expectLastKnown() {
  expect(page()).not.toHaveTextContent("km/h");
  expect(screen.getByTestId("map")).toHaveTextContent("offline:null");
  expect(screen.getByTestId("fleet-unit-detail-time")).toHaveTextContent(
    /^Último dato: 14:2\d · hace/,
  );
  expect(page()).toHaveTextContent("Última dirección aproximada");
  expect(page()).toHaveTextContent("Últimas coordenadas");
  expect(page()).toHaveTextContent("Sin datos nuevos desde las 14:2");
}

describe("FleetMapPage — dato que deja de ser actual", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: START });
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() =>
      hidden ? "hidden" : "visible",
    );
    hidden = false;
    vi.clearAllMocks();
    getFleetPositions.mockReset().mockImplementation(async () => response());
  });
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sin red con datos previos: última posición, y al volver la red se recupera", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await openPage();
    expectCurrent();

    await setOnline(false);
    await wait(30_000);
    expectLastKnown();
    expect(notice()).toHaveTextContent(NOTICE);
    expect(getFleetPositions).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("fleet-unit-detail-copy"));
    await wait(0);
    expect(toast.success.mock.calls[0][0]).toMatch(
      /^Coordenadas copiadas\. Son de las 14:20, hace/,
    );
    vi.unstubAllGlobals();

    await wait(40 * MINUTE);
    expectLastKnown();
    await setOnline(true);
    await wait(0);
    expectCurrent();
  });

  it("respuesta que no llega: a los 2 min deja de ser actual y se recupera al llegar", async () => {
    await openPage();
    let answer = () => {};
    getFleetPositions.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(response()))),
    );
    await wait(MINUTE);
    expectCurrent();

    await wait(90_000);
    expectLastKnown();
    expect(notice()).toHaveTextContent(NOTICE);
    // La revisión por antigüedad se une a la consulta en curso.
    expect(getFleetPositions).toHaveBeenCalledTimes(2);

    await act(async () => answer());
    await wait(0);
    expectCurrent();
  });

  it("sin red y sin datos previos: aviso con salida, y carga al volver la red", async () => {
    onlineManager.setOnline(false);
    await openPage({ pick: false });
    expect(notice()).toHaveTextContent("No hay posiciones para mostrar.");
    expect(page()).toHaveTextContent("Sin conexión con el rastreo");
    expect(page()).not.toHaveTextContent("Cargando");
    expect(getFleetPositions).not.toHaveBeenCalled();

    await setOnline(true);
    await wait(0);
    expect(screen.getByTestId("fleet-panel-row-A")).toBeInTheDocument();
    expect(notice()).toBeNull();
  });

  it("vuelta de pestaña oculta: sin velocidad vieja y sin acusar al rastreo si responde pronto", async () => {
    await openPage();
    act(() => setHidden(true));
    await wait(20 * MINUTE);
    expect(getFleetPositions).toHaveBeenCalledTimes(1);

    let answer = () => {};
    getFleetPositions.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(response()))),
    );
    // Sin `act`: lo que importa es lo que ya está pintado al terminar el evento.
    setHidden(false);
    expectLastKnown();
    expect(page()).not.toHaveTextContent(NOTICE);
    expect(page()).toHaveTextContent("No son datos actuales.");

    await wait(2_000);
    expect(getFleetPositions).toHaveBeenCalledTimes(2);
    expect(page()).not.toHaveTextContent(NOTICE);
    await act(async () => answer());
    await wait(0);
    expectCurrent();
  });

  it("vuelta de pestaña oculta sin respuesta: el aviso sale tras el plazo", async () => {
    await openPage();
    act(() => setHidden(true));
    await wait(20 * MINUTE);
    getFleetPositions.mockImplementation(never);
    act(() => setHidden(false));
    await wait(SETTLE_MS + 1_000);
    expectLastKnown();
    expect(notice()).toHaveTextContent(NOTICE);
  });

  it("computadora suspendida sin cambio de pestaña: se nota al primer segundo y consulta sola", async () => {
    await openPage();
    getFleetPositions.mockImplementation(never);
    vi.setSystemTime(Date.now() + 60 * MINUTE);
    await wait(1_000);
    expectLastKnown();
    expect(page()).not.toHaveTextContent(NOTICE);
    expect(getFleetPositions).toHaveBeenCalledTimes(2);
  });

  it("si la caída cruza la medianoche: «desde el» en franja y aviso", async () => {
    vi.setSystemTime(new Date("2027-01-10T23:50:00-06:00"));
    await openPage();
    await setOnline(false);
    await wait(20 * MINUTE);
    expect(notice()).toHaveTextContent(/desde el 10 ene.?, 23:50, hace/);
    expect(page()).toHaveTextContent(/desde el 10 ene.?, 23:50/);
    expect(page()).not.toHaveTextContent("desde las 10");
  });
});
