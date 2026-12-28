import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  useCreateInvoice,
  useCancelInvoice,
  useDeleteInvoice,
  useUpdateInvoice,
  useSubstituteStampedInvoice,
  useResumeSubstitutionCancel,
  useRetryRepStamp,
  useStampInvoice,
  useRegisterPayment,
  invoiceQueryKeys,
} from "./useInvoices";
import { clientQueryKeys } from "@features/clients/domain";
import { tripQueryKeys } from "@features/trips/domain";
import { driverQueryKeys } from "@features/drivers/domain";
import { vehicleQueryKeys } from "@features/vehicles/domain";
import type {
  Invoice,
  SubstituteStampedInvoicePayload,
  SubstituteStampedInvoiceResult,
} from "@features/invoicing/domain";

const invalidateQueries = vi.fn().mockResolvedValue(undefined);
const removeQueries = vi.fn();
const refetchQueries = vi.fn().mockResolvedValue(undefined);
const queryDataStore = new Map<string, unknown>();
const onSuccessSpy = vi.fn();
const useMutationMock = vi.fn((config: unknown) => config);

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: (config: unknown) => useMutationMock(config),
  useQueryClient: () => ({
    invalidateQueries,
    removeQueries,
    refetchQueries,
    getQueryData: (queryKey: readonly unknown[]) =>
      queryDataStore.get(JSON.stringify(queryKey)),
    setQueryData: (queryKey: readonly unknown[], data: unknown) => {
      queryDataStore.set(JSON.stringify(queryKey), data);
    },
    getQueriesData: ({ queryKey }: { queryKey: readonly unknown[] }) => {
      const matched: Array<[readonly unknown[], unknown]> = [];
      for (const [storedKey, data] of queryDataStore.entries()) {
        const parsed = JSON.parse(storedKey) as unknown[];
        if (
          Array.isArray(parsed) &&
          queryKey.every((part, i) => parsed[i] === part)
        ) {
          matched.push([parsed, data]);
        }
      }
      return matched;
    },
  }),
}));

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: {
    create: vi.fn(),
    getAll: vi.fn(),
    getById: vi.fn(),
    getPayments: vi.fn(),
    getPrefillFromTrip: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    stamp: vi.fn(),
    cancel: vi.fn(),
    registerPayment: vi.fn(),
    retryRepStamp: vi.fn(),
    substituteStampedInvoice: vi.fn(),
    resumeSubstitutionCancel: vi.fn(),
    openPdf: vi.fn(),
    downloadXml: vi.fn(),
  },
}));

const linkedTripStub = (tripId: string): Invoice["trips"][number] => ({
  tripId,
  tripCode: "V-001",
  clientName: "Cliente",
  scheduledDeparture: "2026-06-01T10:00:00.000Z",
  originCity: "Monterrey",
  originState: "NL",
  destinationCity: "CDMX",
  destinationState: "CMX",
  baseRate: 40000,
  billingScope: "primary_transport",
});

describe("useCreateInvoice cache invalidation", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates lists, finance root and trips without prefill", async () => {
    const mutationConfig = useCreateInvoice({
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: { id: string },
        variables: unknown,
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess({ id: "inv-1" }, {}, {}, {});

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["finance"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });

    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: ["invoices", "prefill"],
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });

  it("invalidates linked trip caches when create response includes trips", async () => {
    const tripId = "trip-created-link";
    const mutationConfig = useCreateInvoice() as unknown as {
      onSuccess: (
        data: Invoice,
        variables: { tripIds: string[] },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      { id: "inv-2", trips: [linkedTripStub(tripId)] } as Invoice,
      { tripIds: [tripId] },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.revenueSplit(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
      refetchType: "active",
    });
    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
  });
});

