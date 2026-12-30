import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { FleetVehiclePosition } from "../../domain";
import { FleetMapPage } from "./FleetMapPage";

const { getFleetPositions, reverseGeocode, toast } = vi.hoisted(() => ({
  getFleetPositions: vi.fn(),
  reverseGeocode: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("sonner", () => ({ toast }));
vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: {
    getFleetPositions,
    reverseGeocode,
    getAlerts: () => Promise.resolve({ items: [] }),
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
vi.mock("../components/FleetMapView", () => ({
  FleetMapView: ({
    units,
    onSelect,
  }: {
    units: { id: string }[];
    onSelect: (id: string) => void;
  }) =>
    units.map(({ id }) => (
      <button
        key={id}
        type="button"
        data-fleet-marker-unit={id}
        onClick={() => onSelect(id)}
      >
        Marcador {id}
      </button>
    )),
}));

function vehicle(
  id: string,
  overrides: Partial<FleetVehiclePosition> = {},
): FleetVehiclePosition {
  return {
    vehicleId: id,
    vehicleEconomicNumber: id,
    vehiclePlate: `EJ-${id}`,
    vehicleBrand: "Kenworth",
    vehicleModel: "T680",
    imei: "000000000000000",
    latitude: 25.54,
    longitude: -100.95,
    altitudeM: null,
    speedKmh: 78,
    courseDeg: 90,
    recordedAt: new Date().toISOString(),
    source: "traccar",
    stale: false,
    status: "online",
    movementStatus: "moving",
    satellites: null,
    batteryPct: 87,
    phone: null,
    odometerKm: 84512,
    address: `Calle de ${id}`,
    addressStatus: "ok",
    unreadAlertCount: 0,
    ...overrides,
  };
}

function mockFleet(...positions: FleetVehiclePosition[]) {
  getFleetPositions.mockImplementation(() =>
    Promise.resolve({
      positions,
      summary: { totalLinked: positions.length, online: 0, stale: 0, offline: 0 },
      fetchedAt: new Date().toISOString(),
    }),
  );
}

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

let client: QueryClient;

async function renderPage(entry = "/monitoring/fleet") {
  const user = userEvent.setup();
  client = createTestQueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <FleetMapPage />
        <Search />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByTestId("fleet-panel-row-A");
  return user;
}

const row = (id: string) => screen.getByTestId(`fleet-panel-row-${id}`);
const detail = () => screen.getByTestId("fleet-unit-detail");
const address = () => screen.getByTestId("fleet-unit-detail-address");

beforeEach(() => {
  vi.clearAllMocks();
  reverseGeocode.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("ficha de la unidad elegida", () => {
  it("elegir en la lista muestra los cuatro datos y las acciones", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage();
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();

    await user.click(row("A"));
    expect(screen.getByRole("region", { name: "Detalle de A" })).toBe(detail());
    expect(detail()).toHaveTextContent("Calle de A");
    expect(detail()).toHaveTextContent("25.54000, -100.95000");
    expect(detail()).toHaveTextContent("87%");
    expect(detail()).toHaveTextContent("84,512 kmNo es el del tablero");
    expect(
      within(detail()).getByRole("link", { name: "Ver historial" }),
    ).toHaveAttribute("href", "/monitoring/fleet/history/A");
    expect(reverseGeocode).not.toHaveBeenCalled();
  });

  it("batería y odómetro faltantes: «No disponible», con ayuda y sin nota", async () => {
    mockFleet(vehicle("A", { batteryPct: null, odometerKm: null }));
    const user = await renderPage();
    await user.click(row("A"));
    expect(screen.getByTestId("fleet-unit-detail-battery")).toHaveTextContent(
      "No disponible",
    );
    const odometer = screen.getByTestId("fleet-unit-detail-odometer");
    expect(odometer).toHaveTextContent("No disponible");
    expect(odometer).not.toHaveTextContent("No es el del tablero");
    expect(
      within(odometer).getByRole("button", {
        name: "Por qué puede faltar el odómetro",
      }),
    ).toBeInTheDocument();
    expect(detail()).not.toHaveTextContent(/\b0 ?(%|km)/);
  });

  it("sin ubicación: solo acciones, sin buscar dirección", async () => {
    mockFleet(
      vehicle("A", {
        status: "offline",
        recordedAt: null,
        latitude: null,
        longitude: null,
        address: null,
      }),
    );
    const user = await renderPage();
    await user.click(row("A"));
    expect(detail()).toHaveTextContent("Sin ubicación por ahora");
    expect(screen.queryByTestId("fleet-unit-detail-copy")).toBeNull();
    expect(
      within(detail()).getByRole("link", { name: "Ver vehículo" }),
    ).toBeInTheDocument();
    expect(reverseGeocode).not.toHaveBeenCalled();
  });
});

describe("dirección", () => {
  it("«ok» sin texto: la busca solo para la elegida y nunca muestra la de otra", async () => {
    mockFleet(
      vehicle("A", { address: null }),
      vehicle("B", { address: null, latitude: 19.5, longitude: -99.1 }),
    );
    const answers = new Map<number, (address: string | null) => void>();
    reverseGeocode.mockImplementation(
      (lat: number) =>
        new Promise((resolve) => {
          answers.set(lat, (text) => resolve({ address: text }));
        }),
    );
    const user = await renderPage();
    expect(reverseGeocode).not.toHaveBeenCalled();

    await user.click(row("A"));
    expect(address()).toHaveTextContent("Buscando dirección…");
    await act(async () => answers.get(25.54)!("Ramos Arizpe, México"));
    await waitFor(() => expect(address()).toHaveTextContent("Ramos Arizpe"));
    expect(address()).not.toHaveTextContent("México");

    await user.click(row("B"));
    expect(address()).toHaveTextContent("Buscando dirección…");
    expect(address()).not.toHaveTextContent("Ramos Arizpe");
    await act(async () => answers.get(19.5)!(null));
    await waitFor(() =>
      expect(address()).toHaveTextContent(
        "No se encontró la dirección. Usa las coordenadas.",
      ),
    );
  });

  it("un refresco con la misma posición no repite la consulta; otra posición sí", async () => {
    mockFleet(vehicle("A", { address: null }));
    reverseGeocode.mockResolvedValue({ address: "Ramos Arizpe" });
    const user = await renderPage();
    await user.click(row("A"));
    await waitFor(() => expect(address()).toHaveTextContent("Ramos Arizpe"));

    const refresh = screen.getByRole("button", { name: "Actualizar" });
    await user.click(refresh);
    await waitFor(() => expect(getFleetPositions).toHaveBeenCalledTimes(2));
    expect(reverseGeocode).toHaveBeenCalledTimes(1);

    reverseGeocode.mockReturnValue(new Promise(() => {}));
    mockFleet(vehicle("A", { address: null, latitude: 25.6 }));
    await user.click(refresh);
    await waitFor(() =>
      expect(address()).toHaveTextContent("Buscando dirección…"),
    );
    expect(reverseGeocode).toHaveBeenCalledTimes(2);
  });
});

describe("copiar coordenadas", () => {
  it("dato actual", async () => {
    mockFleet(vehicle("A"));
    const user = await renderPage();
    await user.click(row("A"));
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    expect(await navigator.clipboard.readText()).toBe("25.54000, -100.95000");
    expect(toast.success.mock.calls[0][0]).toBe("Coordenadas copiadas");
  });

  it("dato viejo: dice de cuándo es", async () => {
    mockFleet(
      vehicle("A", {
        status: "stale",
        recordedAt: new Date(Date.now() - 42 * 60_000).toISOString(),
      }),
    );
    const user = await renderPage();
    await user.click(row("A"));
    expect(detail()).toHaveTextContent("No son datos actuales.");
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    expect(toast.success.mock.calls[0][0]).toMatch(
      /^Coordenadas copiadas\. Son .+, hace 42 min\.$/,
    );
  });

  it("si falla, lo dice", async () => {
    mockFleet(vehicle("A"));
    const user = await renderPage();
    await user.click(row("A"));
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("x"));
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    await waitFor(() =>
      expect(toast.error.mock.calls[0][0]).toBe("No se pudieron copiar"),
    );
  });
});

describe("teclado, foco y cierre", () => {
  it("Enter en la fila elegida lleva a la ficha; Escape cierra y vuelve a la fila", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage();
    row("A").focus();
    await user.keyboard("{Enter}");
    expect(row("A")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(detail()).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
    expect(row("A")).toHaveFocus();
    expect(row("A")).toHaveAttribute("aria-pressed", "false");
  });

  it("si se eligió en el mapa, el foco vuelve al marcador", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Marcador B" }));
    await user.click(screen.getByRole("button", { name: "Cerrar detalle" }));
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
    expect(screen.getByRole("button", { name: "Marcador B" })).toHaveFocus();
  });

  it("cerrar quita también la unidad de la dirección y conserva lo demás", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage("/monitoring/fleet?vehicleId=A&x=1");
    await user.click(row("B"));
    await user.click(screen.getByTestId("fleet-unit-detail-close"));
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
    expect(row("A")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("search")).toHaveTextContent(/^\?x=1$/);
  });

  it("Escape no cierra desde la búsqueda ni cuando cierra la ayuda", async () => {
    mockFleet(vehicle("A", { odometerKm: null }));
    const user = await renderPage();
    await user.click(row("A"));

    await user.click(screen.getByTestId("fleet-panel-search"));
    await user.keyboard("{Escape}");
    expect(detail()).toBeInTheDocument();

    const help = screen.getByRole("button", {
      name: "Por qué puede faltar el odómetro",
    });
    act(() => help.focus());
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(detail()).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
  });

  it("Escape cierra con el foco fuera de la página, pero no desde otra parte útil", async () => {
    mockFleet(vehicle("A"));
    const user = await renderPage();
    await user.click(row("A"));

    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    await user.keyboard("{Escape}");
    expect(detail()).toBeInTheDocument();
    outside.remove();

    const overlay = (event: KeyboardEvent) => event.preventDefault();
    document.addEventListener("keydown", overlay, true);
    expect(document.body).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(detail()).toBeInTheDocument();
    document.removeEventListener("keydown", overlay, true);

    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
    expect(row("A")).toHaveFocus();
  });

  it("tableta con la lista oculta: elegir un marcador la abre", async () => {
    mockFleet(vehicle("A"));
    const user = await renderPage();
    await user.click(screen.getByTestId("fleet-panel-toggle"));
    expect(screen.queryByTestId("fleet-panel-row-A")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Marcador A" }));
    expect(detail()).toBeInTheDocument();
  });
});

describe("celular", () => {
  beforeEach(() => {
    const original = window.matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      ...original(query),
      matches: query === "(max-width: 767px)",
    }));
  });

  const sheet = () => screen.getByTestId("fleet-bottom-sheet");
  const handle = () =>
    within(sheet()).getByRole("button", { name: /Cambiar tamaño/ });

  it("45 %: ficha sin repetir el número a la vista; 96 px: solo la fila", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage();
    await user.click(row("B"));
    expect(sheet()).toHaveAttribute("data-size", "half");
    expect(row("B")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Detalle de B" })).toBe(detail());
    expect(within(detail()).queryByRole("heading")).toBeNull();

    handle().focus();
    await user.keyboard("{ArrowDown}");
    expect(sheet()).toHaveAttribute("data-size", "peek");
    expect(row("B")).toBeInTheDocument();
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();

    row("B").focus();
    await user.keyboard("{Enter}");
    expect(sheet()).toHaveAttribute("data-size", "half");
    expect(detail()).toHaveFocus();
  });

  it("completa: lista y acciones; elegir otra unidad baja a 45 %", async () => {
    mockFleet(vehicle("A"), vehicle("B"));
    const user = await renderPage();
    await user.click(row("A"));
    handle().focus();
    await user.keyboard("{ArrowUp}");
    expect(sheet()).toHaveAttribute("data-size", "full");
    expect(screen.queryByTestId("fleet-unit-detail")).toBeNull();
    expect(screen.getByTestId("fleet-panel-history-link")).toBeInTheDocument();

    await user.click(row("B"));
    expect(sheet()).toHaveAttribute("data-size", "half");
    expect(screen.getByRole("region", { name: "Detalle de B" })).toBeInTheDocument();
  });
});
