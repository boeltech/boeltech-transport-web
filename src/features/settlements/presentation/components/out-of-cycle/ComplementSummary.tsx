import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PeriodNoun } from "../../copy/externalPaymentsCopy";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import { complementTotal, type ComplementItemValues } from "../../utils/complementForm";
import { OpenBalancesNote } from "./OpenBalancesNote";

const copy = outOfCycleCopy.complement;

/** Lo que recibe el operador, lo que no incluye y el aviso de impuestos. */
export function ComplementSummary({
  items,
  employeeId,
  operatorName,
  noun,
  isFiniquito,
  children,
}: {
  items: readonly ComplementItemValues[];
  employeeId: string;
  operatorName: string;
  noun: PeriodNoun;
  isFiniquito: boolean;
  children: ReactNode;
}) {
  const written = items
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.description.trim() !== "" || item.amount !== undefined);

  return (
    <SummaryCard>
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{copy.summary.toPay}</span>
          <span
            className="whitespace-nowrap font-mono text-2xl font-semibold tabular-nums"
            data-testid="complement-total"
          >
            {formatMxCurrency(complementTotal(items))}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{copy.summary.receives(operatorName)}</p>
      </div>

      {written.length > 0 ? (
        <ul className="space-y-1 border-t border-border pt-3">
          {written.map((item) => (
            <li key={item.index} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-muted-foreground">
                {item.description.trim() || copy.summary.untitled}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono tabular-nums">
                {item.amount === undefined ? "—" : formatMxCurrency(item.amount)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="list-disc space-y-1 border-t border-border pl-4 pt-3 text-xs text-muted-foreground">
        <li>{copy.summary.notIncluded}</li>
        {isFiniquito ? (
          <>
            <li>{copy.summary.payPeriodApart}</li>
            <OpenBalancesNote employeeId={employeeId} />
          </>
        ) : (
          <>
            <li>{copy.summary.notThePeriod(noun)}</li>
            <li>{copy.summary.advancesInCut}</li>
          </>
        )}
      </ul>

      <Alert variant="info" className="[&>svg]:mt-0.5 [&>svg]:self-start">
        <Info aria-hidden />
        <AlertDescription className="text-xs">{copy.taxNotice}</AlertDescription>
      </Alert>

      {children}
    </SummaryCard>
  );
}

export function SummaryCard({ children }: { children: ReactNode }) {
  return (
    <Card className="border-border shadow-xs" data-testid="complement-summary">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">{copy.summary.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">{children}</CardContent>
    </Card>
  );
}
