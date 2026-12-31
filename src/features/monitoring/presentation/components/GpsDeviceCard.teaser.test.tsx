import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { grantPermissions } from "@/test/mocks/permissions";
import { monitoringCopy } from "../copy/monitoringCopy";
import { GpsDeviceCard } from "./GpsDeviceCard";
import type { EntitlementState } from "@features/billing";

const mockGetDevice = vi.fn();
const mockUseEntitlement = vi.fn();

vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: {
    getGpsDevice: (...args: unknown[]) => mockGetDevice(...args),
  },
}));

vi.mock("@features/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/billing")>();
  return {
    ...actual,
    useEntitlement: (...args: unknown[]) => mockUseEntitlement(...args),
  };
});

vi.mock("@shared/permissions", async () =>
  (await import("@/test/mocks/permissions")).permissionsModuleMock(),
);

vi.mock("@shared/config", () => ({
  config: {
    geolocation: { mapboxPublicToken: "" },
    api: { baseUrl: "http://localhost:3000/api/v1", timeout: 30000, headers: {} },
  },
}));

function entitlement(state: EntitlementState) {
  return {
    state,
    isSuccess: true,
    isLoading: false,
    isFetching: false,
    isError: false,
  };
}

function renderCard() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GpsDeviceCard vehicleId="v-1" unitNumber="T-001" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("GpsDeviceCard — teaser F3 (X11)", () => {
  beforeEach(() => {
    mockGetDevice.mockReset();
    mockUseEntitlement.mockReset();
  });

  it("not_contracted + gps_tracking.read → teaser with CTA to fleet", () => {
    mockUseEntitlement.mockReturnValue(entitlement("not_contracted"));
    grantPermissions(
      (module, action) => module === "gps_tracking" && action === "read",
    );

    renderCard();

    expect(screen.getByTestId("gps-device-teaser")).toBeInTheDocument();
    expect(
      screen.getByText(monitoringCopy.device.teaserBody),
    ).toBeInTheDocument();
    const cta = screen.getByTestId("gps-device-teaser-cta");
    expect(cta).toHaveAttribute("href", "/monitoring/fleet");
    expect(cta).toHaveTextContent(monitoringCopy.device.teaserCta);
    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it("not_contracted without gps_tracking.read → teaser without link", () => {
    mockUseEntitlement.mockReturnValue(entitlement("not_contracted"));
    grantPermissions(() => false);

    renderCard();

    expect(screen.getByTestId("gps-device-teaser")).toBeInTheDocument();
    expect(
      screen.queryByTestId("gps-device-teaser-cta"),
    ).not.toBeInTheDocument();
    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it.each<EntitlementState>(["active", "unknown", "loading"])(
    "%s without gps_tracking.read → no card and no GPS request (B0-2)",
    (state) => {
      mockUseEntitlement.mockReturnValue(entitlement(state));
      grantPermissions(
        (module, action) => !(module === "gps_tracking" && action === "read"),
      );

      const { container } = renderCard();
      expect(container).toBeEmptyDOMElement();
      expect(mockGetDevice).not.toHaveBeenCalled();
    },
  );

  it("active + gps_tracking.read → queries and shows the card", async () => {
    mockUseEntitlement.mockReturnValue(entitlement("active"));
    grantPermissions(["gps_tracking.read"]);
    mockGetDevice.mockResolvedValue({ linked: false });

    renderCard();
    expect(
      await screen.findByText(monitoringCopy.device.unlinkedTitle),
    ).toBeInTheDocument();
    expect(mockGetDevice).toHaveBeenCalledWith("v-1");
  });

  it.each([
    ["stopped", true],
    ["moving", false],
  ])("en línea y %s: hora del reporte junto al estado: %s", async (movementStatus, shown) => {
    mockUseEntitlement.mockReturnValue(entitlement("active"));
    grantPermissions(["gps_tracking.read"]);
    mockGetDevice.mockResolvedValue({
      linked: true,
      imei: "000000000000000",
      linkedAt: new Date().toISOString(),
      linkedByName: null,
      lastPosition: {
        latitude: 19.5,
        longitude: -99.1,
        status: "online",
        movementStatus,
        recordedAt: new Date().toISOString(),
      },
    });

    renderCard();
    await screen.findByText("En línea");
    expect(screen.getByTestId("gps-view-visits")).toHaveAttribute(
      "href",
      "/monitoring/geofences/visits?vehicle_id=v-1",
    );
    const report = screen.queryByTestId("gps-device-status-report");
    if (shown) expect(report).toHaveTextContent(/^último reporte \d{2}:\d{2}$/);
    else expect(report).toBeNull();
  });

  it("unavailable → section hidden", () => {
    mockUseEntitlement.mockReturnValue(entitlement("unavailable"));
    grantPermissions(
      (module, action) => module === "gps_tracking" && action === "read",
    );

    const { container } = renderCard();
    expect(container).toBeEmptyDOMElement();
    expect(mockGetDevice).not.toHaveBeenCalled();
  });
});
