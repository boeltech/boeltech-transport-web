import { stopTimesCopy } from "../../copy/tripDetail/stopTimesCopy";
import { StopTimeNotice } from "./StopTimeNotice";

/** Informa; no bloquea ni dice que la factura cambió. */
export function StopTimeCartaPorteNotice() {
  return (
    <StopTimeNotice role="note" className="text-sm">
      {stopTimesCopy.cartaPorteNotice}
    </StopTimeNotice>
  );
}
