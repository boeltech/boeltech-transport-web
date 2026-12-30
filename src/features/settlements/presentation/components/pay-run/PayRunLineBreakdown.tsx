import type { ReactNode } from "react";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { useSettlementPreview } from "../../../application/hooks/useSettlementPreview";
import type { SettlementPreview } from "../../../domain/entities";
import type { PayRunLine } from "../../../domain/payRun";
import { payRunLineTrips } from "../../../domain/payRunGroups";
import { payRunCopy } from "../../copy/payRunCopy";
import { payRunCreditLabel } from "../../utils/adjustmentLabels";
import { withPaidDays } from "../../utils/hirePeriod";

const copy = payRunCopy.adjust;

interface BreakdownRow {
  label: string;
  amount: number;
}

const cents = (value: number) => Math.round(value * 100);

/**
 * Conceptos de la vista previa del periodo, solo si suman lo mismo que el corte: los
 * reembolsos atrasados pueden estar en otra semana. Si no cuadran, `null`.
 */
function breakdownRows(
  { summary, periodicBlock }: SettlementPreview,
  line: PayRunLine,
): BreakdownRow[] | null {
  if (line.estimatedGross === null) return null;
  // La vista previa del periodo no trae los ajustes de otros pagos: el corte sí.
  const credits = (line.adjustmentCredits ?? []).map((credit) => ({
    label: payRunCreditLabel(credit),
    amount: credit.amount,
  }));
  const pay = [
    ...credits,
    { label: withPaidDays(copy.concepts.baseSalary, periodicBlock), amount: summary.totalBaseSalary },
    { label: copy.concepts.trips(payRunLineTrips(line)), amount: summary.totalCommissions },
    { label: withPaidDays(copy.concepts.fixed, periodicBlock), amount: summary.totalFixedAllowances ?? 0 },
  ];
  const withReimbursements = [
    ...pay,
    { label: copy.concepts.reimbursements, amount: summary.totalReimbursements },
  ];
  const gross = cents(line.estimatedGross);
  const rows = [withReimbursements, pay].find(
    (candidate) => candidate.reduce((sum, row) => sum + cents(row.amount), 0) === gross,
  );
  if (!rows) return null;
  return [
    ...rows.slice(credits.length),
    ...credits,
    {
      label: withPaidDays(copy.concepts.deductions, periodicBlock),
      amount: -(summary.totalDeductions ?? 0),
    },
  ].filter((row) => cents(row.amount) !== 0);
}

/** «Calculado por la tarifa»: lo que ya trae la semana, sin tocar. */
export function PayRunLineBreakdown({
  employeeId,
  line,
}: {
  employeeId: string;
  line: PayRunLine;
}) {
  const preview = useSettlementPreview({
    employeeId,
    periodStart: line.periodStart,
    periodEnd: line.periodEnd,
  });
  const rows = preview.data ? breakdownRows(preview.data, line) : null;

  return (
    <section className="space-y-2" aria-label={copy.calculated}>
      <p className="text-sm font-semibold">{copy.calculated}</p>
      <dl className="divide-y divide-border rounded-lg border border-border bg-card px-4 text-sm">
        {preview.isLoading ? (
          <Row label={<span className="text-muted-foreground">{copy.concepts.loading}</span>} />
        ) : rows && rows.length > 0 ? (
          rows.map((row, index) => <Row key={`${index}-${row.label}`} label={row.label} amount={row.amount} />)
        ) : (
          <Row
            label={copy.concepts.total(payRunLineTrips(line))}
            amount={line.estimatedGross ?? undefined}
          />
        )}
      </dl>
    </section>
  );
}

function Row({ label, amount }: { label: ReactNode; amount?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt>{label}</dt>
      <dd className="m-0 whitespace-nowrap font-mono tabular-nums">
        {amount === undefined
          ? null
          : amount < 0
            ? `−${formatMxCurrency(-amount)}`
            : formatMxCurrency(amount)}
      </dd>
    </div>
  );
}
