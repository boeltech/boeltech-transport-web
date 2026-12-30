import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { FleetMapPage } from "../pages/FleetMapPage";
import { FleetMapView } from "./FleetMapView";
import { MAP_LOAD_STALL_MS } from "./watchMapLoad";

type Listener = () => void;

const { maps } = vi.hoisted(() => ({
  maps: [] as { fire: (event: string) => void }[],
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private readonly listeners = new Map<string, Set<Listener>>();
    readonly touchZoomRotate = { disableRotation: () => {} };
    constructor() {
      maps.push(this);
    }
    on(event: string, listener: Listener) {
      const set = this.listeners.get(event) ?? new Set();
      this.listeners.set(event, set.add(listener));
    }
    once(event: string, listener: Listener) {
      this.on(event, listener);
    }
    off(event: string, listener: Listener) {
      this.listeners.get(event)?.delete(listener);
    }
    fire(event: string) {
      [...(this.listeners.get(event) ?? [])].forEach((listener) => listener());
    }
    addControl() {}
    getZoom() {
      return 5;
    }
    resize() {}
    remove() {}
  }
  return { default: { Map: FakeMap, AttributionControl: class {} } };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));
vi.mock("@shared/geolocation/application/hooks/useMapboxStyle", () => ({
  useMapboxStyle: () => "mapbox://styles/test",
}));
vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: {
    getFleetPositions: () =>
      Promise.resolve({ positions: [], summary: {}, fetchedAt: "" }),
  },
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

const onUnavailable = vi.fn();
let hidden = false;

function renderView() {
  return render(
    <FleetMapView
      token="pk.test"
      units={[]}
      selection={null}
      compact={false}
      onSelect={vi.fn()}
      onUnavailable={onUnavailable}
    />,
  );
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fire = (event: string) => act(() => maps.at(-1)!.fire(event));

function setHidden(value: boolean) {
  hidden = value;
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("FleetMapView — carga que no avanza", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    hidden = false;
    maps.length = 0;
    onUnavailable.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("avisa una vez a los 20 s sin eventos", async () => {
    renderView();
    await wait(MAP_LOAD_STALL_MS - 1);
    expect(onUnavailable).not.toHaveBeenCalled();
    await wait(1);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    await wait(MAP_LOAD_STALL_MS * 2);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("cada avance reinicia el conteo", async () => {
    renderView();
    for (let i = 0; i < 4; i += 1) {
      await wait(MAP_LOAD_STALL_MS - 1);
      fire("data");
    }
    expect(onUnavailable).not.toHaveBeenCalled();
    await wait(MAP_LOAD_STALL_MS);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("después de load nunca avisa, aunque lleguen más datos", async () => {
    renderView();
    fire("load");
    fire("data");
    await wait(MAP_LOAD_STALL_MS * 3);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("no corre con la pestaña oculta y empieza de cero al volver", async () => {
    renderView();
    await wait(MAP_LOAD_STALL_MS - 1);
    setHidden(true);
    fire("data");
    await wait(MAP_LOAD_STALL_MS * 3);
    expect(onUnavailable).not.toHaveBeenCalled();

    setHidden(false);
    await wait(MAP_LOAD_STALL_MS - 1);
    expect(onUnavailable).not.toHaveBeenCalled();
    await wait(1);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("no avisa tras desmontar", async () => {
    renderView().unmount();
    await wait(MAP_LOAD_STALL_MS * 2);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("un error previo al estilo avisa y cancela el conteo", async () => {
    renderView();
    fire("error");
    await wait(MAP_LOAD_STALL_MS * 2);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("«Reintentar» en la página crea otro mapa con el conteo en cero", async () => {
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter>
          <FleetMapPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await wait(MAP_LOAD_STALL_MS);
    expect(screen.getByTestId("fleet-map-unavailable")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(maps).toHaveLength(2);
    await wait(MAP_LOAD_STALL_MS - 1);
    expect(screen.getByTestId("fleet-map-view")).toBeInTheDocument();
    await wait(1);
    expect(screen.getByTestId("fleet-map-unavailable")).toBeInTheDocument();
  });
});
