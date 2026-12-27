import { Link } from "react-router-dom";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { settlementDetailPath } from "../../../application/settlementsRoutes";
import {
  hasAdjustmentProgress,
  type SettlementAdjustmentRow,
} from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";

const copy = adjustmentCopy.card;

/** En qué va un ajuste que se toma en los cortes. */
export function AdjustmentProgress({ row }: { row: SettlementAdjustmentRow }) {
  if (row.takenBy) {
    return (
      <>
        {copy.takenBy}{" "}
        <Link
          to={settlementDetailPath(row.takenBy.id)}
          className="whitespace-nowrap font-mono text-primary underline-offset-4 hover:underline"
        >
          {row.takenBy.settlementNumber}
        </Link>
      </>
    );
  }
  if (!hasAdjustmentProgress(row)) return null;
  const balance = row.balanceRemaining ?? 0;
  return <>{balance > 0 ? copy.balanceLeft(formatMxCurrency(balance)) : copy.balanceDone}</>;
}
