import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  CargoStatus,
  StopStatus,
  StopType,
  TripStatus,
  type Trip,
  type TripCargo,
  type TripChangePolicy,
  type TripStop,
} from "@features/trips/domain";
import { segmentPairKey, type MatrixSegmentInput } from "@shared/geolocation";
import { trackingCopy } from "../../copy";
import { PlanReturnSheet } from "./PlanReturnSheet";

const copy = trackingCopy.planReturnSheet;

const BEFORE_UPDATED_AT = new Date("2026-05-28T07:00:00.000Z");
const AFTER_REPLAN_UPDATED_AT = new Date("2026-05-28T08:15:00.000Z");
const BEFORE_ISO = BEFORE_UPDATED_AT.toISOString();
const AFTER_ISO = AFTER_REPLAN_UPDATED_AT.toISOString();
const REASON = "Cliente pidio retorno al CEDIS";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  replanMutateAsync: vi.fn(),
  patchRateMutateAsync: vi.fn(),
  registerEventMutateAsync: vi.fn(),
  toast: vi.fn(),
  pickerProps: null as Record<string, unknown> | null,
}));

vi.mock(
  "@shared/geolocation/application/segmentDistanceLookup",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@shared/geolocation/application/segmentDistanceLookup")
      >();
    mocks.lookup.mockImplementation(actual.lookupSegmentDistances);
    return { ...actual, lookupSegmentDistances: mocks.lookup };
  },
);

