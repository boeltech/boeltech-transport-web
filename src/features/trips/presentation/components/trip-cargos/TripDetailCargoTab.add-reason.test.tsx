import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import {
  TripStatus,
  tripQueryKeys,
  type Trip,
  type TripChangePolicy,
  type TripStop,
} from "@features/trips/domain";
import { mockToast } from "@/test/mocks/toast";
import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import type { TripCargoFormValues } from "../../pages/create/components/validation";
import { TripDetailCargoTab } from "./TripDetailCargoTab";

Element.prototype.hasPointerCapture ??= () => false;

const { mutateAddAsync, previewTripChange } = vi.hoisted(() => ({
  mutateAddAsync: vi.fn(),
  previewTripChange: vi.fn(),
}));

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
    useAddCargo: () => ({
      mutate: vi.fn(),
      mutateAsync: mutateAddAsync,
      isPending: false,
    }),
    useUpdateCargo: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteCargo: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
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

vi.mock("../../pages/create/components/CargoMovementSheet", () => ({
  CargoMovementSheet: ({
    open,
    onSubmit,
  }: {
    open: boolean;
    onSubmit: (
      values: TripCargoFormValues,
      editingIndex: number | null,
    ) => void | Promise<void>;
  }) =>
    open ? (
      <div data-testid="cargo-movement-sheet">
        <span data-testid="sheet-captured-description">
          Harina y productos de molinos
        </span>
        <button
          type="button"
          data-testid="sheet-submit-create"
          onClick={() => {
            void Promise.resolve(
              onSubmit(
                {
                  description: "Harina y productos de molinos",
                  satProductCode: "50221300",
                  satProductDescription: "Harina y productos de molinos",
                  satUnitCode: "X8A",
                  satUnitName: "Pallet de madera",
                  currency: "MXN",
                  weight: 20000,
                  units: 20,
                  weightInKg: 20000,
                  hazardousMaterial: false,
                  requiresHazmat: false,
                  isInsured: false,
                  sectorRequirements: {},
                  movements: [{ stopIndex: 0, movementType: "pickup" }],
                } as TripCargoFormValues,
                null,
              ),
            ).catch((error: unknown) => {
              if (
                typeof error === "object" &&
                error != null &&
                "code" in error &&
                (error as { code?: string }).code ===
                  "TRIP_CHANGE_DIALOG_PENDING"
              ) {
                return;
              }
              throw error;
            });
          }}
        >
          Submit create
        </button>
      </div>
    ) : null,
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

function cargoEnginePolicy(
  requiresReason: boolean,
  invoiceState: "none" | "stamped" = "none",
): TripChangePolicy {
  return {
    invoice: {
      id: invoiceState === "none" ? null : "inv-1",
      folio: invoiceState === "none" ? null : "A-1",
      state: invoiceState,
      stampingState: null,
    },
    types: {
      cargo: {
        mode: "operational",
        outcome: "allowed",
        requiresReason,
        reasonCode: null,
        action: null,
      },
    },
  };
}

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    status: TripStatus.IN_PROGRESS,
    updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    ...overrides,
  } as Trip;
}

function renderTab(options: {
  trip?: Trip | null;
  tripStatus?: Trip["status"];
  canEditStructural?: boolean;
  canAppendCargo?: boolean;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const trip = options.trip === undefined ? makeTrip() : options.trip;
  if (trip) {
    queryClient.setQueryData(tripQueryKeys.detail("trip-1"), trip);
  }
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={options.tripStatus ?? trip?.status ?? TripStatus.IN_PROGRESS}
          trip={trip}
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={options.canEditStructural ?? false}
          canAppendCargo={options.canAppendCargo ?? true}
          onRetry={() => undefined}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient, trip };
}

async function openAddAndSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: copy.action.addCargo }));
  expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
  await user.click(screen.getByTestId("sheet-submit-create"));
}

