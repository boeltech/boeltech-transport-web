import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { segmentPairKey, type MatrixSegmentInput } from "@shared/geolocation";
import type { LocationValue } from "@shared/ui/location";
import { TooltipProvider } from "@shared/ui/tooltip";

import { tripDetailCopy } from "../../copy";
import { canvasCopy } from "../../copy/canvasCopy";
import type { TripWizardFormValues } from "./components/validation";
import { TripCanvasPage } from "./TripCanvasPage";

const distance = tripDetailCopy.route.distance;
const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  create: vi.fn(),
  toast: vi.fn(),
}));

vi.mock(
  "@shared/geolocation/application/segmentDistanceLookup",
  async (original) => ({
    ...(await original<
      typeof import("@shared/geolocation/application/segmentDistanceLookup")
    >()),
    lookupSegmentDistances: mocks.lookup,
  }),
);
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@features/trips/application", () => ({
  useCreateTrip: () => ({ mutateAsync: mocks.create, isPending: false }),
  useClientCorridors: () => ({ data: [], isLoading: false }),
  useRouteEstimate: () => ({ data: null }),
  useTrips: () => ({ data: { data: [] } }),
  TripCreationError: class TripCreationError extends Error {},
}));
vi.mock("@features/vehicles/application", () => ({
  useAssignableVehicles: () => ({ data: [], isLoading: false }),
}));
vi.mock("@features/drivers/application", () => ({
  useDrivers: () => ({ data: { data: [] }, isLoading: false }),
}));
vi.mock("@features/clients/application", () => ({
  useActiveClients: () => ({ data: [], isLoading: false }),
}));
vi.mock("./components/ReserveAsignarStep", () => ({
  ReserveAsignarStep: () => null,
}));

const place = (
  locationName: string,
  latitude: number,
  longitude: number,
): LocationValue =>
  ({
    source: "map",
    locationName,
    street: "Calle Uno",
    exteriorNumber: "1",
    postalCode: "76000",
    satCountryCode: "MEX",
    satStateCode: "QUE",
    satMunicipalityCode: "014",
    latitude,
    longitude,
  }) as unknown as LocationValue;

vi.mock("./components/ReservePedidoStep", () => ({
  ReservePedidoStep: ({
    form,
    onOriginLocationChange,
    onDestinationLocationChange,
  }: {
    form: UseFormReturn<TripWizardFormValues>;
    onOriginLocationChange: (value: LocationValue) => void;
    onDestinationLocationChange: (value: LocationValue) => void;
  }) => (
    <button
      type="button"
      onClick={() => {
        form.setValue("clientId", "33333333-3333-4333-8333-333333333333");
        form.setValue("vehicleId", "11111111-1111-4111-8111-111111111111");
        form.setValue("driverId", "22222222-2222-4222-8222-222222222222");
        form.setValue("scheduledDeparture", "2030-01-15T14:00");
        form.setValue("startMileage", 12000);
        onOriginLocationChange(place("Patio Norte", 20.58, -100.38));
        onDestinationLocationChange(place("Planta Sur", 21.12, -101.68));
      }}
    >
      llenar
    </button>
  ),
}));

const answer = (
  segments: MatrixSegmentInput[],
  outcome: "map" | "no_response",
) =>
  new Map(
    segments.map((segment) => [
      segmentPairKey(segment),
      {
        distanceKm: 176.9,
        outcome,
        provider: "mapbox",
        source: outcome === "map" ? "mapbox_matrix" : "haversine_fallback",
        confidence: "high",
        computedAt: "2027-01-12T18:00:00.000Z",
      },
    ]),
  );

const renderPage = () =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <TripCanvasPage />
      </TooltipProvider>
    </MemoryRouter>,
  );
const reserve = () =>
  screen.getByRole("button", { name: canvasCopy.submit.label });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ trip: { id: "trip-1" } });
});

describe("reservar: distancia", () => {
  it("consulta al tener los dos lugares y guarda los km del mapa", async () => {
    mocks.lookup.mockImplementation(async (segments) =>
      answer(segments, "map"),
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByText("llenar"));
    await waitFor(() => expect(mocks.lookup).toHaveBeenCalledTimes(1));

    await user.click(reserve());
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create.mock.calls[0]![0].stops[1]).toMatchObject({
      distanceFromPreviousKm: 176.9,
      distanceSource: "mapbox_matrix",
    });
  });

  it("espera al mapa con aviso y dice si quedó estimada", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.lookup.mockImplementation(async (segments) => {
      await pending;
      return answer(segments, "no_response");
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByText("llenar"));
    await user.click(reserve());

    expect(
      await screen.findByRole("button", { name: distance.calculating }),
    ).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(distance.calculating);
    expect(mocks.create).not.toHaveBeenCalled();

    await act(async () => release());
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: canvasCopy.toast.tripReserved,
          description: distance.estimated("176.9"),
          variant: "warning",
          duration: 10_000,
        }),
      ),
    );
  });
});