vi.mock("@features/auth", () => ({
  useAuth: () => ({
    user: { getFullName: () => "Ana Lopez" },
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("@features/trips/application", () => ({
  useReplanTripStops: () => ({
    mutateAsync: mocks.replanMutateAsync,
    isPending: false,
  }),
  usePatchTripBaseRate: () => ({
    mutateAsync: mocks.patchRateMutateAsync,
    isPending: false,
  }),
  useRegisterTrackingEvent: () => ({
    mutateAsync: mocks.registerEventMutateAsync,
    isPending: false,
  }),
}));

vi.mock("../trip-change", () => ({
  TripChangeControlBanner: () => null,
}));

vi.mock("../trip-route/TripStopSearchConfirmSheet", () => ({
  TripStopSearchConfirmSheet: (props: Record<string, unknown>) => {
    mocks.pickerProps = props;
    return null;
  },
}));

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
});

function makeStop(overrides: Partial<TripStop> = {}): TripStop {
  return {
    id: "origin",
    tenantId: "tenant-1",
    tripId: "trip-1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN, StopType.PICKUP],
    addressId: null,
    clientId: null,
    clientAddressId: null,
    sourceAddressId: "addr-mty",
    address: "Calle 1",
    city: "Monterrey",
    state: "NL",
    postalCode: "64000",
    latitude: 25.67,
    longitude: -100.31,
    locationName: "CEDIS Monterrey",
    contactName: null,
    contactPhone: null,
    estimatedArrival: null,
    actualArrival: new Date("2026-01-01T08:00:00Z"),
    estimatedDeparture: null,
    actualDeparture: new Date("2026-01-01T09:00:00Z"),
    status: StopStatus.COMPLETED,
    notes: null,
    idUbicacion: null,
    street: "Calle 1",
    exteriorNumber: "100",
    interiorNumber: null,
    colonia: "Centro",
    reference: null,
    satCountryCode: "MEX",
    satEstadoCode: "NLE",
    satMunicipioCode: "039",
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
    createdAt: new Date("2026-05-13T00:00:00.000Z"),
    updatedAt: new Date("2026-05-13T00:00:00.000Z"),
    ...overrides,
  };
}

function makeCargo(overrides: Partial<TripCargo> = {}): TripCargo {
  return {
    id: "cargo-1",
    tenantId: "tenant-1",
    tripId: "trip-1",
    clientId: "client-1",
    description: "Bebidas embotelladas",
    productType: null,
    weight: 100,
    volume: null,
    units: 8,
    declaredValue: null,
    aseguraCarga: null,
    polizaCarga: null,
    rate: 0,
    currency: "MXN",
    movements: [
      {
        stopIndex: 0,
        movementType: "pickup",
        weight: 100,
        units: 8,
        completedAt: null,
        notes: null,
        stopId: "origin",
      },
      {
        stopIndex: 1,
        movementType: "delivery",
        weight: 100,
        units: 8,
        completedAt: null,
        notes: null,
        stopId: "saltillo",
      },
    ],
    status: CargoStatus.RETURNED,
    pickedUpAt: null,
    deliveredAt: null,
    notes: null,
    specialInstructions: null,
    satProductCode: null,
    satProductDescription: null,
    satUnitCode: null,
    satUnitName: null,
    weightInKg: 6200,
    dimensions: null,
    hazardousMaterial: null,
    requiresHazmat: false,
    hazardousMaterialCode: null,
    packagingType: null,
    packagingDescription: null,
    sectorRequirements: null,
    createdAt: new Date("2026-05-13T00:00:00.000Z"),
    updatedAt: new Date("2026-05-13T00:00:00.000Z"),
    ...overrides,
  } as TripCargo;
}

function engineOnPolicy(): TripChangePolicy {
  return {
    invoice: {
      id: null,
      folio: null,
      state: "none",
      stampingState: null,
    },
    types: {
      route_replan: {
        mode: "direct",
        outcome: "allowed",
        requiresReason: true,
        reasonCode: null,
        action: null,
      },
    },
  };
}

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "VJ-001",
    status: TripStatus.IN_PROGRESS,
    scheduledDeparture: new Date("2026-05-28T08:00:00.000Z"),
    scheduledArrival: new Date("2026-05-28T18:00:00.000Z"),
    actualDeparture: null,
    actualArrival: null,
    updatedAt: BEFORE_UPDATED_AT,
    mileage: { start: 100_000, end: null },
    clientId: "client-1",
    client: { id: "client-1", legalName: "Transportes Alfa" },
    costs: {
      baseRate: 28500,
      fuelCost: 0,
      tollCost: 0,
      otherCosts: 0,
      totalCost: 0,
    },
    invoicing: {
      hasActiveInvoice: false,
      hasActivePrimaryInvoice: false,
      hasActivePrincipalInvoice: false,
      primaryTransportInvoiceId: null,
      canGenerateInvoice: true,
      canGenerateAccessoryInvoice: false,
      canGenerateFalseTripInvoice: false,
      hasActiveSplit: false,
      splitLegsInvoiced: 0,
      splitLegsTotal: 0,
      canGenerateSplitShareInvoice: false,
      cartaPorteAttached: false,
      invoiceId: null,
      invoiceFolio: null,
      invoiceCfdiUuid: null,
      invoiceStatus: null,
      accessoryInvoices: [],
      blockReason: null,
    },
    ...overrides,
  } as Trip;
}

const origin = makeStop();
const saltillo = makeStop({
  id: "saltillo",
  sequenceOrder: 2,
  stopType: [StopType.WAYPOINT, StopType.DELIVERY],
  status: StopStatus.IN_PROGRESS,
  actualArrival: new Date("2026-01-01T11:00:00Z"),
  actualDeparture: null,
  locationName: "Bodega Saltillo",
  city: "Saltillo",
  latitude: 25.42,
  longitude: -100.99,
  sourceAddressId: "addr-sal",
});

function renderSheet(trip: Trip) {
  return render(
    <PlanReturnSheet
      trip={trip}
      cargos={[makeCargo()]}
      orderedStops={[origin, saltillo]}
      canAdjustRate
      vehicleLabel="U-12"
      open
      onOpenChange={vi.fn()}
      onEditInRoute={vi.fn()}
    />,
  );
}

async function saveReturn(options: {
  adjustRate?: boolean;
  reason?: string;
}) {
  const user = userEvent.setup();
  if (options.adjustRate) {
    await user.click(screen.getByText(copy.adjustRate));
  }
  if (options.reason) {
    await user.type(screen.getByLabelText("Motivo"), options.reason);
  }
  await user.click(screen.getByRole("button", { name: copy.footerSave }));
}

describe("PlanReturnSheet — J-4 tarifa tras replaneo", () => {
  beforeEach(() => {
    mocks.replanMutateAsync.mockReset();
    mocks.patchRateMutateAsync.mockReset();
    mocks.registerEventMutateAsync.mockReset();
    mocks.toast.mockReset();
    mocks.pickerProps = null;
    mocks.patchRateMutateAsync.mockResolvedValue(makeTrip());
    mocks.registerEventMutateAsync.mockResolvedValue({});
  });

  it("J-4 diente: motor on manda el updatedAt que devolvió el replaneo, no el de antes", async () => {
    const trip = makeTrip({ changePolicy: engineOnPolicy() });
    mocks.replanMutateAsync.mockResolvedValue({
      ...trip,
      updatedAt: AFTER_REPLAN_UPDATED_AT,
      stops: [origin, saltillo],
    });

    renderSheet(trip);
    await saveReturn({ adjustRate: true, reason: REASON });

    await waitFor(() => {
      expect(mocks.patchRateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mocks.replanMutateAsync).toHaveBeenCalledTimes(1);
    expect(mocks.replanMutateAsync.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        meta: expect.objectContaining({
          expectedUpdatedAt: BEFORE_ISO,
          reason: REASON,
        }),
      }),
    );
    expect(mocks.patchRateMutateAsync).toHaveBeenCalledWith({
      baseRate: 28500,
      meta: {
        expectedUpdatedAt: AFTER_ISO,
        reason: REASON,
      },
    });
    expect(mocks.patchRateMutateAsync.mock.calls[0]?.[0]).not.toEqual(
      expect.objectContaining({
        meta: expect.objectContaining({ expectedUpdatedAt: BEFORE_ISO }),
      }),
    );
  });

  it("sin ajuste de tarifa solo replanea; patchRate no se llama", async () => {
    const trip = makeTrip({ changePolicy: engineOnPolicy() });
    mocks.replanMutateAsync.mockResolvedValue({
      ...trip,
      updatedAt: AFTER_REPLAN_UPDATED_AT,
      stops: [origin, saltillo],
    });

    renderSheet(trip);
    await saveReturn({ reason: REASON });

    await waitFor(() => {
      expect(mocks.replanMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mocks.patchRateMutateAsync).not.toHaveBeenCalled();
  });

  it("motor off: patchRate recibe solo el número, sin expected_updated_at", async () => {
    const trip = makeTrip({ changePolicy: null });
    mocks.replanMutateAsync.mockResolvedValue({
      ...trip,
      updatedAt: AFTER_REPLAN_UPDATED_AT,
      stops: [origin, saltillo],
    });

    renderSheet(trip);
    await saveReturn({ adjustRate: true });

    await waitFor(() => {
      expect(mocks.patchRateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mocks.patchRateMutateAsync).toHaveBeenCalledWith(28500);
    expect(mocks.replanMutateAsync.mock.calls[0]?.[0]).toEqual(
      expect.any(Array),
    );
  });

  it("si la tarifa falla, conserva el aviso de que la ruta sí se guardó", async () => {
    const trip = makeTrip({ changePolicy: engineOnPolicy() });
    mocks.replanMutateAsync.mockResolvedValue({
      ...trip,
      updatedAt: AFTER_REPLAN_UPDATED_AT,
      stops: [origin, saltillo],
    });
    mocks.patchRateMutateAsync.mockRejectedValue(new Error("409"));

    renderSheet(trip);
    await saveReturn({ adjustRate: true, reason: REASON });

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: copy.rateFailedRouteSaved,
          variant: "warning",
        }),
      );
    });
    expect(mocks.replanMutateAsync).toHaveBeenCalledTimes(1);
  });
});

