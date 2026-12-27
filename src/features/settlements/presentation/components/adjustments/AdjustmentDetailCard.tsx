import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { DriverSettlement, SettlementItem } from "../../../domain/entities";
import type { SettlementAdjustmentRow } from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import { AdjustmentFacts } from "./AdjustmentFacts";
import { SignedMoney } from "./SignedMoney";

const copy = adjustmentCopy.detail;

function ItemRow({ item }: { item: SettlementItem }) {
  const { previousAmount, correctedAmount } = item.calculationDetails ?? {};
  const corrects = item.adjustsItemId && previousAmount != null && correctedAmount != null;
  return (
    <li className="flex items-start justify-between gap-4 border-t border-border px-4 py-2.5 text-sm">
      <div className="min-w-0">
        <span className="break-words">{item.description}</span>
        {item.tripCode ? (
          <span className="ml-1.5 whitespace-nowrap font-mono text-xs text-muted-foreground">
            {item.tripCode}
          </span>
        ) : null}
        <span className="block text-xs text-muted-foreground">
          {corrects
            ? copy.fromTo(formatMxCurrency(previousAmount), formatMxCurrency(correctedAmount))
            : copy.missing}
        </span>
      </div>
      <SignedMoney value={item.isDeduction ? -item.amount : item.amount} />
    </li>
  );
}

/** Detalle de un ajuste: qué cambió del pago original, por cuánto y cómo se resuelve. */
export function AdjustmentDetailCard({
  settlement,
  row,
}: {
  settlement: DriverSettlement;
  row?: SettlementAdjustmentRow | null;
}) {
  const info = settlement.adjustment;
  const delta = info?.delta ?? settlement.netAmount;
  const items = (settlement.items ?? []).filter((item) => item.itemType !== "advance_deduction");
  return (
    <section
      className="overflow-hidden rounded-2xl border border-border bg-card"
      aria-labelledby="adjustment-detail-title"
      data-testid="adjustment-detail-card"
    >
      <h2 id="adjustment-detail-title" className="px-4 pb-3 pt-4 text-base font-semibold">
        {copy.cardTitle}
      </h2>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-y border-border bg-secondary px-4 py-3 text-secondary-foreground">
        <span className="text-sm font-semibold">{delta > 0 ? copy.owed : copy.overpaid}</span>
        <SignedMoney value={delta} className="text-xl font-bold" />
      </div>
      <div className="space-y-3 px-4 py-4">
        <AdjustmentFacts adjustment={settlement} row={row} />
        {info?.resolution === "separate_payment" && settlement.totalAdvancesDeducted > 0 ? (
          <p className="text-sm">
            {adjustmentCopy.result.offsetPart(
              formatMxCurrency(settlement.totalAdvancesDeducted),
              formatMxCurrency(settlement.netAmount),
            )}
          </p>
        ) : null}
      </div>
    </section>
  );
}
