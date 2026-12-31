/**
 * Smoke ADR-0078 — canvas de alta + completar en detalle (Fase 4).
 * Mock de API; no requiere backend ni PAC. Happy path D6:
 * listado Reservar → canvas una pantalla → redirect /edit → riel/CTA
 * → parada sin RFC/CP31 → Confirmar reserva (scheduled).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { TripStatus, type Trip } from "@features/trips/domain";
import { deepToSnake } from "@shared/api/utils/case-transformer";
import { TooltipProvider } from "@shared/ui/tooltip";
import { canvasCopy } from "@features/trips/presentation/copy/canvasCopy";
import { tripsListCopy } from "@features/trips/presentation/copy/listCopy";
import { tripDetailCopy } from "@features/trips/presentation/copy";
import { computeTripReadiness } from "@features/trips/presentation/hooks/useTripReadiness";
import { TripReadinessRail } from "@features/trips/presentation/components/trip-readiness/TripReadinessRail";
import { TripConfirmReserveButton } from "@features/trips/presentation/components/trip-readiness/TripConfirmReserveButton";
import { TripDetailRouteTab } from "@features/trips/presentation/components/trip-route/TripDetailRouteTab";
import { TripEditRedirect } from "@features/trips/presentation/pages/TripEditRedirect";
import { buildCreateTripInputFromWizardValues } from "@features/trips/presentation/pages/create/wizardToCreateTripInput";
import type { TripWizardFormValues } from "@features/trips/presentation/pages/create/components/validation";
import type { StopFormData } from "@features/trips/presentation/pages/create/components/stopDialogAddressMapper";

const mocks = vi.hoisted(() => ({
  mutateAsyncCreate: vi.fn(),
  mutateAsyncReplace: vi.fn(),
  mutateSchedule: vi.fn(),
  mutateAsyncUpdateTrip: vi.fn(),
  captureKeepBillingCollapsed: vi.fn(),
  toast: vi.fn(),
  scheduleOptions: undefined as
    | {
        onSuccess?: (result: {
          trip: Trip;
          warnings?: Array<{ code: string; message: string }>;
        }) => void;
      }
    | undefined,
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: mocks.toast }),
  };
});

vi.mock("@shared/permissions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/permissions")>();
  return {
    ...actual,
    usePermissions: () => ({
      hasPermission: () => true,
      isLoading: false,
      isAuthenticated: true,
      role: "admin",
    }),
    useRole: () => "admin",
  };
});

vi.mock("@features/trips/application", () => ({
  useCreateTrip: () => ({
    mutateAsync: mocks.mutateAsyncCreate,
    isPending: false,
  }),
  useClientCorridors: () => ({ data: [], isLoading: false }),
  useRouteEstimate: () => ({ data: null }),
  useTrips: () => ({
    data: {
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    },
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useDeleteTrip: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelTrip: () => ({ mutate: vi.fn(), isPending: false }),
  useReplaceTripStops: () => ({
    mutateAsync: mocks.mutateAsyncReplace,
    isPending: false,
  }),
  useScheduleTrip: (options?: {
    onSuccess?: (result: {
      trip: Trip;
      warnings?: Array<{ code: string; message: string }>;
    }) => void;
  }) => {
    mocks.scheduleOptions = options;
    return { mutate: mocks.mutateSchedule, isPending: false };
  },
  useUpdateTrip: () => ({
    mutateAsync: mocks.mutateAsyncUpdateTrip,
    isPending: false,
  }),
  useSetStopAppointment: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useReplanTripStops: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useTripChange: () => ({
    engineOn: false,
    dialog: {
      open: false,
      kind: "route",
      diffs: [],
      preview: null,
      previewFailed: false,
      requiresReason: false,
      reason: "",
      confirming: false,
      reasonError: null,
    },
    run: async (request: {
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    }) => {
      await request.execute({});
      return true;
    },
    confirm: vi.fn(),
    cancel: vi.fn(),
    setReason: vi.fn(),
    invalidate: vi.fn(),
    snapshot: vi.fn(),
  }),
  TripChangeDialogPendingError: class TripChangeDialogPendingError extends Error {},
  useTripWorkbenchSummary: () => ({
    summary: {
      draft: 0,
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      fiscalAttention: 0,
      overdue: 0,
    },
    isLoading: false,
    isFetching: false,
    hasError: false,
    refetch: vi.fn(),
  }),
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
  useClientCreditSummary: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@features/branches", () => ({
  BranchStatus: { ACTIVE: "active" },
  useBranches: () => ({
    data: { data: [], meta: undefined },
    isLoading: false,
  }),
}));

vi.mock("@features/dashboard/application/hooks/useDashboardActivation", () => ({
  useDashboardActivation: () => ({
    data: undefined,
    isLoading: false,
    isFetching: false,
  }),
}));

vi.mock(
  "@features/trips/presentation/pages/create/components/ReservePedidoStep",
  () => ({
    ReservePedidoStep: ({ afterClient }: { afterClient?: unknown }) => (
      <div>
        <div>pedido-step</div>
        {afterClient}
      </div>
    ),
  }),
);

vi.mock(
  "@features/trips/presentation/pages/create/components/ReserveAsignarStep",
  () => ({
    ReserveAsignarStep: () => <div>flota-step</div>,
  }),
);

vi.mock("@features/trips/presentation/components/trip-fiscal", () => ({
  useTripFiscalSheets: () => ({
    sheets: null,
    shouldShowFiscalWarningChipForStop: () => false,
    shouldShowFiscalCorrectionChipForStop: () => false,
    openFixSheet: vi.fn(),
  }),
}));

vi.mock("@shared/ui/address-picker", () => ({
  AddressPicker: ({ label }: { label?: string }) => (
    <button type="button">{label}</button>
  ),
}));

function MockStopConfirmSheet(props: {
  open: boolean;
  keepBillingCollapsed?: boolean;
  anatomy?: string;
  onSubmit: (data: StopFormData) => void;
}) {
  mocks.captureKeepBillingCollapsed(props.keepBillingCollapsed);
  if (!props.open) return null;
  return (
    <div data-testid="canvas-stop-sheet" data-anatomy={props.anatomy ?? "flat"}>
      <button
        type="button"
        onClick={() =>
          props.onSubmit({
            stopType: ["origin", "pickup"],
            locationName: "Bodega Norte",
            cityName: "Monterrey",
            satStateCode: "NLE",
            postalCode: "64000",
            street: "Calle Industria 1200",
            satCountryCode: "MEX",
            satMunicipalityCode: "039",
            sequenceOrder: 1,
          })
        }
      >
        submit-stop-no-rfc
      </button>
    </div>
  );
}

vi.mock(
  "@features/trips/presentation/pages/create/components/StopFormSheet",
  () => ({
    StopFormSheet: MockStopConfirmSheet,
  }),
);

/** F9 — alta usa TripStopSearchConfirmSheet (wrapper del formulario canónico). */
vi.mock(
  "@features/trips/presentation/components/trip-route/TripStopSearchConfirmSheet",
  () => ({
    TripStopSearchConfirmSheet: MockStopConfirmSheet,
  }),
);

