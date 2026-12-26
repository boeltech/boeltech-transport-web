import { useId } from "react";
import { Button } from "@shared/ui/button";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";

const copy = externalPaymentsCopy.question;

/** Salida cuando también se pagó el viaje: no crear el pago y marcarlo. */
export function AlsoPaidTripNotice({
  tripsCount,
  canMark,
  onMark,
}: {
  tripsCount: number;
  canMark: boolean;
  onMark: () => void;
}) {
  const reasonId = useId();
  const several = tripsCount > 1;
  return (
    <div className="text-sm" data-testid="also-paid-trip">
      <span className="text-muted-foreground">
        {several ? copy.alsoPaidTrips : copy.alsoPaidTrip}
      </span>{" "}
      <span>{copy.doNotCreate}</span>{" "}
      <Button
        type="button"
        variant="link"
        className="h-auto p-0"
        disabled={!canMark}
        aria-describedby={canMark ? undefined : reasonId}
        onClick={onMark}
      >
        {several ? copy.markTrips : copy.markTrip}
      </Button>
      {!canMark ? (
        <p id={reasonId} className="text-xs text-muted-foreground">
          {externalPaymentsCopy.onlyAuthorizers}
        </p>
      ) : null}
    </div>
  );
}
