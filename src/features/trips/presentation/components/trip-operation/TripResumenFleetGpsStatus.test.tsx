import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { grantPermissions } from "@/test/mocks/permissions";
import { TripResumenFleetGpsStatus } from "./TripResumenFleetGpsStatus";

const { useGpsDevice } = vi.hoisted(() => ({ useGpsDevice: vi.fn() }));

vi.mock("@features/monitoring/application", () => ({
  useGpsDevice,
  useGpsTrackingEntitlement: () => ({ state: "active" }),
}));
vi.mock("@features/monitoring/presentation", async () => ({
  RelativeTime: (
    await import("@features/monitoring/presentation/components/RelativeTime")
  ).RelativeTime,
}));
vi.mock("@shared/permissions", async () =>
  (await import("@/test/mocks/permissions")).permissionsModuleMock(),
);

function renderStatus(status: string, movementStatus: string, minutes: number) {
  useGpsDevice.mockReturnValue({
    data: {
      linked: true,
      lastPosition: {
        status,
        movementStatus,
        recordedAt: new Date(Date.now() - minutes * 60_000).toISOString(),
      },
    },
  });
  render(
    <MemoryRouter>
      <TripResumenFleetGpsStatus vehicleId="v-1" />
    </MemoryRouter>,
  );
  return screen.getByTestId("trip-resumen-fleet-gps");
}

describe("TripResumenFleetGpsStatus", () => {
  beforeEach(() => grantPermissions(["gps_tracking.read"]));

  it("detenida en línea: dice de cuándo es el reporte", () => {
    expect(renderStatus("online", "stopped", 120)).toHaveTextContent(
      "GPS Detenida·último reporte hace 2 h",
    );
  });

  it.each([
    ["online", "moving", "GPS En línea·Hace 2 min"],
    ["stale", "stopped", "GPS Señal intermitente·Hace 2 min"],
  ])("%s y %s: sin cambio", (status, movement, expected) => {
    expect(renderStatus(status, movement, 2)).toHaveTextContent(expected);
  });
});
