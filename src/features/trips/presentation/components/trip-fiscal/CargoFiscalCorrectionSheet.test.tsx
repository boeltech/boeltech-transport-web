import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CargoStatus,
  StopStatus,
  StopType,
  tripQueryKeys,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import { mapApiStop } from "@features/trips/infrastructure/api/mappers";
import type { ApiStopTimes } from "@features/trips/infrastructure/api/stop-times-mappers";
import {
  apiStop,
  EMPTY_TIME,
  mx,
  pendingReport,
  registeredTime,
} from "@features/trips/test/stopTimesFixture";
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
    setValue: (
      name: string,
      value: unknown,
      options?: { shouldDirty?: boolean },
    ) => void;
  }) => (
    <>
      <button
        type="button"
        data-testid="mock-bump-weight"
        onClick={() => setValue("weightInKg", 13000, { shouldDirty: true })}
      >
        bump-weight
      </button>
      <button
        type="button"
        data-testid="mock-fill-create"
        onClick={() => {
          setValue("description", "Bebidas", { shouldDirty: true });
          setValue("satProductCode", "50202306", { shouldDirty: true });
          setValue("units", 5, { shouldDirty: true });
          setValue("weightInKg", 900, { shouldDirty: true });
        }}
      >
        fill-create
      </button>
    </>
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

  describe("hora de la entrega con `times`", () => {
    const departure = registeredTime("10:40", "Irene Salas");
    const renderDelivery = (times: ApiStopTimes) => {
      renderSheet({
        stops: [
          pickupA,
          mapApiStop(
            apiStop({
              id: "delivery-t",
              sequence_order: 2,
              stop_type: ["delivery"],
              location_name: "Bodega Lindero",
              status: "completed",
              times,
            }),
          ),
        ],
      });
      return screen.getByText(/Bodega Lindero/).textContent;
    };

    it("registrada: se muestra", () => {
      expect(
        renderDelivery({
          arrival: registeredTime("10:15", "Irene Salas"),
          departure,
        }),
      ).toMatch(/Bodega Lindero · .*10:15/);
    });

    it.each([
      ["por revisar", { ...EMPTY_TIME, report: pendingReport() }],
      [
        "calculada",
        {
          ...EMPTY_TIME,
          at: mx("10:15"),
          source: "calculated_at_close" as const,
        },
      ],
      [
        "del cierre",
        { ...EMPTY_TIME, at: mx("10:15"), source: "trip_close" as const },
      ],
    ])("%s: ni esa hora ni la salida en su lugar", (_name, arrival) => {
      expect(renderDelivery({ arrival, departure })).toMatch(
        /Bodega Lindero$/,
      );
    });

    it("sin `times`: usa la otra hora de la parada, como antes", () => {
      renderSheet({
        stops: [
          pickupA,
          { ...deliveryB, actualDeparture: new Date(mx("10:40")) },
        ],
      });
      expect(screen.getByText(/Cliente Oriente/)).toHaveTextContent(/10:40/);
    });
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

  it("N-2: el aviso concurrente con «Ver datos actuales» no vive en el cuerpo con scroll", async () => {
    const user = userEvent.setup({ delay: null });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = renderSheet({
      intent: "edit",
      cargo: sampleCargo,
      stops: [pickupA, deliveryA],
    });

    await user.type(
      screen.getByLabelText(copy.reason.label),
      "Peso mal capturado en patio",
    );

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

    const scrollBody = screen.getByTestId("cargo-fiscal-correction-body");
    expect(scrollBody.className).toMatch(/overflow-y-auto/);

    const reload = screen.getByRole("button", { name: copy.concurrent.reload });
    const notice = screen.getByTestId("cargo-fiscal-concurrent-notice");
    expect(notice).toContainElement(
      screen.getByText(copy.concurrent.title),
    );
    expect(notice).toContainElement(reload);
    expect(scrollBody.contains(notice)).toBe(false);
    expect(scrollBody.contains(reload)).toBe(false);
    expect(
      screen.getByRole("button", { name: copy.correctCargo.submit }),
    ).toBeVisible();
  });

  describe("M-1: versión y carga de referencia fijadas al abrir", () => {
    const V0 = "2026-01-01T00:00:00.000Z";
    const V1 = "2026-01-01T00:10:00.000Z";
    const reloadedCargo = { ...sampleCargo, units: 30 } as unknown as TripCargo;

    function newClient() {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      // El viaje y sus cargas ya están en caché (los pidió la pantalla); el refetch devuelve lo nuevo.
      queryClient.setQueryDefaults(tripQueryKeys.detail("trip-1"), {
        queryFn: async () => ({ updatedAt: V1 }),
      });
      queryClient.setQueryDefaults(tripQueryKeys.cargos("trip-1"), {
        queryFn: async () => [reloadedCargo],
      });
      queryClient.setQueryData(tripQueryKeys.detail("trip-1"), {
        updatedAt: V0,
      });
      queryClient.setQueryData(tripQueryKeys.cargos("trip-1"), [sampleCargo]);
      return queryClient;
    }

    function sheetUi(
      queryClient: QueryClient,
      props: Partial<
        React.ComponentProps<typeof CargoFiscalCorrectionSheet>
      > = {},
    ) {
      return (
        <QueryClientProvider client={queryClient}>
          <CargoFiscalCorrectionSheet
            mode="apply-now"
            intent="edit"
            tripId="trip-1"
            tripCode="TLX-2398"
            expectedUpdatedAt={V0}
            stops={[pickupA, deliveryA]}
            cargo={sampleCargo}
            open
            onOpenChange={vi.fn()}
            {...props}
          />
        </QueryClientProvider>
      );
    }

    it("props recargados con el panel abierto: manda la versión de apertura y solo lo tocado", async () => {
      const user = userEvent.setup({ delay: null });
      const queryClient = newClient();
      const { rerender } = render(sheetUi(queryClient));

      rerender(
        sheetUi(queryClient, { expectedUpdatedAt: V1, cargo: reloadedCargo }),
      );

      await user.click(screen.getByTestId("mock-bump-weight"));
      await user.type(
        screen.getByLabelText(copy.reason.label),
        "Peso mal capturado en patio",
      );
      await user.click(
        screen.getByRole("button", { name: copy.correctCargo.submit }),
      );

      await waitFor(() => expect(patchMutateAsync).toHaveBeenCalledTimes(1));
      const payload = patchMutateAsync.mock.calls[0]?.[0] as Record<
        string,
        unknown
      >;
      expect(payload.expectedUpdatedAt).toBe(V0);
      expect(payload.weightInKg).toBe(13000);
      expect(payload).not.toHaveProperty("units");
      expect(payload).not.toHaveProperty("description");
    });

    it("«Ver datos actuales» actualiza versión y carga de referencia; no reenvía lo que cambió otra persona", async () => {
      const user = userEvent.setup({ delay: null });
      const queryClient = newClient();
      const { rerender } = render(sheetUi(queryClient));

      await user.click(screen.getByTestId("mock-bump-weight"));
      await user.type(
        screen.getByLabelText(copy.reason.label),
        "Peso mal capturado en patio",
      );
      act(() => {
        patchOnError?.(
          new ApiError("Viaje cambió", 409, "TRIP_CHANGED_CONCURRENTLY"),
        );
      });
      rerender(
        sheetUi(queryClient, { expectedUpdatedAt: V1, cargo: reloadedCargo }),
      );

      await user.click(
        screen.getByRole("button", { name: copy.concurrent.reload }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: copy.concurrent.reload }),
        ).not.toBeInTheDocument(),
      );

      expect(screen.getByLabelText(copy.reason.label)).toHaveValue(
        "Peso mal capturado en patio",
      );
      await user.click(
        screen.getByRole("button", { name: copy.correctCargo.submit }),
      );

      await waitFor(() => expect(patchMutateAsync).toHaveBeenCalledTimes(1));
      const payload = patchMutateAsync.mock.calls[0]?.[0] as Record<
        string,
        unknown
      >;
      expect(payload.expectedUpdatedAt).toBe(V1);
      expect(payload.weightInKg).toBe(13000);
      expect(payload).not.toHaveProperty("units");
    });

    it("«Guardar y agregar otra»: tras el guardado propio el siguiente manda la versión nueva", async () => {
      const user = userEvent.setup({ delay: null });
      const onSavedAndAddAnother = vi.fn();
      render(
        sheetUi(newClient(), {
          intent: "create",
          cargo: null,
          onSavedAndAddAnother,
        }),
      );

      await user.click(screen.getByTestId("mock-fill-create"));
      await user.type(
        screen.getByLabelText(copy.reason.label),
        "Carga agregada después del cierre",
      );
      await user.click(
        screen.getByRole("button", { name: copy.addCargo.submitAndAnother }),
      );
      await waitFor(() => expect(onSavedAndAddAnother).toHaveBeenCalledTimes(1));
      expect(createMutateAsync.mock.calls[0]?.[0]).toMatchObject({
        expectedUpdatedAt: V0,
      });

      await user.click(screen.getByTestId("mock-fill-create"));
      await user.type(
        screen.getByLabelText(copy.reason.label),
        "Otra carga agregada después",
      );
      await user.click(
        screen.getByRole("button", { name: copy.addCargo.submit }),
      );
      await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(2));
      expect(createMutateAsync.mock.calls[1]?.[0]).toMatchObject({
        expectedUpdatedAt: V1,
      });
    });
  });
});
