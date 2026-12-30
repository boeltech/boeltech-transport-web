import type { Trip } from "@features/trips/domain";
import { Badge } from "@shared/ui/badge";

import { tripDetailCopy } from "../../copy";

/** Etiquetas de trámites internos: Cliente y Conductor no las ven. */
export function TripHeaderInternalBadges({
  trip,
  isLeanTripPortal,
}: {
  trip: Pick<Trip, "requiresFiscalAttention" | "settlementException">;
  isLeanTripPortal: boolean;
}) {
  if (isLeanTripPortal) return null;
  return (
    <>
      {trip.requiresFiscalAttention ? (
        <>
          <span aria-hidden>·</span>
          <Badge
            variant="warning"
            tone="soft"
            className="text-xs"
            data-testid="trip-header-fiscal-attention-chip"
          >
            {tripDetailCopy.shell.alert.fiscalAttentionChip}
          </Badge>
        </>
      ) : null}
      {trip.settlementException?.status === "in_progress" ? (
        <Badge variant="warning" tone="soft" className="text-xs">
          Solicitud pendiente
        </Badge>
      ) : null}
    </>
  );
}
