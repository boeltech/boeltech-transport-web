import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { FleetPositions, FleetVehiclePosition } from "../../domain";
import { FleetMapPage } from "./FleetMapPage";

const { getFleetPositions, getAlerts } = vi.hoisted(() => ({
  getFleetPositions: vi.fn(),
  getAlerts: vi.fn(),
}));

vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: { getFleetPositions, getAlerts },
}));
vi.mock("@features/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/billing")>()),
  useEntitlement: () => ({ state: "active" }),
}));
vi.mock("@shared/config", () => ({
  config: {
    geolocation: { mapboxPublicToken: "" },
    api: { baseUrl: "http://localhost:3000/api/v1", timeout: 30000, headers: {} },
  },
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
    latitude: 19.5,
    longitude: -99.1,
    altitudeM: null,
    speedKmh: 78,
    courseDeg: 90,
    recordedAt: new Date().toISOString(),
    source: "traccar",
    stale: false,
    status: "online",
    movementStatus: "moving",
    satellites: null,
    batteryPct: null,
    phone: null,
    odometerKm: null,
    address: null,
    addressStatus: "skipped",
    unreadAlertCount: 0,
    ...overrides,
  };
}

const old = new Date(Date.now() - 44 * 3_600_000).toISOString();

function fleet(positions: FleetVehiclePosition[]): FleetPositions {
  return {
    positions,
    summary: { totalLinked: positions.length, online: 0, stale: 0, offline: 0 },
    fetchedAt: new Date().toISOString(),
  };
}

function renderPage(entry = "/monitoring/fleet") {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[entry]}>
        <FleetMapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FleetMapPage — estados", () => {
  beforeEach(() => {
    getFleetPositions.mockReset();
    getAlerts.mockReset();
  });

  it("sin mapa la lista funciona: conteos, elección y accesos", async () => {
    getFleetPositions.mockResolvedValue(
      fleet([
        vehicle("ECO-1"),
        vehicle("ECO-2", { status: "offline", recordedAt: old }),
      ]),
    );
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId("fleet-panel-row-ECO-1");
    expect(screen.getByTestId("fleet-map-unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(
        /1 en línea · 0 intermitentes · 1 sin señal · Consultado hace un momento/,
      ),
    ).toBeInTheDocument();
    expect(getAlerts).not.toHaveBeenCalled();

    await user.click(row);
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("fleet-panel-history-link")).toHaveAttribute(
      "href",
      "/monitoring/fleet/history/ECO-1",
    );
    expect(screen.getByRole("link", { name: "Ver vehículo" })).toHaveAttribute(
      "href",
      "/vehicles/ECO-1",
    );

    await user.click(screen.getByRole("button", { name: "Sin señal 1" }));
    expect(screen.queryByTestId("fleet-panel-row-ECO-1")).toBeNull();
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
  });

  it("abre con la unidad de la dirección ya elegida", async () => {
    getFleetPositions.mockResolvedValue(fleet([vehicle("ECO-1")]));
    renderPage("/monitoring/fleet?vehicleId=ECO-1");
    expect(await screen.findByTestId("fleet-panel-row-ECO-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("si falla la consulta de alertas, conserva el conteo", async () => {
    getFleetPositions.mockResolvedValue(
      fleet([vehicle("ECO-1", { unreadAlertCount: 2 })]),
    );
    getAlerts.mockRejectedValue(new Error("x"));
    renderPage();

    const row = await screen.findByTestId("fleet-panel-row-ECO-1");
    await waitFor(() => expect(getAlerts).toHaveBeenCalledTimes(1));
    expect(within(row).getByText("2 alertas sin leer")).toBeInTheDocument();
  });

  it("búsqueda sin resultados, con salida", async () => {
    getFleetPositions.mockResolvedValue(fleet([vehicle("ECO-1")]));
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("fleet-panel-row-ECO-1");

    await user.type(screen.getByTestId("fleet-panel-search"), "ECO-300");
    expect(
      screen.getByRole("heading", {
        name: "Ninguna unidad coincide con «ECO-300»",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 de 1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByTestId("fleet-panel-row-ECO-1")).toBeInTheDocument();
  });

  it("rastreo caído con datos previos: última posición y reintento", async () => {
    getFleetPositions.mockResolvedValueOnce(
      fleet([vehicle("ECO-1", { unreadAlertCount: 1 })]),
    );
    getAlerts.mockResolvedValue({ items: [] });
    const user = userEvent.setup();
    renderPage();
    const row = await screen.findByTestId("fleet-panel-row-ECO-1");
    expect(row).toHaveTextContent("1 alerta sin leer");

    getFleetPositions.mockRejectedValue(new Error("502"));
    await user.click(screen.getByRole("button", { name: "Actualizar" }));

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("El rastreo no responde");
    expect(
      within(notice).getByRole("button", { name: "Reintentar" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("fleet-panel-row-ECO-1")).toHaveTextContent(
      /Última posición · \d{2}:\d{2}/,
    );
    expect(screen.queryByText("Requieren atención")).toBeNull();
    expect(screen.queryByText(/km\/h/)).toBeNull();
  });

  it("rastreo caído sin datos previos: aviso y ninguna unidad", async () => {
    getFleetPositions.mockRejectedValue(new Error("502"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo conectar al servicio de rastreo",
    );
    expect(screen.queryByTestId(/fleet-panel-row-/)).toBeNull();
    expect(screen.queryByTestId("fleet-map-empty")).toBeNull();
    expect(screen.getByText("Sin conexión con el rastreo")).toBeInTheDocument();
    expect(
      screen.getByText("No hay posiciones para mostrar."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Unidades" })).toBeNull();
  });
});
