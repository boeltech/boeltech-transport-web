import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PeriodBlockConceptAmount } from "../../../domain/externalPayments";
import { externalPaymentsCopy, type PeriodNoun } from "../../copy/externalPaymentsCopy";

const copy = externalPaymentsCopy.summary;

/** Lo quitado del pago: tachado y fuera de la suma. */
export function PaidOutsideSummary({
  concepts,
  noun,
  fullPeriodNet,
}: {
  concepts: readonly PeriodBlockConceptAmount[];
  noun: PeriodNoun;
  /** Neto si se pagara el periodo completo; `null` si ya estaba declarado. */
  fullPeriodNet: number | null;
}) {
  return (
    <div className="space-y-2 border-t pt-3 text-xs" data-testid="paid-outside-summary">
      <div>
        <p className="font-semibold text-foreground">{copy.title}</p>
        <p className="text-muted-foreground">{copy.subtitle}</p>
      </div>
      {concepts.map(({ concept, amount }) => (
        <div key={concept} className="flex justify-between gap-2 text-muted-foreground">
          <span>{externalPaymentsCopy.concepts[concept]}</span>
          <s className="font-mono tabular-nums">{formatMxCurrency(amount)}</s>
        </div>
      ))}
      {fullPeriodNet !== null ? (
        <p className="text-muted-foreground">
          {copy.fullPeriod(noun, formatMxCurrency(fullPeriodNet))}
        </p>
      ) : null}
    </div>
  );
}
