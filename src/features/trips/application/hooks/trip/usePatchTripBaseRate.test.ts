import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tripQueryKeys } from "@features/trips/domain";
import { usePatchTripBaseRate } from "./usePatchTripBaseRate";

const invalidateQueries = vi.fn().mockResolvedValue(undefined);
const setQueryData = vi.fn();
const getQueryData = vi.fn();
const useMutationMock = vi.fn((config: unknown) => config);
const invalidateAfterTripChangeMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@tanstack/react-query", () => ({
  useMutation: (config: unknown) => useMutationMock(config),
  useQueryClient: () => ({
    invalidateQueries,
    setQueryData,
    getQueryData,
  }),
}));

vi.mock("./invalidateAfterTripChange", () => ({
  invalidateAfterTripChange: (...args: unknown[]) =>
    invalidateAfterTripChangeMock(...args),
  tripChangeSnapshotFromTrip: (
    trip: { costs?: { baseRate?: number } } | null | undefined,
  ) =>
    trip
      ? {
          vehicleId: null,
          driverId: null,
          clientId: null,
          baseRate: trip.costs?.baseRate ?? null,
        }
      : null,
}));

vi.mock("@features/trips/infrastructure/api/tripsApi", () => ({
  tripsApi: {
    patchBaseRate: vi.fn(),
  },
}));

describe("usePatchTripBaseRate", () => {
  const tripId = "trip-rate-1";

  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    setQueryData.mockReset();
    getQueryData.mockReset();
    useMutationMock.mockClear();
    invalidateAfterTripChangeMock.mockReset();
    invalidateAfterTripChangeMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("usa invalidateAfterTripChange con rateChanged tras patch de tarifa (M2-3)", async () => {
    getQueryData.mockReturnValue({
      id: tripId,
      costs: { baseRate: 10_000 },
    });

    const mutationConfig = usePatchTripBaseRate(tripId) as unknown as {
      onSuccess: (
        data: {
          id: string;
          costs?: { baseRate: number };
          clientId?: string | null;
        },
        variables: number,
        onMutateResult: unknown,
        context: unknown,
      ) => Promise<void>;
    };

    await mutationConfig.onSuccess(
      {
        id: tripId,
        costs: { baseRate: 12_500 },
        clientId: "client-rate-1",
      },
      12_500,
      undefined,
      undefined,
    );

    expect(setQueryData).toHaveBeenCalledWith(
      tripQueryKeys.detail(tripId),
      expect.any(Function),
    );
    expect(invalidateAfterTripChangeMock).toHaveBeenCalledWith(
      expect.anything(),
      tripId,
      expect.objectContaining({ rateChanged: true }),
    );
  });
});
