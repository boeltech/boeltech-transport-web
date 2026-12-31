import type { TripStop } from "@features/trips/domain";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import { stopPlaceName } from "../../helpers/stopTimeDisplay";
import type { StopTimeRejection } from "../../helpers/stopTimeRejection";
import { StopTimeLink } from "./StopTimeLink";
import { StopTimeSheets } from "./StopTimeSheets";
import { useStopTimeSheets } from "./useStopTimeSheets";

export type StopTimeRejectionActionProps = {
  tripId: string;
  stops: readonly TripStop[];
  rejection: StopTimeRejection | null;
  /** Campo al que vuelve el foco cuando la otra hora ya se corrigió. */
  fieldId: string;
  onCorrected: () => void;
};

/** Bajo el error de la hora: corregir la otra hora sin perder lo escrito. */
export function StopTimeRejectionAction({
  tripId,
  stops,
  rejection,
  fieldId,
  onCorrected,
}: StopTimeRejectionActionProps) {
  const sheets = useStopTimeSheets();
  const { stopId, kind } = rejection?.conflict ?? {};
  const stop = stops.find((candidate) => candidate.id === stopId);
  const canCorrect = Boolean(stop && kind && stop.times?.[kind].correction);

  return (
    <>
      {stop && kind && canCorrect ? (
        <StopTimeLink
          className="text-foreground"
          label={copy.correctLinkLabel(kind, stopPlaceName(stop))}
          onClick={() => sheets.openCorrect(stop.id, kind)}
        >
          {copy.action.correct}
        </StopTimeLink>
      ) : null}
      <StopTimeSheets
        tripId={tripId}
        stops={stops}
        sheets={sheets}
        fallbackFocusSelector={`#${fieldId}`}
        onCorrected={onCorrected}
      />
    </>
  );
}
