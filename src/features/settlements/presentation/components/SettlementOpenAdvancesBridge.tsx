import { Link } from "react-router-dom";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { SETTLEMENTS_ADVANCES_PATH } from "../../application/settlementsRoutes";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.workbench.openAdvancesBridge;

interface SettlementOpenAdvancesBridgeProps {
  openAdvances: number;
  advancesDeductibleEstimate?: number | null;
}

/**
 * Puente bajo el riel (TEC-B F2 · D10): conteo + monto → Anticipos (etapa Abiertos por defecto).
 */
export function SettlementOpenAdvancesBridge({
  openAdvances,
  advancesDeductibleEstimate,
}: SettlementOpenAdvancesBridgeProps) {
  if (openAdvances <= 0) return null;
  const amount =
    advancesDeductibleEstimate != null && advancesDeductibleEstimate > 0
      ? formatMxCurrency(advancesDeductibleEstimate)
      : null;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"
      data-testid="settlement-open-advances-bridge"
    >
      <span>
        {copy.summary(openAdvances, amount)}
      </span>
      <Link
        to={SETTLEMENTS_ADVANCES_PATH}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {copy.viewLink}
      </Link>
    </div>
  );
}
