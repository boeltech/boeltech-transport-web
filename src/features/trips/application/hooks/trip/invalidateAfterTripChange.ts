import type { QueryClient } from "@tanstack/react-query";

import { clientQueryKeys } from "@features/clients/domain";
import { invalidateDashboardLiveQueries } from "@features/dashboard/application/invalidateDashboardLiveQueries";
import { driverQueryKeys } from "@features/drivers/domain";
import {
  invalidateFinanceAnalysisQueries,
  scheduleFinanceAnalysisRefresh,
} from "@features/finance/application/invalidateFinanceAnalysisQueries";
import { invalidateCartaPorteReadinessQueries } from "@features/invoicing/application";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import { vehicleQueryKeys } from "@features/vehicles/domain";
import { tripQueryKeys, type Trip } from "@features/trips/domain";

import { invalidateTripAssignmentResources } from "./invalidateTripAssignmentResources";

export type InvalidateAfterTripChangeSnapshot = {
  vehicleId?: string | null;
  driverId?: string | null;
  clientId?: string | null;
  baseRate?: number | null;
};

export type InvalidateAfterTripChangeOpts = {
  before?: InvalidateAfterTripChangeSnapshot | null;
  after?: InvalidateAfterTripChangeSnapshot | null;
  /**
   * Solo si cambió la tarifa: refresca Análisis (inmediato + MV ~70 s).
   * Si se omite, se infiere comparando before/after.baseRate.
   */
  rateChanged?: boolean;
};

function collectIds(
  ...values: Array<string | null | undefined>
): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    if (typeof value === "string" && value.length > 0) {
      unique.add(value);
    }
  }
  return [...unique];
}

function snapshotFromTrip(
  trip: Trip | undefined,
): InvalidateAfterTripChangeSnapshot | null {
  if (!trip) return null;
  return {
    vehicleId: trip.vehicleId ?? trip.vehicle?.id ?? null,
    driverId: trip.driverId ?? trip.driver?.id ?? null,
    clientId: trip.clientId ?? trip.client?.id ?? null,
    baseRate: trip.costs?.baseRate ?? null,
  };
}

/**
 * Única lista de invalidación tras un cambio operativo del viaje (M2-3).
 * Se usa también con el motor apagado: solo refresca de más.
 *
 * `tripQueryKeys.detail(tripId)` cubre cargas, paradas, timeline, foto, facturas
 * ligadas y reparto (prefijo RQ v5).
 */
export async function invalidateAfterTripChange(
  queryClient: QueryClient,
  tripId: string,
  opts?: InvalidateAfterTripChangeOpts,
): Promise<void> {
  const cached = queryClient.getQueryData<Trip>(tripQueryKeys.detail(tripId));
  const before = opts?.before ?? snapshotFromTrip(cached);
  const after = opts?.after ?? null;

  await queryClient.invalidateQueries({
    queryKey: tripQueryKeys.detail(tripId),
  });

  await queryClient.invalidateQueries({ queryKey: tripQueryKeys.lists() });
  await queryClient.invalidateQueries({
    queryKey: tripQueryKeys.opsDaySummary(),
    refetchType: "active",
  });
  await queryClient.invalidateQueries({
    queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
    refetchType: "active",
  });
  await queryClient.invalidateQueries({
    queryKey: tripQueryKeys.activeAssignmentBusy(),
  });
  await queryClient.invalidateQueries({
    queryKey: tripQueryKeys.draftHoldAssignmentSoft(),
  });

  await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
  invalidateCartaPorteReadinessQueries(queryClient, "active");

  invalidateDashboardLiveQueries(queryClient);

  const vehicleIds = collectIds(before?.vehicleId, after?.vehicleId);
  for (const vehicleId of vehicleIds) {
    void queryClient.invalidateQueries({
      queryKey: vehicleQueryKeys.detail(vehicleId),
    });
  }

  const driverIds = collectIds(before?.driverId, after?.driverId);
  for (const driverId of driverIds) {
    void queryClient.invalidateQueries({
      queryKey: driverQueryKeys.trips(driverId),
    });
    void queryClient.invalidateQueries({
      queryKey: driverQueryKeys.stats(driverId),
    });
    void queryClient.invalidateQueries({
      queryKey: driverQueryKeys.detail(driverId),
    });
  }

  const clientIds = collectIds(before?.clientId, after?.clientId);
  for (const clientId of clientIds) {
    void queryClient.invalidateQueries({
      queryKey: clientQueryKeys.detail(clientId),
      refetchType: "active",
    });
  }

  await invalidateTripAssignmentResources(queryClient);

  const rateChanged =
    opts?.rateChanged === true ||
    (opts?.rateChanged !== false &&
      before != null &&
      after != null &&
      (before.baseRate ?? null) !== (after.baseRate ?? null));

  if (rateChanged) {
    invalidateFinanceAnalysisQueries(queryClient);
    scheduleFinanceAnalysisRefresh(queryClient);
  }
}

export function tripChangeSnapshotFromTrip(
  trip: Trip | undefined | null,
): InvalidateAfterTripChangeSnapshot | null {
  return snapshotFromTrip(trip ?? undefined);
}
