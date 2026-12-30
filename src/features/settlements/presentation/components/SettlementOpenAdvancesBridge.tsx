import { Link } from "react-router-dom";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { settlementsAdvancesPath } from "../../application/settlementsRoutes";
import { ADVANCE_OPEN_STAGE } from "../utils/advancePipelineStage";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.workbench.openAdvancesBridge;

const NO_OVERPAYMENTS = { count: 0, amount: 0 };

interface SettlementOpenAdvancesBridgeProps {
  openAdvances: number;
  advancesDeductibleEstimate?: number | null;
  /** Pagos de más por descontar: se nombran aparte porque no son anticipos. */
  openOverpayments?: { readonly count: number; readonly amount: number };
  /** ST-12: aclara que el conteo no sigue el filtro activo. */
  scopeNote?: string;
}

/**
 * Puente bajo el riel (TEC-B F2 · D10 / F7): conteo + monto → Anticipos `?stage=open`.
 */
export function SettlementOpenAdvancesBridge({
  openAdvances,
  advancesDeductibleEstimate,
  openOverpayments = NO_OVERPAYMENTS,
  scopeNote,
}: SettlementOpenAdvancesBridgeProps) {
  if (openAdvances <= 0 && openOverpayments.count <= 0) return null;
  const money = (amount: number | null | undefined) =>
    amount != null && amount > 0 ? formatMxCurrency(amount) : null;

  return (
    <div
      className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground"
      data-testid="settlement-open-advances-bridge"
    >
      <span>
        {copy.summary(
          { count: openAdvances, amount: money(advancesDeductibleEstimate) },
          { count: openOverpayments.count, amount: money(openOverpayments.amount) },
        )}
        {scopeNote ? ` · ${scopeNote}` : null}
      </span>
      <Link
        to={settlementsAdvancesPath({ stage: ADVANCE_OPEN_STAGE })}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {copy.viewLink}
      </Link>
    </div>
  );
}
