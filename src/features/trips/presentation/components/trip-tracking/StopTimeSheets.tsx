import { useEffect, useRef } from "react";

import type { TripStop } from "@features/trips/domain";

import { CorrectStopTimeSheet } from "./CorrectStopTimeSheet";
import { ReviewStopTimeSheet } from "./ReviewStopTimeSheet";
import type { StopTimeSheetsState } from "./useStopTimeSheets";

export type StopTimeSheetsProps = {
  tripId: string;
  stops: readonly TripStop[];
  sheets: StopTimeSheetsState;
  /** La hora quedó corregida (p. ej. para quitar el error de otra hoja). */
  onCorrected?: () => void;
  /** A dónde va el foco si el enlace que abrió la hoja ya no existe. */
  fallbackFocusSelector?: string;
};

/** Hojas «Corregir hora» y «Revisar hora»: una a la vez. */
export function StopTimeSheets({
  tripId,
  stops,
  sheets,
  onCorrected,
  fallbackFocusSelector,
}: StopTimeSheetsProps) {
  const { review, correct, opener } = sheets;
  const isSheetOpen = useRef(false);
  useEffect(() => {
    isSheetOpen.current = Boolean(review || correct);
    return () => {
      isSheetOpen.current = false;
    };
  }, [review, correct]);

  const restoreFocus = (stopId: string) => (event: Event) => {
    event.preventDefault();
    // Al pasar de una hoja a la otra, el foco es de la que se abrió.
    if (isSheetOpen.current) return;
    const fallback = document.querySelector<HTMLElement>(
      fallbackFocusSelector ?? `[data-stop-times="${stopId}"]`,
    );
    (opener?.isConnected ? opener : fallback)?.focus();
  };

  return (
    <>
      {review && !correct ? (
        <ReviewStopTimeSheet
          key={`review-${review.stopId}-${review.kind}`}
          tripId={tripId}
          stops={stops}
          target={review}
          onCorrect={sheets.correctFromReview}
          onClose={sheets.closeReview}
          onCloseAutoFocus={restoreFocus(review.stopId)}
        />
      ) : null}
      {correct ? (
        <CorrectStopTimeSheet
          key={`correct-${correct.stopId}-${correct.kind}-${correct.reportId ?? "registered"}`}
          tripId={tripId}
          stops={stops}
          target={correct}
          onClose={sheets.closeCorrect}
          onCorrected={() => {
            // Resolver la hora por revisar también cierra «Revisar hora».
            if (correct.reportId) sheets.closeReview();
            onCorrected?.();
          }}
          onCloseAutoFocus={restoreFocus(correct.stopId)}
        />
      ) : null}
    </>
  );
}
