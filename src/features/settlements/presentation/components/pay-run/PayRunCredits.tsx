import { cn } from "@shared/lib/utils/cn";
import type { PayRunLine } from "../../../domain/payRun";
import { payRunCreditLabel } from "../../utils/adjustmentLabels";
import { SignedMoney } from "../adjustments/SignedMoney";

/** Lo que faltó en pagos anteriores y este corte suma; ya cuenta en el importe de la semana. */
export function PayRunCredits({ line, className }: { line: PayRunLine; className?: string }) {
  if (!line.adjustmentCredits?.length) return null;
  return (
    <span className={cn("block text-xs", className)} data-testid="pay-run-credits">
      {line.adjustmentCredits.map((credit) => (
        <span key={credit.id} className="block text-muted-foreground">
          <span className="whitespace-nowrap">{payRunCreditLabel(credit)}</span>{" "}
          <SignedMoney value={credit.amount} />
        </span>
      ))}
    </span>
  );
}
