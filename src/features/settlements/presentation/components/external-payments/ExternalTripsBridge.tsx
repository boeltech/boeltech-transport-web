import { Link } from "react-router-dom";
import { SETTLEMENTS_EXTERNAL_TRIPS_PATH } from "../../../application/settlementsRoutes";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";

const copy = externalPaymentsCopy.bridge;

/** Línea bajo las etapas: conteo sin monto, para que no parezca parte de «Pagados». */
export function ExternalTripsBridge({
  count,
  scopeNote,
}: {
  count: number;
  /** ST-12: aclara que el conteo no sigue el filtro activo. */
  scopeNote?: string;
}) {
  if (count <= 0) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground"
      data-testid="external-trips-bridge"
    >
      <span>
        {copy.summary(count)}
        {scopeNote ? ` · ${scopeNote}` : null}
      </span>
      <Link
        to={SETTLEMENTS_EXTERNAL_TRIPS_PATH}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {copy.view}
      </Link>
    </div>
  );
}