describe("useUpdateInvoice cache invalidation", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates finance root and linked trip caches when update response includes trips", async () => {
    const tripId = "trip-updated-link";
    const mutationConfig = useUpdateInvoice({
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: Invoice,
        variables: { id: string; payload: unknown },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      { id: "inv-upd", trips: [linkedTripStub(tripId)] } as Invoice,
      { id: "inv-upd", payload: {} },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["finance"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.revenueSplit(tripId),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });

  it("falls back to trip lists when update response has no trips", async () => {
    const mutationConfig = useUpdateInvoice() as unknown as {
      onSuccess: (
        data: Invoice,
        variables: { id: string; payload: unknown },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      { id: "inv-upd-empty", trips: [] } as unknown as Invoice,
      { id: "inv-upd-empty", payload: {} },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["finance"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
  });
});

describe("useCancelInvoice cache invalidation", () => {
  const tripId = "trip-linked-cancel";

  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates linked trip detail after cancellation", async () => {
    const mutationConfig = useCancelInvoice({
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: Invoice,
        variables: { id: string; payload: unknown },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      {
        id: "invoice-cancelled",
        trips: [
          {
            tripId,
            tripCode: "V-002",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T10:00:00.000Z",
            originCity: "Durango",
            originState: "DUR",
            destinationCity: "Monterrey",
            destinationState: "NL",
            baseRate: 12000,
            billingScope: "primary_transport",
          },
        ],
      } as Invoice,
      { id: "invoice-cancelled", payload: {} },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.revenueSplit(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail("invoice-cancelled"),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });
});

describe("useSubstituteStampedInvoice cache invalidation", () => {
  const tripId = "trip-linked-1";
  const invoiceId = "invoice-original";

  const makeInvoice = (id: string, linkedTrips: Invoice["trips"]): Invoice =>
    ({
      id,
      trips: linkedTrips,
    }) as Invoice;

  const makeResult = (): SubstituteStampedInvoiceResult => ({
    replacement: makeInvoice("invoice-replacement", [
      {
        tripId,
        tripCode: "V-001",
        clientName: "Cliente",
        scheduledDeparture: "2026-06-01T10:00:00.000Z",
        originCity: "Monterrey",
        originState: "NL",
        destinationCity: "CDMX",
        destinationState: "CMX",
        baseRate: 43000,
        billingScope: "primary_transport",
      },
    ]),
    original: makeInvoice(invoiceId, [
      {
        tripId,
        tripCode: "V-001",
        clientName: "Cliente",
        scheduledDeparture: "2026-06-01T10:00:00.000Z",
        originCity: "Monterrey",
        originState: "NL",
        destinationCity: "CDMX",
        destinationState: "CMX",
        baseRate: 40000,
        billingScope: "primary_transport",
      },
    ]),
  });

  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  it("invalidates linked trip detail when only amount corrections were sent", async () => {
    const mutationConfig = useSubstituteStampedInvoice(invoiceId, {
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: SubstituteStampedInvoiceResult,
        variables: {
          cancellationReason: string;
          corrections?: { subtotal?: number };
        },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      makeResult(),
      {
        cancellationReason: "Corrección de tarifa",
        corrections: { subtotal: 43000 },
      },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail(invoiceId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail("invoice-replacement"),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });

  it("invalidates linked trip detail after success without trip or amount corrections (T4-041 clear flag refresh)", async () => {
    const mutationConfig = useSubstituteStampedInvoice(invoiceId) as unknown as {
      onSuccess: (
        data: SubstituteStampedInvoiceResult,
        variables: { cancellationReason: string },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      makeResult(),
      { cancellationReason: "Alinear CFDI tras cambio operativo" },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
  });

  it("invalidates vehicle and driver caches when trip assignment corrections are sent", async () => {
    const oldVehicleId = "vehicle-old";
    const newVehicleId = "vehicle-new";
    const oldDriverId = "driver-old";
    const newDriverId = "driver-new";

    queryDataStore.set(JSON.stringify(tripQueryKeys.detail(tripId)), {
      id: tripId,
      vehicleId: oldVehicleId,
      driverId: oldDriverId,
    });

    const mutationConfig = useSubstituteStampedInvoice(invoiceId) as unknown as {
      onSuccess: (
        data: SubstituteStampedInvoiceResult,
        variables: SubstituteStampedInvoicePayload,
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      makeResult(),
      {
        cancellationReason: "Corregir unidad",
        corrections: {
          tripCorrections: [
            {
              tripId,
              vehicleId: newVehicleId,
              driverId: newDriverId,
              reason: "Unidad incorrecta en CFDI",
            },
          ],
        },
      },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: vehicleQueryKeys.detail(oldVehicleId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: vehicleQueryKeys.detail(newVehicleId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: driverQueryKeys.trips(oldDriverId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: driverQueryKeys.trips(newDriverId),
    });
  });
});

describe("useResumeSubstitutionCancel cache invalidation", () => {
  const tripId = "trip-resume-cancel";
  const invoiceId = "invoice-original-resume";

  const makeResult = (): SubstituteStampedInvoiceResult => ({
    replacement: {
      id: "invoice-replacement-resume",
      trips: [linkedTripStub(tripId)],
    } as Invoice,
    original: {
      id: invoiceId,
      trips: [linkedTripStub(tripId)],
    } as Invoice,
  });

  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates trip detail, lists and revenueSplit like substitute/cancel", async () => {
    const mutationConfig = useResumeSubstitutionCancel(invoiceId, {
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: SubstituteStampedInvoiceResult,
        variables: { cancellationReason: string },
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      makeResult(),
      { cancellationReason: "01" },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.revenueSplit(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail(invoiceId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail("invoice-replacement-resume"),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });
});

describe("useDeleteInvoice cache eviction", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  it("removes detail query for the deleted invoice id", async () => {
    const invoiceId = "invoice-to-delete";
    const mutationConfig = useDeleteInvoice({
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: void,
        variables: string,
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(undefined, invoiceId, {}, {});

    expect(removeQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail(invoiceId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["finance"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["dashboard"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });

  it("invalidates linked trip caches from cached invoice before remove", async () => {
    const invoiceId = "invoice-to-delete-cached";
    const tripId = "trip-delete-link";
    queryDataStore.set(
      JSON.stringify(invoiceQueryKeys.detail(invoiceId)),
      { id: invoiceId, trips: [linkedTripStub(tripId)] },
    );

    const mutationConfig = useDeleteInvoice() as unknown as {
      onSuccess: (
        data: void,
        variables: string,
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(undefined, invoiceId, {}, {});

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
  });
});

describe("useRetryRepStamp cache invalidation", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates invoice detail/lists and finance root for Cobros REP bucket", () => {
    const invoiceId = "inv-1";
    const mutationConfig = useRetryRepStamp(invoiceId, {
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: unknown,
        variables: string,
        context: unknown,
        mutation: unknown,
      ) => void;
    };

    mutationConfig.onSuccess({}, "pay-1", {}, {});

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.detail(invoiceId),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.lists(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["finance"],
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });
});

describe("useStampInvoice cache invalidation (C1·C2)", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
  });

  it("invalidates InvSum and Envíos (dispatchDocuments) after stamp with trips", async () => {
    const tripId = "trip-stamp-link";
    const mutationConfig = useStampInvoice({
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: Invoice,
        variables: string,
        context: unknown,
        mutation: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      { id: "inv-stamped", trips: [linkedTripStub(tripId)] } as Invoice,
      "inv-stamped",
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
      refetchType: "active",
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.dispatchDocuments(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail(tripId),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });

  it("HS-47: al fallar relee la factura y la revisión previa, y avisa al llamador", async () => {
    const onError = vi.fn();
    const mutationConfig = useStampInvoice({ onError }) as unknown as {
      onError: (error: Error, variables: string, c: unknown, m: unknown) => Promise<void>;
    };
    await mutationConfig.onError(new Error("402"), "inv-1", {}, {});
    for (const queryKey of [
      invoiceQueryKeys.detail("inv-1"),
      invoiceQueryKeys.lists(),
      invoiceQueryKeys.stampingReadiness(),
    ]) {
      expect(invalidateQueries).toHaveBeenCalledWith({ queryKey });
    }
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("useRegisterPayment cache invalidation (C5)", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    removeQueries.mockReset();
    refetchQueries.mockReset();
    refetchQueries.mockResolvedValue(undefined);
    onSuccessSpy.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  it("invalidates client detail (Por cobrar + crédito) from invoice list cache", () => {
    const invoiceId = "inv-pay-1";
    const clientId = "client-pay-1";
    queryDataStore.set(JSON.stringify(invoiceQueryKeys.list()), {
      data: [{ id: invoiceId, clientId }],
    });

    const mutationConfig = useRegisterPayment(invoiceId, {
      onSuccess: onSuccessSpy,
    }) as unknown as {
      onSuccess: (
        data: unknown,
        variables: unknown,
        context: unknown,
        mutation: unknown,
      ) => void;
    };

    mutationConfig.onSuccess({}, {}, {}, {});

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: clientQueryKeys.detail(clientId),
    });
    expect(onSuccessSpy).toHaveBeenCalled();
  });
});
