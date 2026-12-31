import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { ApiError } from "@shared/api/interceptors/error-handler";

import { StartTripSheet } from "./StartTripSheet";

type MutationOptions = {
  onError: (error: Error) => void;
  onSuccess: (trip: unknown) => void;
};

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  useDriver: vi.fn(),
  start: null as MutationOptions | null,
  batch: null as MutationOptions | null,
}));

vi.mock("@features/trips/application", () => ({
  useStartTrip: (options: MutationOptions) => {
    mocks.start = options;
    return { mutate: vi.fn(), isPending: false };
  },
  useCreateTrackingEventBatch: (options: MutationOptions) => {
    mocks.batch = options;
    return { mutate: vi.fn(), isPending: false };
  },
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

  it("en lote: el rechazo de la hora va en su campo y los avisos se muestran", () => {
    show(false);
    const message = "La hora no puede ser futura. Escribe la hora en que ocurrió.";
    act(() => mocks.batch?.onError(new ApiError(message, 400, "TRIP_TIME_IN_FUTURE")));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(mocks.toast).not.toHaveBeenCalled();

    const warning = "Es anterior a las cargas (07:10).";
    act(() =>
      mocks.batch?.onSuccess({
        items: [],
        warnings: [{ code: "TIME_BEFORE_CARGO", message: warning }],
      }),
    );
    expect(mocks.toast).toHaveBeenLastCalledWith({ title: warning, variant: "warning" });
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

  it.each([
    [true, "¿A qué hora se inicia?", "Kilometraje al iniciar", "Error al iniciar", ["Viaje iniciado", "Viaje iniciado en origen"]],
    [false, "¿A qué hora se despacha?", "Kilometraje al despachar", "Error al despachar", ["Viaje despachado", "Despachado en origen"]],
  ])("textos con Conductor = %s (QC-4)", (isDriver, time, mileage, failed, done) => {
    show(isDriver);
    expect(screen.getByText(time)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(mileage), { target: { value: "" } });
    fireEvent.click(screen.getAllByRole("button", { name: isDriver ? /^Iniciar viaje/ : /^Despachar/ })[0]!);
    expect(screen.getByText(new RegExp(`^Indica el ${mileage.toLowerCase()}`))).toBeInTheDocument();
    if (isDriver) expect(document.body.textContent).not.toMatch(/despach/i);

    reject();
    act(() => mocks.start?.onSuccess({}));
    act(() => mocks.batch?.onSuccess({}));
    const toasts = mocks.toast.mock.calls.map(([toast]) => toast as { title: string; description: string });
    expect(toasts.map((toast) => toast.title)).toEqual([failed, ...done]);
    if (isDriver) expect(JSON.stringify(toasts)).not.toMatch(/despach/i);
  });
});
