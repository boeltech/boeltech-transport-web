import { describe, expect, it, vi } from "vitest";
import type { QueryClient } from "@tanstack/react-query";

import { tripQueryKeys } from "@features/trips/domain";
import { invoiceQueryKeys } from "@features/invoicing/domain";

const invalidateDashboardLiveQueries = vi.fn();
const invalidateFinanceAnalysisQueries = vi.fn();
const scheduleFinanceAnalysisRefresh = vi.fn();
const invalidateCartaPorteReadinessQueries = vi.fn();
const invalidateTripAssignmentResources = vi.fn().mockResolvedValue(undefined);

vi.mock("@features/dashboard/application/invalidateDashboardLiveQueries", () => ({
  invalidateDashboardLiveQueries: (...args: unknown[]) =>
    invalidateDashboardLiveQueries(...args),
}));

vi.mock("@features/finance/application/invalidateFinanceAnalysisQueries", () => ({
  invalidateFinanceAnalysisQueries: (...args: unknown[]) =>
    invalidateFinanceAnalysisQueries(...args),
  scheduleFinanceAnalysisRefresh: (...args: unknown[]) =>
    scheduleFinanceAnalysisRefresh(...args),
}));

vi.mock("@features/invoicing/application", () => ({
  invalidateCartaPorteReadinessQueries: (...args: unknown[]) =>
    invalidateCartaPorteReadinessQueries(...args),
}));

vi.mock("./invalidateTripAssignmentResources", () => ({
  invalidateTripAssignmentResources: (...args: unknown[]) =>
    invalidateTripAssignmentResources(...args),
}));

import { invalidateAfterTripChange } from "./invalidateAfterTripChange";

function createQueryClientMock() {
  return {
    getQueryData: vi.fn().mockReturnValue({
      id: "trip-1",
      vehicleId: "veh-a",
      driverId: "drv-a",
      clientId: "cli-a",
      costs: { baseRate: 1000 },
    }),
    invalidateQueries: vi.fn().mockResolvedValue(undefined),
  };
}

describe("invalidateAfterTripChange", () => {
  it("invalida detail, lists, invoices, dashboard y CP readiness", async () => {
    const queryClient = createQueryClientMock();
    await invalidateAfterTripChange(
      queryClient as unknown as QueryClient,
      "trip-1",
      {
        before: {
          vehicleId: "veh-a",
          driverId: "drv-a",
          clientId: "cli-a",
          baseRate: 1000,
        },
        after: {
          vehicleId: "veh-b",
          driverId: "drv-b",
          clientId: "cli-a",
          baseRate: 1000,
        },
      },
    );

    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail("trip-1"),
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.lists(),
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: invoiceQueryKeys.all,
    });
    expect(invalidateDashboardLiveQueries).toHaveBeenCalled();
    expect(invalidateCartaPorteReadinessQueries).toHaveBeenCalledWith(
      queryClient,
      "active",
    );
    expect(invalidateFinanceAnalysisQueries).not.toHaveBeenCalled();
  });

  it("refresca Análisis solo si cambió la tarifa", async () => {
    const queryClient = createQueryClientMock();
    await invalidateAfterTripChange(
      queryClient as unknown as QueryClient,
      "trip-1",
      {
        before: { baseRate: 1000 },
        after: { baseRate: 2000 },
        rateChanged: true,
      },
    );
    expect(invalidateFinanceAnalysisQueries).toHaveBeenCalled();
    expect(scheduleFinanceAnalysisRefresh).toHaveBeenCalled();
  });
});
