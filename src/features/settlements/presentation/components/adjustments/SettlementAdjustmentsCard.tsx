import { Link } from "react-router-dom";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { settlementDetailPath } from "../../../application/settlementsRoutes";
import type { DriverSettlement } from "../../../domain/entities";
import {
  adjustmentCounts,
  type SettlementAdjustmentRow,
} from "../../../domain/settlementAdjustments";
import { roundCents } from "../../../domain/settlementTotals";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import { adjustmentRowStatusLabel } from "../../utils/adjustmentLabels";
import { formatPeriodShort } from "../../utils/payRunFormat";
import { isWeekPayment } from "../../utils/settlementPeriodText";
import { SettlementStatusBadge } from "../SettlementStatusBadge";
import { AdjustmentStatusBadge } from "./AdjustmentStatusBadge";
import { SignedMoney } from "./SignedMoney";

const copy = adjustmentCopy.card;
const CELL = "px-4 py-2.5 align-top";

/** El original no cambia: aquí se ve qué se corrigió y en cuánto va el pago hoy. */
export function SettlementAdjustmentsCard({ settlement }: { settlement: DriverSettlement }) {
  const rows = settlement.adjustments ?? [];
  if (rows.length === 0) return null;
  const counted = rows.filter(adjustmentCounts);
  const total =
    settlement.correctedNetAmount ??
    roundCents(settlement.netAmount + counted.reduce((sum, row) => sum + row.delta, 0));
  const isWeek =
    settlement.settlementKind === "regular" &&
    isWeekPayment(settlement.periodStart, settlement.periodEnd);

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border bg-card"
      aria-labelledby="settlement-adjustments-title"
      data-testid="settlement-adjustments-card"
    >
      <header className="space-y-0.5 px-4 pb-3 pt-4">
        <h2 id="settlement-adjustments-title" className="text-base font-semibold">
          {copy.title}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </header>
      <table className="w-full text-sm max-sm:block">
        <thead className="max-sm:sr-only">
          <tr className="border-t border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="px-4 py-2 font-medium">{copy.folio}</th>
            <th scope="col" className="px-4 py-2 font-medium">{copy.what}</th>
            <th scope="col" className="px-4 py-2 font-medium">{copy.status}</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">{copy.amount}</th>
          </tr>
        </thead>
        <tbody className="max-sm:block">
          <Row
            folio={<span className="font-mono">{settlement.settlementNumber}</span>}
            what={
              <>
                {copy.original}
                <span className="block text-xs text-muted-foreground">
                  {formatPeriodShort(settlement.periodStart, settlement.periodEnd)}
                </span>
              </>
            }
            status={<SettlementStatusBadge status={settlement.status} size="sm" />}
            amount={
              <span className="font-mono tabular-nums">
                {formatMxCurrency(settlement.netAmount)}
              </span>
            }
          />
          {rows.map((row) => (
            <AdjustmentRow key={row.id} row={row} />
          ))}
        </tbody>
      </table>
      {counted.length > 0 ? (
        <div
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border bg-secondary px-4 py-3 text-secondary-foreground"
          data-testid="settlement-corrected-total"
        >
          <span className="text-sm font-semibold">{isWeek ? copy.total : copy.totalOther}</span>
          <span className="whitespace-nowrap font-mono text-xl font-bold tabular-nums">
            {formatMxCurrency(total)}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function AdjustmentRow({ row }: { row: SettlementAdjustmentRow }) {
  const counts = adjustmentCounts(row);
  const detail = row.takenBy ? (
    <>
      {copy.takenBy}{" "}
      <Link
        to={settlementDetailPath(row.takenBy.id)}
        className="whitespace-nowrap font-mono text-primary underline-offset-4 hover:underline"
      >
        {row.takenBy.settlementNumber}
      </Link>
    </>
  ) : row.balanceRemaining !== null && counts ? (
    row.balanceRemaining > 0 ? (
      copy.balanceLeft(formatMxCurrency(row.balanceRemaining))
    ) : (
      copy.balanceDone
    )
  ) : row.resolution && row.status !== "rejected" && row.status !== "cancelled" ? (
    adjustmentCopy.resolution[row.resolution]
  ) : null;
  return (
    <Row
      folio={
        <Link
          to={settlementDetailPath(row.id)}
          className="font-mono font-medium text-primary underline-offset-4 hover:underline"
        >
          {row.settlementNumber}
        </Link>
      }
      what={
        <>
          <span className="break-words">{row.reason ?? copy.noReason}</span>
          {detail ? <span className="block text-xs text-muted-foreground">{detail}</span> : null}
          {counts ? null : (
            <span className="block text-xs text-muted-foreground">{copy.notCounted}</span>
          )}
        </>
      }
      status={<AdjustmentStatusBadge status={row.status} label={adjustmentRowStatusLabel(row)} />}
      amount={
        <SignedMoney value={row.delta} className={counts ? undefined : "text-muted-foreground"} />
      }
    />
  );
}

/** En el teléfono cada renglón se apila: folio e importe arriba, qué se corrigió abajo. */
function Row({
  folio,
  what,
  status,
  amount,
}: {
  folio: React.ReactNode;
  what: React.ReactNode;
  status: React.ReactNode;
  amount: React.ReactNode;
}) {
  return (
    <tr className="border-t border-border max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:px-4 max-sm:py-3">
      <td className={cn(CELL, "whitespace-nowrap max-sm:p-0")}>{folio}</td>
      <td className={cn(CELL, "max-sm:order-3 max-sm:min-w-0 max-sm:p-0")}>{what}</td>
      <td className={cn(CELL, "max-sm:order-4 max-sm:justify-self-end max-sm:p-0")}>{status}</td>
      <td className={cn(CELL, "whitespace-nowrap text-right max-sm:order-2 max-sm:p-0")}>
        {amount}
      </td>
    </tr>
  );
}
