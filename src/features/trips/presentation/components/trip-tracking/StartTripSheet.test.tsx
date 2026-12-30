import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { ApiError } from "@shared/api/interceptors/error-handler";

import { StartTripSheet } from "./StartTripSheet";

type MutationOptions = { onError: (error: Error) => void };

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  useDriver: vi.fn(),
  start: null as MutationOptions | null,
}));

vi.mock("@features/trips/application", () => ({
  useStartTrip: (options: MutationOptions) => {
    mocks.start = options;
    return { mutate: vi.fn(), isPending: false };
  },
  useCreateTrackingEventBatch: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@features/drivers/application", () => ({
  useDriver: (...args: unknown[]) => mocks.useDriver(...args),
}));
vi.mock("@features/vehicles/application", () => ({
  useVehicle: () => ({
    data: { unitNumber: "U-001", licensePlate: "AAA0000", status: "available" },
    isLoading: false,
  }),
}));
vi.mock("@shared/hooks", async (original) => ({
  ...(await original<object>()),
  useToast: () => ({ toast: mocks.toast }),
}));

const show = (isDriverPortal: boolean) =>
  render(
    <StartTripSheet
      tripId="t1"
      tripCode="TRP-1"
      vehicleId="v1"
      driverId="d1"
      open
      onOpenChange={vi.fn()}
      isDriverPortal={isDriverPortal}
    />,
  );

const reject = () =>
  act(() => mocks.start?.onError(new ApiError("La unidad está en mantenimiento", 409, "X")));

describe("StartTripSheet por rol (HS-73)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Sin permiso para el padrón la consulta no se hace; si se hiciera, seguiría cargando.
    mocks.useDriver.mockImplementation((_id: string, options: { enabled: boolean }) => ({
      data: undefined,
      isLoading: options.enabled,
    }));
  });

  it("Conductor: «Iniciar viaje» sin pedir el padrón de conductores", () => {
    show(true);
    expect(mocks.useDriver).toHaveBeenCalledWith("d1", { enabled: false });
    expect(screen.getByRole("heading", { name: "Iniciar viaje" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar viaje" })).toBeEnabled();
    expect(screen.queryByText(/Cargando|Despachar/)).toBeNull();
  });

  it("Conductor: si la API lo rechaza ve el motivo y a quién avisar", () => {
    show(true);
    reject();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "La unidad está en mantenimiento. Avisa a operación.",
      }),
    );
  });

  it("oficina: conserva «Despachar…» y el motivo sin agregados", () => {
    show(false);
    expect(mocks.useDriver).toHaveBeenCalledWith("d1", { enabled: true });
    expect(screen.getByRole("heading", { name: "Despachar…" })).toBeInTheDocument();
    reject();
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: "La unidad está en mantenimiento" }),
    );
  });
});