import { TripsListPage } from "@features/trips/presentation/pages/TripsListPage";
import { TripCanvasPage } from "@features/trips/presentation/pages/create/TripCanvasPage";

const listCopy = tripsListCopy;
const shell = tripDetailCopy.shell;
const routeCopy = tripDetailCopy.route;

const draftTrip = {
  id: "trip-smoke-1",
  tripCode: "TR-SMOKE",
  status: TripStatus.DRAFT,
  clientId: "cli-1",
  originBranchId: null,
  cfdiDocumentIntent: "ingreso",
  scheduledDeparture: new Date("2026-08-14T10:00:00.000Z"),
  scheduledArrival: new Date("2026-08-15T18:00:00.000Z"),
  actualDeparture: null,
  originCity: "Monterrey",
  originState: null,
  destinationCity: "Saltillo",
  destinationState: null,
  vehicleId: "veh-1",
  driverId: "drv-1",
  costs: { baseRate: 1500 },
  updatedAt: new Date("2026-08-14T09:00:00.000Z"),
} as Trip;

function TestProviders({
  children,
  initialEntries = ["/trips"],
}: {
  children: ReactNode;
  initialEntries?: string[];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("ADR-0078 trip canvas intake smoke", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.captureKeepBillingCollapsed.mockClear();
    mocks.mutateAsyncReplace.mockResolvedValue(undefined);
  });

  it("listado: Reservar viaje va a /trips/new y no hay Alta completa ni wizard", async () => {
    const user = userEvent.setup();
    render(
      <TestProviders>
        <Routes>
          <Route path="/trips" element={<TripsListPage />} />
          <Route path="/trips/new" element={<div>canvas-route</div>} />
        </Routes>
      </TestProviders>,
    );

    const reserveButtons = screen.getAllByRole("button", {
      name: listCopy.actions.create,
    });
    expect(reserveButtons.length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "Alta completa" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Alta completa")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Pasos para crear/i),
    ).not.toBeInTheDocument();

    await user.click(reserveButtons[0]);
    expect(screen.getByText("canvas-route")).toBeInTheDocument();
  });

  it("canvas: una pantalla Pedido|Flota sin pasos wizard; payload create_intent=reserve", () => {
    render(
      <TestProviders initialEntries={["/trips/new"]}>
        <TripCanvasPage />
      </TestProviders>,
    );

    expect(
      screen.getByRole("heading", { name: canvasCopy.page.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(canvasCopy.columns.pedido)).toBeInTheDocument();
    expect(screen.getByText(canvasCopy.columns.flota)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: canvasCopy.submit.label }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Siguiente/i)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Pasos para crear/i),
    ).not.toBeInTheDocument();

    const payload = buildCreateTripInputFromWizardValues(
      {
        vehicleId: "11111111-1111-4111-8111-111111111111",
        driverId: "22222222-2222-4222-8222-222222222222",
        clientId: "33333333-3333-4333-8333-333333333333",
        scheduledDeparture: "2030-01-15T14:00",
        scheduledArrival: "",
        startMileage: 12000,
        originCity: "CDMX",
        destinationCity: "MTY",
        notes: "Canal: WhatsApp",
        baseRate: 35000,
        cfdiDocumentIntent: "ingreso",
        originBranchId: "",
        stops: [],
        cargos: [],
        expenses: [],
        internalStaff: [],
      } as unknown as TripWizardFormValues,
      { createIntent: "reserve" },
    );

    expect(payload.options).toEqual({ createIntent: "reserve" });
    const snake = deepToSnake(payload) as {
      options?: { create_intent?: string };
    };
    expect(snake.options?.create_intent).toBe("reserve");
  });

  it("redirect: /trips/:id/edit envía al detalle", () => {
    render(
      <TestProviders initialEntries={["/trips/trip-smoke-1/edit"]}>
        <Routes>
          <Route path="/trips/:id/edit" element={<TripEditRedirect />} />
          <Route
            path="/trips/:id"
            element={<div>detail:trip-smoke-1</div>}
          />
        </Routes>
      </TestProviders>,
    );

    expect(screen.getByText("detail:trip-smoke-1")).toBeInTheDocument();
  });

  it("detalle: riel draft + Confirmar reserva sin RFC/mercancías → schedule", async () => {
    const user = userEvent.setup();
    const readiness = computeTripReadiness(draftTrip, { cargoCount: 0 });

    render(
      <TestProviders>
        <TripReadinessRail status={TripStatus.DRAFT} items={readiness.items} />
        <TripConfirmReserveButton
          tripId="trip-smoke-1"
          tripCode="TR-SMOKE"
          status={TripStatus.DRAFT}
          clientId="cli-1"
          prospectiveAmount={1500}
          scheduledArrival={draftTrip.scheduledArrival}
          startMileage={1500}
        />
      </TestProviders>,
    );

    expect(readiness.items).toHaveLength(8);
    expect(screen.getByTestId("trip-readiness-rail")).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.scheduleGroup)).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.operateGroup)).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.fleet)).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.route)).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.cargoNeedsPickup)).toBeInTheDocument();
    expect(screen.getByText(shell.readiness.rate)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: shell.action.confirmReserve }),
    );

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByLabelText(/RFC/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/mercanc/i)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: shell.action.confirm }),
    );
    expect(mocks.mutateSchedule).toHaveBeenCalledWith("trip-smoke-1");
  });

  it("detalle: Confirmar reserva soft-warn VEHICLE_OVERLAP_SOFT (0071 E2)", async () => {
    const user = userEvent.setup();

    render(
      <TestProviders>
        <TripConfirmReserveButton
          tripId="trip-smoke-1"
          tripCode="TR-SMOKE"
          status={TripStatus.DRAFT}
          clientId="cli-1"
          prospectiveAmount={1500}
          scheduledArrival={draftTrip.scheduledArrival}
          startMileage={1500}
        />
      </TestProviders>,
    );

    await user.click(
      screen.getByRole("button", { name: shell.action.confirmReserve }),
    );
    await user.click(
      screen.getByRole("button", { name: shell.action.confirm }),
    );

    expect(mocks.mutateSchedule).toHaveBeenCalledWith("trip-smoke-1");
    mocks.scheduleOptions?.onSuccess?.({
      trip: { id: "trip-smoke-1", tripCode: "TR-SMOKE" } as Trip,
      warnings: [
        {
          code: "VEHICLE_OVERLAP_SOFT",
          message: "El vehículo ya está asignado al viaje RSV-001",
        },
      ],
    });

    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: shell.toast.scheduledTitle,
        variant: "success",
      }),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: shell.toast.overlapWarningTitle,
        description: "El vehículo ya está asignado al viaje RSV-001",
        variant: "warning",
      }),
    );
  });

  it("parada sin CP31: Completar domicilio abre Confirmar sin PUT de un solo extremo (D-R)", async () => {
    const user = userEvent.setup();
    render(
      <TestProviders>
        <TripDetailRouteTab
          trip={draftTrip}
          tripStatus={TripStatus.DRAFT}
          orderedStops={[]}
          progress={0}
          canEditStructural
        />
      </TestProviders>,
    );

    expect(screen.getByText(routeCopy.composer.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: routeCopy.action.addStop }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(routeCopy.action.openFullEdit),
    ).not.toBeInTheDocument();

    // D-R / F9c: captura vía «Elegir lugar» → Confirmar; sin PUT de un solo extremo.
    await user.click(
      screen.getAllByRole("button", { name: routeCopy.composer.choosePlace })[0]!,
    );
    expect(mocks.captureKeepBillingCollapsed).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("canvas-stop-sheet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "submit-stop-no-rfc" }));

    expect(mocks.mutateAsyncReplace).not.toHaveBeenCalled();
    expect(mocks.mutateAsyncUpdateTrip).not.toHaveBeenCalled();
    expect(screen.getByText(routeCopy.composer.title)).toBeInTheDocument();
  });
});
