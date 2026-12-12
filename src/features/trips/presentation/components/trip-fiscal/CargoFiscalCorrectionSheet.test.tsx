import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CargoStatus,
  StopStatus,
  StopType,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { CargoFiscalCorrectionSheet } from "./CargoFiscalCorrectionSheet";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";

const createMutateAsync = vi.fn();
const patchMutateAsync = vi.fn();
let patchOnError: ((error: unknown) => void) | undefined;

const overlayState = vi.hoisted(() => ({
  submissionError: null as string | null,
  showOverlayError: vi.fn((msg: string) => {
    overlayState.submissionError = msg;
  }),
  clearOverlayError: vi.fn(() => {
    overlayState.submissionError = null;
  }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
  useOverlayMutationFeedback: () => ({
    get submissionError() {
      return overlayState.submissionError;
    },
    showOverlayError: overlayState.showOverlayError,
    clearOverlayError: overlayState.clearOverlayError,
  }),
}));

vi.mock("@features/trips/application", () => ({
  useCreateCargoFiscal: () => ({
    mutateAsync: createMutateAsync,
    isPending: false,
  }),
  usePatchCargoFiscal: (
    _tripId: string,
    _cargoId: string,
    options?: { onError?: (error: unknown) => void },
  ) => {
    patchOnError = options?.onError;
    return {
      mutateAsync: patchMutateAsync,
      isPending: false,
    };
  },
}));

vi.mock("../../pages/create/components/cargo-movement", () => ({
  CargoMovementSheetProductSection: () => (
    <div data-testid="mock-product-section" />
  ),
  CargoMovementSheetQuantityWeightSection: ({
    setValue,
  }: {
    setValue: (name: string, value: unknown) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-bump-weight"
      onClick={() => setValue("weightInKg", 13000)}
    >
      bump-weight
    </button>
  ),
  CargoProductRequirementsSection: () => (
    <div data-testid="mock-requirements-section" />
  ),
}));

vi.mock(
  "../../pages/create/components/cargo-movement/CargoOptionalSection",
  () => ({
    CargoOptionalSection: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="mock-optional">{children}</div>
    ),
  }),
);

const copy = tripFiscalCopy.postClose;

function stop(
  partial: Partial<TripStop> &
    Pick<TripStop, "id" | "sequenceOrder" | "stopType">,
): TripStop {
  return {
    tenantId: "t1",
    tripId: "trip-1",
    addressId: null,
    clientId: null,
    clientAddressId: null,
    address: "Calle",
    city: "Monterrey",
    state: "NL",
    postalCode: "64000",
    latitude: null,
    longitude: null,
    locationName: partial.locationName ?? `Parada ${partial.sequenceOrder}`,
    contactName: null,
    contactPhone: null,
    estimatedArrival: null,
    actualArrival: null,
    estimatedDeparture: null,
    actualDeparture: null,
    status: StopStatus.COMPLETED,
    notes: null,
    idUbicacion: null,
    street: null,
    exteriorNumber: null,
    interiorNumber: null,
    colonia: null,
    reference: null,
    satCountryCode: null,
    satEstadoCode: null,
    satMunicipioCode: null,
    satLocalidadCode: null,
    satColoniaCode: null,
    rfcRemitenteDestinatario: null,
    nombreRemitenteDestinatario: null,
    deliveryRfcRemitenteDestinatario: null,
    deliveryNombreRemitenteDestinatario: null,
    remitentePartnerId: null,
    destinatarioPartnerId: null,
    distanceFromPreviousKm: null,
    distanceSource: null,
    distanceProvider: null,
    distanceConfidence: null,
    distanceComputedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  } as TripStop;
}

const pickupA = stop({
  id: "pickup-a",
  sequenceOrder: 0,
  stopType: [StopType.PICKUP],
  locationName: "Bodega Norte",
  actualDeparture: new Date("2026-06-01T10:00:00.000Z"),
});
const pickupB = stop({
  id: "pickup-b",
  sequenceOrder: 1,
  stopType: [StopType.PICKUP],
  locationName: "Bodega Sur",
});
const deliveryA = stop({
  id: "delivery-a",
  sequenceOrder: 2,
  stopType: [StopType.DELIVERY],
  locationName: "Cliente Centro",
  actualArrival: new Date("2026-06-01T18:00:00.000Z"),
});
const deliveryB = stop({
  id: "delivery-b",
  sequenceOrder: 3,
  stopType: [StopType.DELIVERY],
  locationName: "Cliente Oriente",
});

const sampleCargo = {
  id: "cargo-1",
  description: "Bebidas",
  status: CargoStatus.DELIVERED,
  weight: 12400,
  weightInKg: 12400,
  units: 18,
  satProductCode: "50202306",
  satProductDescription: "Refrescos",
  satUnitCode: "XPK",
  satUnitName: "Tarima",
  hazardousMaterial: false,
  requiresHazmat: false,
  movements: [
    {
      id: "mov-1",
      stopId: "pickup-a",
      stopIndex: 0,
      movementType: "pickup",
      weight: 12400,
      units: 18,
      completedAt: "2026-06-01T10:00:00.000Z",
      notes: null,
    },
    {
      id: "mov-2",
      stopId: "delivery-a",
      stopIndex: 2,
      movementType: "delivery",
      weight: 12400,
      units: 18,
      completedAt: "2026-06-01T18:00:00.000Z",
      notes: null,
    },
  ],
} as unknown as TripCargo;

function renderSheet(
  props: Partial<React.ComponentProps<typeof CargoFiscalCorrectionSheet>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CargoFiscalCorrectionSheet
        mode="apply-now"
        intent="create"
        tripId="trip-1"
        tripCode="TLX-2398"
        expectedUpdatedAt="2026-01-01T00:00:00.000Z"
        stops={[pickupA, deliveryA]}
        open
        onOpenChange={vi.fn()}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe("CargoFiscalCorrectionSheet", () => {
  beforeEach(() => {
    createMutateAsync.mockReset();
    patchMutateAsync.mockReset();
    createMutateAsync.mockResolvedValue({});
    patchMutateAsync.mockResolvedValue({});
    patchOnError = undefined;
    overlayState.submissionError = null;
    overlayState.showOverlayError.mockClear();
    overlayState.clearOverlayError.mockClear();
  });

  it("alta: título y paradas únicas en solo lectura", () => {
    renderSheet({ intent: "create" });
    expect(
      screen.getByRole("heading", { name: copy.addCargo.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.addCargo.context("TLX-2398")),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bodega Norte/)).toBeInTheDocument();
    expect(screen.getByText(/Cliente Centro/)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(copy.whereSection.pickupLabel),
    ).not.toBeInTheDocument();
  });

  it("alta con varias paradas: selectores de recogida y entrega", () => {
    renderSheet({
      intent: "create",
      stops: [pickupA, pickupB, deliveryA, deliveryB],
    });
    expect(
      screen.getByLabelText(copy.whereSection.pickupLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(copy.whereSection.deliveryLabel),
    ).toBeInTheDocument();
  });

  it("corrección: título y dónde fue de solo lectura; patch solo peso", async () => {
    const user = userEvent.setup({ delay: null });
    renderSheet({
      intent: "edit",
      cargo: sampleCargo,
      stops: [pickupA, deliveryA],
    });
    expect(screen.getByText(copy.correctCargo.title)).toBeInTheDocument();
    expect(
      screen.getByText(/No se corrige: el viaje ya terminó/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.addCargo.submitAndAnother }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByTestId("mock-bump-weight"));
    await user.type(
      screen.getByLabelText(copy.reason.label),
      "Peso mal capturado en patio",
    );
    await user.click(
      screen.getByRole("button", { name: copy.correctCargo.submit }),
    );

    await expect(patchMutateAsync).toHaveBeenCalled();
    const payload = patchMutateAsync.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload).toMatchObject({
      weightInKg: 13000,
      reason: "Peso mal capturado en patio",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(payload).not.toHaveProperty("description");
    expect(payload).not.toHaveProperty("satProductCode");
  });

  it("409 concurrente: conserva el motivo y muestra recarga", async () => {
    const user = userEvent.setup({ delay: null });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = renderSheet({
      intent: "edit",
      cargo: sampleCargo,
      stops: [pickupA, deliveryA],
    });

    const reasonInput = screen.getByLabelText(copy.reason.label);
    await user.type(reasonInput, "Peso mal capturado en patio");

    expect(patchOnError).toBeTypeOf("function");
    act(() => {
      patchOnError?.(
        new ApiError("Viaje cambió", 409, "TRIP_CHANGED_CONCURRENTLY"),
      );
    });

    rerender(
      <QueryClientProvider client={queryClient}>
        <CargoFiscalCorrectionSheet
          mode="apply-now"
          intent="edit"
          tripId="trip-1"
          tripCode="TLX-2398"
          expectedUpdatedAt="2026-01-01T00:00:00.000Z"
          stops={[pickupA, deliveryA]}
          cargo={sampleCargo}
          open
          onOpenChange={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(reasonInput).toHaveValue("Peso mal capturado en patio");
    expect(overlayState.showOverlayError).toHaveBeenCalledWith(
      copy.concurrent.body,
    );
    expect(screen.getByText(copy.concurrent.title)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.concurrent.reload }),
    ).toBeInTheDocument();
  });
});
