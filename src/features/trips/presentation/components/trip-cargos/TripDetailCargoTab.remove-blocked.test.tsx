import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import {
  TripStatus,
  tripChangeBlockedCopy,
  tripQueryKeys,
  type Trip,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import { mockToast } from "@/test/mocks/toast";
import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripDetailCargoTab } from "./TripDetailCargoTab";

Element.prototype.hasPointerCapture ??= () => false;

const GENERIC_BLOCKED =
  "Este cambio no se puede aplicar al viaje en su estado actual";

const mutateDeleteAsync = vi.fn();
const previewTripChange = vi.fn();

vi.mock("@features/trips/infrastructure/api/tripsApi", () => ({
  tripsApi: {
    previewTripChange: (...args: unknown[]) => previewTripChange(...args),
  },
}));

vi.mock("@features/trips/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/trips/application")>();
  return {
    ...actual,
    useAddCargo: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useUpdateCargo: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteCargo: () => ({
      mutate: vi.fn(),
      mutateAsync: mutateDeleteAsync,
      isPending: false,
    }),
    useAddCargoMovement: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useReassignCargoMovementStop: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useTripLinkedInvoices: () => ({ data: [], isLoading: false }),
  };
});

vi.mock("@shared/hooks", async () => ({
  ...(await (await import("@/test/mocks/toast")).toastHooksMock()),
  useMediaQuery: () => false,
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
  useRole: () => "admin",
}));

vi.mock("@features/vehicles", () => ({
  useVehicle: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("../trip-fiscal/CargoFiscalCorrectionSheet", () => ({
  CargoFiscalCorrectionSheet: () => null,
}));

const copy = tripDetailCopy.cargo;

const pickupStop = {
  id: "st-1",
  stopType: ["pickup"],
  address: "Bodega 1",
  city: "Monterrey",
  state: "NL",
  locationName: "Bodega",
  sequenceOrder: 0,
} as TripStop;

const sampleCargo = {
  id: "cargo-1",
  description: "Tarimas de acero",
  status: "pending",
  weight: 200,
  weightInKg: 200,
  units: 4,
  movements: [
    {
      id: "mov-pickup-1",
      stopId: "st-1",
      stopIndex: 0,
      movementType: "pickup",
      weight: 200,
      units: 4,
      completedAt: null,
    },
  ],
} as TripCargo;

function stampedTrip(): Trip {
  return {
    id: "trip-1",
    status: TripStatus.SCHEDULED,
    updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    changePolicy: {
      invoice: {
        id: "inv-1",
        folio: "A-1",
        state: "stamped",
        stampingState: null,
      },
      types: {
        cargo: {
          mode: "operational",
          outcome: "allowed",
          requiresReason: false,
          reasonCode: null,
          action: null,
        },
      },
    },
  } as Trip;
}

describe("TripDetailCargoTab F-2 quitar carga", () => {
  beforeEach(() => {
    mutateDeleteAsync.mockReset();
    previewTripChange.mockReset();
    mockToast.toast.mockClear();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
  });

  it("confirm 409 TRIP_CHANGE_BLOCKED no pinta el genérico ni trata el diálogo como guardado", async () => {
    const user = userEvent.setup();
    const onCargosChanged = vi.fn();
    mutateDeleteAsync.mockRejectedValue(
      Object.assign(new Error(GENERIC_BLOCKED), {
        name: "CargoError",
        code: "TRIP_CHANGE_BLOCKED",
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    queryClient.setQueryData(tripQueryKeys.detail("trip-1"), stampedTrip());
    vi.spyOn(queryClient, "invalidateQueries").mockImplementation(async () => {
      queryClient.setQueryData(tripQueryKeys.detail("trip-1"), {
        ...stampedTrip(),
        changePolicy: {
          invoice: {
            id: "inv-1",
            folio: "A-1",
            state: "stamping",
            stampingState: "in_progress",
          },
          types: {
            cargo: {
              mode: "operational",
              outcome: "blocked",
              requiresReason: false,
              reasonCode: "INVOICE_STAMPING",
              action: null,
              stampingState: "in_progress",
            },
          },
        },
      } as Trip);
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TripDetailCargoTab
            tripId="trip-1"
            tripStatus={TripStatus.SCHEDULED}
            trip={stampedTrip()}
            cargos={[sampleCargo]}
            orderedStops={[pickupStop]}
            pickupStops={[pickupStop]}
            isLoading={false}
            isError={false}
            canEditStructural
            onRetry={() => undefined}
            onCargosChanged={onCargosChanged}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.removeCargo }),
    );
    expect(
      await screen.findByText(tripChangeCopy.dialog.title.cargo),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    await waitFor(() => {
      expect(mutateDeleteAsync).toHaveBeenCalled();
    });

    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.inProgress,
      }),
    );
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        description: GENERIC_BLOCKED,
      }),
    );
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        title: GENERIC_BLOCKED,
      }),
    );
    expect(onCargosChanged).not.toHaveBeenCalled();
    expect(screen.getAllByText("Tarimas de acero").length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(
        screen.queryByText(tripChangeCopy.dialog.title.cargo),
      ).not.toBeInTheDocument();
    });
  });
});
