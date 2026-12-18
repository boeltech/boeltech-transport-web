import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  isTripChangeEngineOn,
  tripQueryKeys,
  type Trip,
} from "@features/trips/domain";

const STAMPING_POLL_MS = 3_000;

/**
 * Mientras la factura ligue `stamping` + `in_progress`, refresca el detalle
 * cada 3 s. No reinicia formularios: el caller conserva dirty local.
 */
export function useTripChangePolicyPolling(trip: Trip | null | undefined): void {
  const queryClient = useQueryClient();
  const engineOn = isTripChangeEngineOn(trip?.changePolicy);
  const inProgress =
    engineOn &&
    trip?.changePolicy?.invoice.state === "stamping" &&
    (trip.changePolicy.invoice.stampingState === "in_progress" ||
      trip.changePolicy.invoice.stampingState == null);
  const tripId = trip?.id;

  useEffect(() => {
    if (!inProgress || !tripId) return;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({
        queryKey: tripQueryKeys.detail(tripId),
      });
    }, STAMPING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [inProgress, queryClient, tripId]);
}
