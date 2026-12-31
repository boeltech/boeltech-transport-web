import { Alert, AlertDescription } from "@shared/ui/alert";
import { AlertTriangle } from "lucide-react";

import { stopTimesCopy } from "../../copy/tripDetail/stopTimesCopy";

/** Informa; no bloquea ni dice que la factura cambió. */
export function StopTimeCartaPorteNotice() {
  return (
    <Alert variant="warning" role="note">
      <AlertTriangle aria-hidden />
      <AlertDescription>{stopTimesCopy.cartaPorteNotice}</AlertDescription>
    </Alert>
  );
}
