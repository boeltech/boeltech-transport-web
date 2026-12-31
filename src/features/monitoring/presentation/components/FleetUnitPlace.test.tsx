import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { FleetVehiclePosition, GpsAlert } from "../../domain";
import { buildFleetUnits } from "../utils/fleetUnits";
import { FleetPanelRow } from "./FleetPanelRow";
import { FleetUnitDetail } from "./FleetUnitDetail";

vi.mock("@features/monitoring/infrastructure", () => ({ monitoringApi: {} }));

const nowMs = new Date("2027-01-12T14:20:00-06:00").getTime();
const minutesAgo = (n: number) => new Date(nowMs - n * 60_000).toISOString();
const place = {
  geofenceId: "g1",
  name: "Planta Sur",
  type: "client",
  moreCount: 0,
  basis: "current",
} as const;
const old = {
  status: "stale",
  recordedAt: minutesAgo(42),
  place: { ...place, basis: "last_known" },
} as const;

function renderUnit(
  overrides: Partial<FleetVehiclePosition>,
  { trackingDown = false, alerts = [] as GpsAlert[] } = {},
) {
  const position = {
    vehicleId: "ECO-203",
    vehicleEconomicNumber: "ECO-203",
    vehiclePlate: "EJ-203-A",
    vehicleBrand: "Kenworth",
    vehicleModel: "T680",
    latitude: 25.5405,
    longitude: -100.9493,
    recordedAt: minutesAgo(1),
    status: "online",
    movementStatus: "stopped",
    address: "Carretera Federal 57 km 12",
    place,
    ...overrides,
  } as FleetVehiclePosition;
  const [unit] = buildFleetUnits({
    positions: [position],
    alerts,
    trackingDown,
    nowMs,
  });
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter>
        <FleetPanelRow
          unit={unit!}
          selected={false}
          onSelect={vi.fn()}
          onOpenDetail={vi.fn()}
        />
        <FleetUnitDetail
          unit={unit!}
          trackingDown={trackingDown}
          rechecking={false}
          nowMs={nowMs}
          compact={false}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const row = () => screen.getByTestId("fleet-panel-row-ECO-203");
const address = () => screen.getByTestId("fleet-unit-detail-address");

describe("Mapa de flota · lugar de la unidad", () => {
  it("detenida: la fila dice dónde, conserva la antigüedad y la ficha abre la geocerca", () => {
    renderUnit({});
    expect(row()).toHaveTextContent("Detenida en Planta Sur");
    expect(row()).toHaveTextContent("hace 1 min");
    expect(screen.getByRole("link", { name: "Planta Sur" })).toHaveAttribute(
      "href",
      "/monitoring/geofences/g1",
    );
    expect(address()).toHaveTextContent(
      "Planta SurDirección aproximadaCarretera Federal 57 km 12",
    );
  });

  it("detenida: el renglón dice desde cuándo, exacto o aproximado", () => {
    renderUnit({
      place: { ...place, since: { at: "2027-01-12T16:05:00Z", approximate: false } },
    });
    expect(row()).toHaveTextContent("En Planta Sur desde las 10:05");
  });

  it("detenida desde otro día, con hora aproximada", () => {
    renderUnit({
      place: { ...place, since: { at: "2027-01-10T14:30:00Z", approximate: true } },
    });
    expect(row()).toHaveTextContent("desde el 10 ene, aprox. 08:30");
  });

  it.each<[string, Partial<FleetVehiclePosition>, boolean]>([
    ["sin entrada confirmada", { place: { ...place, since: null } }, false],
    ["en movimiento", { movementStatus: "moving", speedKmh: 40 }, false],
    ["con dato viejo", old, false],
    ["con alerta sin leer", { unreadAlertCount: 1 }, false],
    ["con el rastreo caído", {}, true],
  ])("%s no dice «desde»", (_, overrides, trackingDown) => {
    const since = { at: "2027-01-12T16:05:00Z", approximate: false };
    renderUnit(
      { place: { ...place, since }, ...overrides },
      { trackingDown },
    );
    expect(row()).not.toHaveTextContent("desde");
  });

  it("dato viejo: la ficha dice que es su última posición y la fila no lo afirma", () => {
    renderUnit(old);
    expect(row()).toHaveTextContent("Señal intermitente · última 13:38");
    expect(row()).not.toHaveTextContent("Planta Sur");
    expect(
      screen.getByRole("link", { name: "Última posición en Planta Sur" }),
    ).toBeInTheDocument();
  });

  it("rastreo caído: el lugar también pasa a última posición", () => {
    renderUnit({}, { trackingDown: true });
    expect(row()).not.toHaveTextContent("Detenida en");
    expect(screen.getByTestId("fleet-unit-detail-place")).toHaveTextContent(
      "Última posición en Planta Sur",
    );
  });

  it("si hay alerta, en la fila manda la alerta", () => {
    renderUnit({ unreadAlertCount: 1 });
    expect(row()).toHaveTextContent("1 alerta sin leer");
    expect(row()).not.toHaveTextContent("Planta Sur");
  });

  it("una alerta de tipo desconocido no se presenta como otra", () => {
    renderUnit(
      { unreadAlertCount: 1 },
      {
        alerts: [
          {
            alertType: "unknown",
            vehicleId: "ECO-203",
            occurredAt: minutesAgo(5),
            episodeStatus: "open",
            payload: { speed_kmh: 96 },
          } as unknown as GpsAlert,
        ],
      },
    );
    expect(row()).toHaveTextContent("Alerta GPS");
    expect(row()).not.toHaveTextContent("velocidad");
  });

  it("en movimiento o fuera de geocercas no hay lugar", () => {
    renderUnit({ movementStatus: "moving", speedKmh: 40, place: null });
    expect(row()).toHaveTextContent("En movimiento · 40 km/h");
    expect(screen.queryByTestId("fleet-unit-detail-place")).toBeNull();
  });
});