describe("PlanReturnSheet — picker de Otro lugar", () => {
  beforeEach(() => {
    mocks.pickerProps = null;
  });

  it("pasa recorte de Confirmar: billing colapsado, sin ETA obligatoria y domicilio operable", async () => {
    const user = userEvent.setup();
    renderSheet(makeTrip({ changePolicy: engineOnPolicy() }));

    await user.click(screen.getByText(copy.whereOther));

    expect(mocks.pickerProps).toEqual(
      expect.objectContaining({
        keepBillingCollapsed: true,
        requireDestinationEstimatedArrival: false,
        requireOperableDomicileDespiteAddressId: true,
        category: "destination",
      }),
    );
  });
});

describe("PlanReturnSheet: km del retorno", () => {
  const answer = (segments: MatrixSegmentInput[], outcome = "map") =>
    new Map(
      segments.map((segment) => [
        segmentPairKey(segment),
        {
          distanceKm: 91.4,
          outcome,
          provider: "mapbox",
          source: "mapbox_matrix",
          confidence: "high",
          computedAt: "2027-01-12T18:00:00.000Z",
        },
      ]),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.replanMutateAsync.mockResolvedValue({ stops: [origin, saltillo] });
    mocks.registerEventMutateAsync.mockResolvedValue({});
  });

  it("consulta al guardar y manda los km del mapa", async () => {
    mocks.lookup.mockImplementation(async (segments) => answer(segments));
    renderSheet(makeTrip({ changePolicy: null }));
    expect(mocks.lookup).not.toHaveBeenCalled();
    await saveReturn({});

    await waitFor(() =>
      expect(mocks.replanMutateAsync).toHaveBeenCalledTimes(1),
    );
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    expect(mocks.replanMutateAsync.mock.calls[0]![0].at(-1)).toMatchObject({
      distanceFromPreviousKm: 91.4,
      distanceSource: "mapbox_matrix",
    });
  });

  it.each([
    ["con bitácora", true, trackingCopy.planReturn.toastSaved],
    ["con bitácora pendiente", false, trackingCopy.planReturn.toastBitacoraPending],
  ])("%s, el aviso dice que quedó estimada", async (_, logged, title) => {
    mocks.lookup.mockImplementation(async (segments) =>
      answer(segments, "no_response"),
    );
    if (!logged) {
      mocks.registerEventMutateAsync.mockRejectedValue(new Error("sin red"));
    }
    renderSheet(makeTrip({ changePolicy: null }));
    await saveReturn({});
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title,
          description: expect.stringContaining(
            "\nNo pudimos consultar el mapa. Se guarda una distancia estimada: 91.4 km.",
          ),
          variant: "warning",
          duration: 10_000,
        }),
      ),
    );
  });

  it("cerrar mientras consulta no guarda aunque llegue la respuesta", async () => {
    let release!: () => void;
    mocks.lookup.mockImplementation(
      (segments) =>
        new Promise((resolve) => {
          release = () => resolve(answer(segments));
        }),
    );
    const trip = makeTrip({ changePolicy: null });
    const { rerender } = renderSheet(trip);
    await saveReturn({});
    expect(
      screen.getByRole("button", { name: "Calculando la distancia…" }),
    ).toBeDisabled();

    rerender(
      <PlanReturnSheet
        trip={trip}
        cargos={[makeCargo()]}
        orderedStops={[origin, saltillo]}
        canAdjustRate
        vehicleLabel="U-12"
        open={false}
        onOpenChange={vi.fn()}
        onEditInRoute={vi.fn()}
      />,
    );
    await act(async () => release());
    expect(mocks.replanMutateAsync).not.toHaveBeenCalled();
  });
});
