/**
 * Smoke WS-G — flujo edición fiscal post-cierre (timbrar → corregir RFC → retimbrar).
 * Mock de API; no requiere backend ni Playwright.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@shared/ui/tooltip";
import type { Invoice } from "@features/invoicing/domain";
import { InvoiceActions } from "@features/invoicing/presentation/components/InvoiceActions";
import { TripStatus, type Trip, type TripStop } from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";

const TRIP_ID = "trip-smoke-1";
const STOP_ID = "stop-smoke-1";
const INVOICE_ID = "inv-smoke-1";

const mockStamp = vi.fn();
const mockPatchFiscal = vi.fn();
const mockFindTripById = vi.fn();
const mockToast = vi.fn();

type ToastPayload = {
  variant?: string;
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
};

let lastDestructiveToast: ToastPayload | undefined;

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: {
    stamp: (...args: unknown[]) => mockStamp(...args),
    delete: vi.fn(),
    getById: vi.fn(),
    getAll: vi.fn(),
    getPayments: vi.fn(),
    getPrefillFromTrip: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    cancel: vi.fn(),
    substituteStamped: vi.fn(),
    createPayment: vi.fn(),
    openPdf: vi.fn(),
    downloadXml: vi.fn(),
  },
}));

vi.mock("@features/trips/infrastructure", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@features/trips/infrastructure")
  >();
  return {
    ...actual,
    tripRepository: {
      ...actual.tripRepository,
      findById: (...args: unknown[]) => mockFindTripById(...args),
    },
  };
});

vi.mock("@features/trips/infrastructure/tripStopFiscalApi", () => ({
  tripStopFiscalApi: {
    patch: (...args: unknown[]) => mockPatchFiscal(...args),
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    isLoading: false,
    isAuthenticated: true,
    role: "admin",
  }),
  useRole: () => "admin",
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({
      toast: (payload: ToastPayload) => {
        mockToast(payload);
        if (payload.variant === "destructive") {
          lastDestructiveToast = payload;
        }
      },
    }),
  };
});

const STOP_DEFAULTS = {
  tenantId: "tenant-smoke",
  tripId: TRIP_ID,
  addressId: "addr-1",
  clientId: "client-1",
  address: "Av. Principal 100",
  city: "Monterrey",
  state: "NL",
  postalCode: "64000",
  latitude: null,
  longitude: null,
  locationName: "Destino Demo",
  contactName: null,
  contactPhone: null,
  estimatedArrival: null,
  actualArrival: null,
  estimatedDeparture: null,
  actualDeparture: null,
  status: "completed" as const,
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
  nombreRemitenteDestinatario: "Cliente Demo",
  deliveryRfcRemitenteDestinatario: null,
  deliveryNombreRemitenteDestinatario: null,
  remitentePartnerId: null,
  destinatarioPartnerId: null,
  distanceFromPreviousKm: 120,
  distanceSource: "manual" as const,
  distanceProvider: null,
  distanceConfidence: null,
  distanceComputedAt: null,
  createdAt: new Date("2026-06-01T10:00:00.000Z"),
  updatedAt: new Date("2026-06-01T10:00:00.000Z"),
} as const;

function createStop(
  overrides: Partial<TripStop> & Pick<TripStop, "id" | "sequenceOrder" | "stopType">,
): TripStop {
  return { ...STOP_DEFAULTS, ...overrides } as TripStop;
}

function createTrip(stops: TripStop[]): Trip {
  return {
    id: TRIP_ID,
    tenantId: "tenant-smoke",
    tripCode: "V-SMOKE-001",
    vehicleId: "veh-1",
    driverId: "drv-1",
    clientId: "client-1",
    scheduledDeparture: new Date("2026-06-01T08:00:00.000Z"),
    scheduledArrival: new Date("2026-06-01T18:00:00.000Z"),
    actualDeparture: new Date("2026-06-01T08:30:00.000Z"),
    actualArrival: new Date("2026-06-01T17:45:00.000Z"),
    mileage: { start: 1000, end: 1120 },
    originCity: "Monterrey",
    originState: "NL",
    destinationCity: "Saltillo",
    destinationState: "COAH",
    cargo: {
      description: "Carga demo",
      weight: 1000,
      volume: null,
      units: null,
      value: null,
    },
    costs: {
      fuel: 0,
      tolls: 0,
      maintenance: 0,
      driver: 0,
      other: 0,
      total: 0,
    },
    detailedCosts: null,
    profitability: null,
    status: TripStatus.COMPLETED,
    notes: null,
    cancellationReason: null,
    invoicing: {
      hasActiveInvoice: true,
      hasActivePrimaryInvoice: true,
      canGenerateInvoice: false,
      canGenerateAccessoryInvoice: true,
      invoiceId: INVOICE_ID,
      invoiceFolio: "A-100",
      invoiceCfdiUuid: null,
      invoiceStatus: "draft",
      accessoryInvoices: [],
      blockReason: null,
    },
    requiresFiscalAttention: true,
    fiscalActionRequired: null,
    totalDistRec: 120,
    idCcp: null,
    cfdiDocumentIntent: "ingreso",
    createdAt: new Date("2026-06-01T07:00:00.000Z"),
    updatedAt: new Date("2026-06-01T18:00:00.000Z"),
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin Demo",
    updatedByName: "Admin Demo",
    stops,
  } as unknown as Trip;
}

function createInvoice(): Invoice {
  return {
    id: INVOICE_ID,
    tenantId: "tenant-smoke",
    serie: "A",
    folio: 100,
    cfdiUuid: null,
    invoiceType: "ingreso",
    parentInvoiceId: null,
    activeReplacement: null,
    issuerRfc: "AAA010101AAA",
    issuerName: "Transporte Demo",
    issuerTaxRegime: "601",
    issueLocation: "64000",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Demo",
    cfdiUsage: "S01",
    receiverTaxRegime: "616",
    receiverPostalCode: "64000",
    issuedAt: "2026-06-01T18:00:00.000Z",
    paymentForm: "03",
    paymentMethod: "PUE",
    currency: "MXN",
    exchangeRate: 1,
    subtotal: 1000,
    discount: 0,
    totalTax: 160,
    retainedTax: 0,
    total: 1160,
    status: "draft",
    satCancellationStatus: "none",
    satCancellationMessage: null,
    satCancellationUpdatedAt: null,
    pacProvider: null,
    xmlContent: null,
    hasStampedXml: false,
    qrCode: null,
    pdfUrl: null,
    stampedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    cancellationCode: null,
    replacementCfdiUuid: null,
    notes: null,
    trips: [
      {
        tripId: TRIP_ID,
        tripCode: "V-SMOKE-001",
        clientName: "Cliente Demo",
        scheduledDeparture: "2026-06-01T08:00:00.000Z",
        originCity: "Monterrey",
        originState: "NL",
        destinationCity: "Saltillo",
        destinationState: "COAH",
        baseRate: 1000,
      },
    ],
    payments: [],
    totalPaid: 0,
    balanceDue: 1160,
    createdAt: "2026-06-01T18:00:00.000Z",
    updatedAt: "2026-06-01T18:00:00.000Z",
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin Demo",
    updatedByName: "Admin Demo",
  } as unknown as Invoice;
}

function renderInvoiceActions(trip: Trip) {
  mockFindTripById.mockResolvedValue({ data: trip });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={[`/invoices/${INVOICE_ID}`]}>
          <InvoiceActions
            variant="buttons"
            invoiceId={INVOICE_ID}
            invoiceSerie="A"
            invoiceFolio={100}
            invoiceStatus="draft"
            fullInvoice={createInvoice()}
          />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("smoke fiscal-edit workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastDestructiveToast = undefined;

    let stampAttempts = 0;
    mockStamp.mockImplementation(async () => {
      stampAttempts += 1;
      if (stampAttempts === 1) {
        throw new ApiError(
          "RFC inválido en parada #2",
          422,
          "INVALID_RFC_AT_STOP",
          {
            stopId: STOP_ID,
            currentRfc: "CRN140902QW3",
            stopOrder: 2,
          },
        );
      }
      return createInvoice();
    });

    mockPatchFiscal.mockImplementation(async () => {
      const updatedStop = createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "XAXX010101000",
      });
      return {
        stop: updatedStop,
        clientUpdated: true,
        message: "Datos fiscales actualizados",
      };
    });
  });

  it("stamps draft invoice, surfaces INVALID_RFC_AT_STOP, fixes RFC, and auto re-stamps", async () => {
    const user = userEvent.setup();
    const trip = createTrip([
      createStop({
        id: "stop-origin",
        sequenceOrder: 1,
        stopType: ["origin"],
        rfcRemitenteDestinatario: "AAA010101AAA",
      }),
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "CRN140902QW3",
      }),
    ]);

    renderInvoiceActions(trip);

    const stampButton = screen.getByRole("button", { name: "Timbrar" });
    expect(stampButton).toBeInTheDocument();

    await user.click(stampButton);

    await waitFor(() => {
      expect(mockStamp).toHaveBeenCalledTimes(1);
      expect(mockStamp).toHaveBeenCalledWith(INVOICE_ID);
    });

    await waitFor(() => {
      expect(lastDestructiveToast?.title).toBe("Error al timbrar");
      expect(lastDestructiveToast?.action?.label).toBe("Corregir esta parada");
    });

    lastDestructiveToast?.action?.onClick();

    expect(
      await screen.findByRole("heading", { name: "Corregir datos fiscales" }),
    ).toBeInTheDocument();

    const rfcInput = screen.getByLabelText("RFC remitente/destinatario");
    await user.clear(rfcInput);
    await user.type(rfcInput, "XAXX010101000");

    const reasonInput = screen.getByLabelText(/Motivo del cambio/i);
    await user.type(reasonInput, "RFC rechazado por el PAC");

    const propagateCheckbox = screen.getByRole("checkbox", {
      name: "También actualizar el RFC en la dirección guardada del cliente",
    });
    await user.click(propagateCheckbox);

    await user.click(
      screen.getByRole("button", { name: "Validar y volver a timbrar" }),
    );

    await waitFor(() => {
      expect(mockPatchFiscal).toHaveBeenCalledWith(TRIP_ID, STOP_ID, {
        rfcRemitenteDestinatario: "XAXX010101000",
        nombreRemitenteDestinatario: "Cliente Demo",
        reason: "RFC rechazado por el PAC",
        propagateToClient: true,
      });
    });

    await waitFor(() => {
      expect(mockStamp).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "success",
          title: "Factura timbrada exitosamente",
        }),
      );
    });
  });

  it("opens picker with all stops when PAC error has no stopId and RFCs pass format", async () => {
    const user = userEvent.setup();
    mockStamp.mockReset();
    mockStamp.mockRejectedValueOnce(
      new ApiError(
        "RFC inválido en una parada del viaje",
        422,
        "INVALID_RFC_AT_STOP",
        { stopId: null, currentRfc: "XAXX010101000", stopOrder: null },
      ),
    );

    const trip = createTrip([
      createStop({
        id: "stop-origin",
        sequenceOrder: 1,
        stopType: ["origin"],
        rfcRemitenteDestinatario: "AAA010101AAA",
      }),
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "XAXX010101000",
      }),
    ]);

    renderInvoiceActions(trip);

    await user.click(screen.getByRole("button", { name: "Timbrar" }));

    expect(
      await screen.findByRole("heading", {
        name: "Revisa el RFC de las paradas",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /el SAT rechazó el RFC de remitente o destinatario de una ubicación del viaje/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/cliente facturado/i)).toBeInTheDocument();
    expect(screen.getByText("Parada #1")).toBeInTheDocument();
    expect(screen.getByText("Parada #2")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Revisar RFC" }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("opens candidate picker with Origen/Destino when resolution is ambiguous", async () => {
    const user = userEvent.setup();
    mockStamp.mockReset();
    mockStamp.mockRejectedValueOnce(
      new ApiError(
        "RFC inválido en una parada del viaje",
        422,
        "INVALID_RFC_AT_STOP",
        {
          stopId: null,
          currentRfc: null,
          stopOrder: null,
          resolution: "ambiguous",
          candidate_stops: [
            {
              stop_id: "stop-origin",
              stop_order: 1,
              tipo_ubicacion: "Origen",
              current_rfc: "AAA010101AAA",
            },
            {
              stop_id: STOP_ID,
              stop_order: 2,
              tipo_ubicacion: "Destino",
              current_rfc: "XAXX010101000",
            },
          ],
        },
      ),
    );

    const trip = createTrip([
      createStop({
        id: "stop-origin",
        sequenceOrder: 1,
        stopType: ["origin"],
        rfcRemitenteDestinatario: "AAA010101AAA",
      }),
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "XAXX010101000",
      }),
      createStop({
        id: "stop-extra",
        sequenceOrder: 3,
        stopType: ["waypoint"],
        rfcRemitenteDestinatario: "EKU9003173C9",
      }),
    ]);

    renderInvoiceActions(trip);

    await user.click(screen.getByRole("button", { name: "Timbrar" }));

    expect(
      await screen.findByRole("heading", {
        name: "Revisa el RFC de las paradas",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("#1 · Origen")).toBeInTheDocument();
    expect(screen.getByText("#2 · Destino")).toBeInTheDocument();
    expect(screen.queryByText("Parada #3")).not.toBeInTheDocument();
    expect(screen.queryByText("#3")).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Revisar RFC" }),
    ).toHaveLength(2);
  });

  it("opens fix sheet directly when ambiguous has a single candidate", async () => {
    const user = userEvent.setup();
    mockStamp.mockReset();
    mockStamp.mockRejectedValueOnce(
      new ApiError(
        "RFC inválido en una parada del viaje",
        422,
        "INVALID_RFC_AT_STOP",
        {
          stopId: null,
          resolution: "ambiguous",
          candidate_stops: [
            {
              stop_id: STOP_ID,
              stop_order: 2,
              tipo_ubicacion: "Destino",
              current_rfc: "XAXX010101000",
            },
          ],
        },
      ),
    );

    const trip = createTrip([
      createStop({
        id: "stop-origin",
        sequenceOrder: 1,
        stopType: ["origin"],
        rfcRemitenteDestinatario: "AAA010101AAA",
      }),
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "XAXX010101000",
      }),
    ]);

    renderInvoiceActions(trip);

    await user.click(screen.getByRole("button", { name: "Timbrar" }));

    expect(
      await screen.findByRole("heading", { name: "Corregir datos fiscales" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Revisa el RFC de las paradas" }),
    ).not.toBeInTheDocument();
  });

  it("blocks stamp when preflight detects invalid RFC format", async () => {
    const user = userEvent.setup();
    const trip = createTrip([
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "RFC-MALO",
      }),
    ]);

    renderInvoiceActions(trip);

    await user.click(screen.getByRole("button", { name: "Timbrar" }));

    expect(
      await screen.findByRole("heading", {
        name: "Revisa el RFC de las paradas",
      }),
    ).toBeInTheDocument();

    expect(mockStamp).not.toHaveBeenCalled();
  });

  it("opens fiscal correction sheet with RFC and Domicilio tabs from stamp error CTA", async () => {
    const user = userEvent.setup();
    const trip = createTrip([
      createStop({
        id: "stop-origin",
        sequenceOrder: 1,
        stopType: ["origin"],
        rfcRemitenteDestinatario: "AAA010101AAA",
      }),
      createStop({
        id: STOP_ID,
        sequenceOrder: 2,
        stopType: ["destination"],
        clientAddressId: "client-addr-1",
        rfcRemitenteDestinatario: "EKU9003173C9",
      }),
    ]);

    mockStamp.mockReset();
    mockStamp.mockRejectedValueOnce(
      new ApiError("RFC inválido en parada #2", 422, "INVALID_RFC_AT_STOP", {
        stopId: STOP_ID,
        currentRfc: "EKU9003173C9",
        stopOrder: 2,
      }),
    );

    renderInvoiceActions(trip);

    await user.click(screen.getByRole("button", { name: "Timbrar" }));

    await waitFor(() => {
      expect(lastDestructiveToast?.action?.label).toBe("Corregir esta parada");
    });

    lastDestructiveToast?.action?.onClick();

    expect(
      await screen.findByRole("heading", { name: "Corregir datos fiscales" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "RFC" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Domicilio" })).toBeInTheDocument();
  });
});
