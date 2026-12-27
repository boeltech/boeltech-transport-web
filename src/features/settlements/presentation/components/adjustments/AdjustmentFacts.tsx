import { Link } from "react-router-dom";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { settlementDetailPath } from "../../../application/settlementsRoutes";
import type { DriverSettlement } from "../../../domain/entities";
import {
  hasAdjustmentProgress,
  type SettlementAdjustmentRow,
} from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import { AdjustmentProgress } from "./AdjustmentProgress";

const copy = adjustmentCopy.detail;

/** A qué pago corrige, cómo se resuelve y por qué. */
export function AdjustmentFacts({
  adjustment,
  row,
}: {
  adjustment: DriverSettlement;
  /** Su renglón en el pago original: ahí el API dice cuánto falta o dónde se sumó. */
  row?: SettlementAdjustmentRow | null;
}) {
  const info = adjustment.adjustment;
  const isDeduct = info?.resolution === "deduct";
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {adjustment.adjusts ? (
        <>
          <dt className="text-muted-foreground">{copy.corrects}</dt>
          <dd>
            <Link
              to={settlementDetailPath(adjustment.adjusts.id)}
              className="whitespace-nowrap font-mono font-medium text-primary underline-offset-4 hover:underline"
            >
              {adjustment.adjusts.settlementNumber}
            </Link>
          </dd>
        </>
      ) : null}
      {info?.resolution ? (
        <>
          <dt className="text-muted-foreground">{copy.how}</dt>
          <dd>
            {isDeduct
              ? info.periodCap === null
                ? copy.full
                : copy.perPayment(formatMxCurrency(info.periodCap))
              : adjustmentCopy.resolution[info.resolution]}
          </dd>
        </>
      ) : null}
      {row && hasAdjustmentProgress(row) ? (
        <>
          <dt className="text-muted-foreground">{copy.progress}</dt>
          <dd data-testid="adjustment-progress">
            <AdjustmentProgress row={row} />
          </dd>
        </>
      ) : null}
      {isDeduct ? (
        <>
          <dt className="text-muted-foreground">{copy.agreement}</dt>
          <dd className={info.agreedOn ? undefined : "text-warning-soft-foreground"}>
            {info.agreedOn ? copy.agreementOn(formatDate(info.agreedOn)) : copy.noAgreement}
          </dd>
        </>
      ) : null}
      {info?.reason ? (
        <>
          <dt className="text-muted-foreground">{copy.reason}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words">{info.reason}</dd>
        </>
      ) : null}
    </dl>
  );
}
