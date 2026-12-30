import { describe, expect, it, vi } from "vitest";

import type {
  ITripRepository,
  Trip,
  TripChangePolicy,
  UpdateTripInput,
} from "@features/trips/domain";
import { TripStatus } from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";
import { UpdateTripUseCase } from "./UpdateTripUseCase";

function tripFixture(over: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "TRP-1",
    vehicleId: "11111111-1111-4111-8111-111111111111",
    driverId: "22222222-2222-4222-8222-222222222222",
    clientId: null,
    originBranchId: null,
    scheduledDeparture: new Date("2030-05-10T12:00:00.000Z"),
    scheduledArrival: new Date("2030-05-11T12:00:00.000Z"),
    actualDeparture: null,
    actualArrival: null,
    mileage: { start: null, end: null },
    originCity: "Guadalajara",
    originState: "JAL",
    destinationCity: "CDMX",
    destinationState: "CMX",
    cargo: {
      description: null,
      weight: null,
      volume: null,
      units: null,
      value: null,
    },
    costs: {
      baseRate: 0,
      fuelCost: 0,
      tollCost: 0,
      otherCosts: 0,
      totalCost: 0,
    },
    detailedCosts: null,
    profitability: null,
    status: TripStatus.DRAFT,
    operationalOutcome: "standard",
    falseTripDeclaredAt: null,
    falseTripDeclaredBy: null,
    falseTripDeclaredByName: null,
    notes: null,
    cancellationReason: null,
    invoicing: tripInvoicingFixture(),
    originNoCargoPendingOutcome: false,
    returnReplanRequired: false,
    requiresFiscalAttention: false,
    fiscalActionRequired: null,
    totalDistRec: null,
    idCcp: null,
    cfdiDocumentIntent: "ingreso",
    cfdiEmissionIntent: "emitir_cfdi",
    operationalCashCollectedAt: null,
    operationalCashAmount: null,
    operationalCashNote: null,
    operationalCash: null,
    createdAt: new Date("2030-05-01T12:00:00.000Z"),
    updatedAt: new Date("2030-05-01T12:00:00.000Z"),
    createdBy: null,
    updatedBy: null,
    createdByName: null,
    updatedByName: null,
    ...over,
  };
}

function enginePolicy(): TripChangePolicy {
  return {
    invoice: {
      id: "inv-1",
      folio: "A-79",
      state: "stamped",
      stampingState: null,
    },
    types: {
      schedule: {
        mode: "operational",
        outcome: "allowed",
        requiresReason: true,
        reasonCode: null,
        action: null,
      },
      route_type: {
        mode: "operational",
        outcome: "allowed",
        requiresReason: false,
        reasonCode: null,
        action: null,
      },
    },
  };
}

function fakeRepo(trip: Trip) {
  const update = vi.fn().mockResolvedValue({ data: trip });
  const repository = {
    findById: vi.fn().mockResolvedValue({ data: trip }),
    update,
  } as unknown as ITripRepository;
  return { repository, update };
}

describe("UpdateTripUseCase — E-1 motor vs canEditTrip", () => {
  it("motor on: in_progress + changePolicy llama repository.update (llegada)", async () => {
    const trip = tripFixture({
      status: TripStatus.IN_PROGRESS,
      changePolicy: enginePolicy(),
    });
    const { repository, update } = fakeRepo(trip);
    const useCase = new UpdateTripUseCase(repository);

    const result = await useCase.execute("trip-1", {
      scheduledArrival: "2030-05-11T18:00:00.000Z",
    });

    expect(result.success).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith("trip-1", {
      scheduledArrival: "2030-05-11T18:00:00.000Z",
    });
  });

  it("motor off: in_progress sin changePolicy → CANNOT_EDIT_TRIP y no llama update", async () => {
    const trip = tripFixture({ status: TripStatus.IN_PROGRESS });
    const { repository, update } = fakeRepo(trip);
    const useCase = new UpdateTripUseCase(repository);

    const result = await useCase.execute("trip-1", {
      scheduledArrival: "2030-05-11T18:00:00.000Z",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe("CANNOT_EDIT_TRIP");
    }
    expect(update).not.toHaveBeenCalled();
  });

  it("motor off: scheduled sin policy sí llama repository.update", async () => {
    const trip = tripFixture({ status: TripStatus.SCHEDULED });
    const { repository, update } = fakeRepo(trip);
    const useCase = new UpdateTripUseCase(repository);

    const result = await useCase.execute("trip-1", {
      scheduledArrival: "2030-05-11T18:00:00.000Z",
    });

    expect(result.success).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("motor on: completed + { routeType } llama repository.update", async () => {
    const trip = tripFixture({
      status: TripStatus.COMPLETED,
      changePolicy: enginePolicy(),
    });
    const { repository, update } = fakeRepo(trip);
    const useCase = new UpdateTripUseCase(repository);

    const result = await useCase.execute("trip-1", { routeType: "local" });

    expect(result.success).toBe(true);
    expect(update).toHaveBeenCalledWith("trip-1", { routeType: "local" });
  });

});

describe("UpdateTripUseCase — HS-34 solo clase de ruta con el motor apagado", () => {
  async function run(status: Trip["status"], data: UpdateTripInput) {
    const { repository, update } = fakeRepo(tripFixture({ status }));
    const result = await new UpdateTripUseCase(repository).execute(
      "trip-1",
      data,
    );
    return { result, update };
  }

  it.each([TripStatus.IN_PROGRESS, TripStatus.COMPLETED])(
    "%s: el cambio llega al API",
    async (status) => {
      const { result, update } = await run(status, { routeType: "local" });

      expect(result.success).toBe(true);
      expect(update).toHaveBeenCalledExactlyOnceWith("trip-1", {
        routeType: "local",
      });
    },
  );

  it("motivo, guarda de versión y claves en undefined no cuentan como otro dato", async () => {
    const { result, update } = await run(TripStatus.COMPLETED, {
      routeType: "local",
      reason: "Era local",
      expectedUpdatedAt: "2030-05-01T12:00:00.000Z",
      baseRate: undefined,
      notes: undefined,
    });

    expect(result.success).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Trip["status"], UpdateTripInput]>([
    ["con tarifa", TripStatus.COMPLETED, { routeType: "local", baseRate: 0 }],
    ["con un dato en null", TripStatus.COMPLETED, { routeType: "local", notes: null }],
    ["sin clase de ruta", TripStatus.COMPLETED, { notes: "x" }],
    ["clase de ruta en undefined", TripStatus.COMPLETED, { routeType: undefined }],
    ["viaje cancelado", TripStatus.CANCELLED, { routeType: "local" }],
  ])("%s: se rechaza sin llamar al API", async (_case, status, data) => {
    const { result, update } = await run(status, data);

    expect(result).toMatchObject({
      success: false,
      error: { code: "CANNOT_EDIT_TRIP" },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