describe("TripDetailCargoTab G-1 alta de carga En Ruta", () => {
  beforeEach(() => {
    mutateAddAsync.mockReset();
    mutateAddAsync.mockResolvedValue({});
    previewTripChange.mockReset();
    mockToast.toast.mockClear();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
  });

  it("motor on · En Ruta: Guardar abre Motivo y no llama el alta todavía", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip({ changePolicy: cargoEnginePolicy(true) }),
    });

    await openAddAndSave(user);

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", {
        name: tripChangeCopy.dialog.title.cargo,
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
    ).toBeInTheDocument();
    expect(mutateAddAsync).not.toHaveBeenCalled();
    expect(previewTripChange).toHaveBeenCalledWith("trip-1", {
      type: "cargo",
      op: "append",
    });
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-captured-description")).toHaveTextContent(
      "Harina y productos de molinos",
    );
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: copy.toast.cargoAddError }),
    );
  });

  it("motor on · En Ruta: confirmar sin motivo ≥5 no llama el alta", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip({ changePolicy: cargoEnginePolicy(true) }),
    });

    await openAddAndSave(user);
    await screen.findByRole("alertdialog");
    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    expect(
      await screen.findByText(tripChangeCopy.dialog.reasonTooShort),
    ).toBeInTheDocument();
    expect(mutateAddAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
  });

  it("motor on · En Ruta: con motivo, el alta recibe cargo, reason y expectedUpdatedAt", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip({ changePolicy: cargoEnginePolicy(true) }),
    });

    await openAddAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    await user.type(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
      "Carga extra en ruta",
    );
    await user.click(
      within(dialog).getByRole("button", {
        name: tripChangeCopy.dialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateAddAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Harina y productos de molinos",
        reason: "Carga extra en ruta",
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
        movements: [
          expect.objectContaining({
            stopIndex: 0,
            movementType: "pickup",
            stopId: "st-1",
          }),
        ],
      }),
    );
  });

  it("motor on · En Ruta: Cancelar no llama el alta y la hoja sigue abierta", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip({ changePolicy: cargoEnginePolicy(true) }),
    });

    await openAddAndSave(user);
    await screen.findByRole("alertdialog");
    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.cancel }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(mutateAddAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-captured-description")).toHaveTextContent(
      "Harina y productos de molinos",
    );
  });

  it("motor off · En Ruta: no hay Motivo y el alta va sin reason", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip(),
    });

    await openAddAndSave(user);

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    const payload = mutateAddAsync.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({
        description: "Harina y productos de molinos",
        movements: [
          expect.objectContaining({
            stopIndex: 0,
            movementType: "pickup",
            stopId: "st-1",
          }),
        ],
      }),
    );
    expect(payload).not.toHaveProperty("reason");
    expect(payload).not.toHaveProperty("expectedUpdatedAt");
    expect(previewTripChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(tripChangeCopy.dialog.reasonLabel),
    ).not.toBeInTheDocument();
  });

  it("sin trip · alta usa mutateAsync sin reason", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: null,
      tripStatus: TripStatus.DRAFT,
      canEditStructural: true,
      canAppendCargo: false,
    });

    await openAddAndSave(user);

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    const payload = mutateAddAsync.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty("reason");
    expect(payload).not.toHaveProperty("expectedUpdatedAt");
    expect(previewTripChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("motor off · Reserva: alta manda el cuerpo actual con stopId y sin motivo", async () => {
    const user = userEvent.setup();
    renderTab({
      trip: makeTrip({ status: TripStatus.DRAFT }),
      tripStatus: TripStatus.DRAFT,
      canEditStructural: true,
      canAppendCargo: false,
    });

    await openAddAndSave(user);

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    const payload = mutateAddAsync.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({
        description: "Harina y productos de molinos",
        movements: [
          expect.objectContaining({
            stopIndex: 0,
            movementType: "pickup",
            stopId: "st-1",
          }),
        ],
      }),
    );
    expect(payload).not.toHaveProperty("reason");
    expect(payload).not.toHaveProperty("expectedUpdatedAt");
    expect(previewTripChange).not.toHaveBeenCalled();
  });

  it("motor on · Reserva sin factura: guarda directo con expectedUpdatedAt y sin reason", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
    renderTab({
      trip: makeTrip({
        status: TripStatus.DRAFT,
        changePolicy: cargoEnginePolicy(false),
      }),
      tripStatus: TripStatus.DRAFT,
      canEditStructural: true,
      canAppendCargo: false,
    });

    await openAddAndSave(user);

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    const payload = mutateAddAsync.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({
        description: "Harina y productos de molinos",
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
        movements: [
          expect.objectContaining({
            stopIndex: 0,
            movementType: "pickup",
            stopId: "st-1",
          }),
        ],
      }),
    );
    expect(payload).not.toHaveProperty("reason");
    expect(previewTripChange).toHaveBeenCalledWith("trip-1", {
      type: "cargo",
      op: "append",
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("motor on · fallo al confirmar un alta: toast de alta y el diálogo sigue abierto", async () => {
    const user = userEvent.setup();
    mutateAddAsync.mockRejectedValue(new Error("fallo de red"));
    renderTab({
      trip: makeTrip({ changePolicy: cargoEnginePolicy(true) }),
    });

    await openAddAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    await user.type(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
      "Carga extra en ruta",
    );
    await user.click(
      within(dialog).getByRole("button", {
        name: tripChangeCopy.dialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: copy.toast.cargoAddError,
        }),
      );
    });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        title: copy.toast.cargoUpdateError,
      }),
    );
  });

  it("M-26: tras 409 al agregar, lo capturado sigue y el segundo guardado manda el updatedAt releído", async () => {
    const user = userEvent.setup();
    const concurrent = Object.assign(new Error("Viaje cambió"), {
      code: "TRIP_CHANGED_CONCURRENTLY",
    });
    mutateAddAsync
      .mockRejectedValueOnce(concurrent)
      .mockResolvedValueOnce({});
    const trip = makeTrip({ changePolicy: cargoEnginePolicy(true) });
    const { queryClient } = renderTab({ trip });
    vi.spyOn(queryClient, "refetchQueries").mockImplementation(async () => {
      queryClient.setQueryData(tripQueryKeys.detail("trip-1"), {
        ...trip,
        updatedAt: new Date("2026-05-28T07:05:00.000Z"),
      });
    });

    await openAddAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    await user.type(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
      "Carga extra en ruta",
    );
    await user.click(
      within(dialog).getByRole("button", {
        name: tripChangeCopy.dialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateAddAsync).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
      }),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-captured-description")).toHaveTextContent(
      "Harina y productos de molinos",
    );

    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: tripChangeCopy.dialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(2);
    });
    expect(mutateAddAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        description: "Harina y productos de molinos",
        reason: "Carga extra en ruta",
        expectedUpdatedAt: "2026-05-28T07:05:00.000Z",
      }),
    );
  });
});
