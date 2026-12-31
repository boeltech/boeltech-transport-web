import type { LostAppointment } from "@features/trips/domain";

import { lostAppointmentLabel } from "../../helpers/stopAppointmentDisplay";
import { StopTimeNotice } from "../trip-tracking/StopTimeNotice";

/** Dice qué citas se pierden antes de guardar. */
export function LostAppointmentsNotice({
  lost,
}: {
  lost: readonly LostAppointment[];
}) {
  return (
    <StopTimeNotice className="text-sm">
      {lost.map((item, index) => (
        <p key={`${item.stopName}-${index}`}>{lostAppointmentLabel(item)}</p>
      ))}
    </StopTimeNotice>
  );
}
