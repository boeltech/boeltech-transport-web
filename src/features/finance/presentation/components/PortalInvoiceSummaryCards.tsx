import type { FinancePortalSummary } from "@features/finance/domain";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { financeCopy } from "../copy";

const copy = financeCopy.page.portal.kpi;

export function PortalInvoiceSummaryCards({
  summary,
}: {
  summary: FinancePortalSummary | null | undefined;
}) {
  if (!summary) return null;

  const next = summary.proximoVencimiento;
  const nextFolio = next ? `${next.serie}-${next.folio}` : null;

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{copy.porPagar}</div>
        <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
          {formatMxCurrency(summary.porPagar.amount)}
        </div>
        <div className="text-xs text-muted-foreground">
          {copy.invoices(summary.porPagar.count)}
        </div>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{copy.vencido}</div>
        <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-warning-foreground">
          {formatMxCurrency(summary.vencido.amount)}
        </div>
        <div className="text-xs text-muted-foreground">
          {copy.invoices(summary.vencido.count)}
        </div>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{copy.nextDue}</div>
        {next && nextFolio ? (
          <>
            <div className="mt-1 text-sm font-medium">
              {formatDate(`${next.date}T12:00:00`)}
            </div>
            <div className="text-xs text-muted-foreground tabular-nums">
              {copy.nextDueDetail(nextFolio, formatMxCurrency(next.balance))}
            </div>
          </>
        ) : (
          <div className="mt-1 text-sm text-muted-foreground">
            {copy.noNextDue}
          </div>
        )}
      </div>
    </div>
  );
}
