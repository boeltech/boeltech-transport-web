import { Link } from "react-router-dom";
import { useTemplateAssignments, useAssignmentSettlements } from "@features/compensation/application/hooks";
import { AssignmentDisplayStatusBadge } from "@features/compensation/presentation/config/compensationStatusConfig";
import { getAssignmentDisplayStatus } from "@features/compensation/presentation/utils/getAssignmentDisplayStatus";
import type { TemplateAssignment } from "@features/compensation/domain/entities";
import { getTodayString } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { Skeleton } from "@shared/ui/skeleton";
import { settlementDetailPath } from "../../application/settlementsRoutes";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatPayDay } from "../utils/payRunFormat";

const copy = settlementsCopy.operatorsList.panel;

function AssignmentSettlementsBlock({ assignment }: { assignment: TemplateAssignment }) {
  const count = assignment.settlementsCount;
  const shouldLoad = count === undefined || count > 0;
  const settlements = useAssignmentSettlements(assignment.id, {
    pageSize: 10,
    enabled: shouldLoad,
  });

  if (count === 0) {
    return (
      <p className="text-[13px] text-muted-foreground" data-testid={`operators-assignment-payments-${assignment.id}`}>
        {copy.paymentsNone}
      </p>
    );
  }

  if (settlements.isLoading) {
    return <Skeleton className="h-4 w-40" data-testid={`operators-assignment-payments-loading-${assignment.id}`} />;
  }

  const rows = settlements.data?.data ?? [];
  const total = settlements.data?.pagination.total ?? count ?? rows.length;

  return (
    <div className="space-y-1.5" data-testid={`operators-assignment-payments-${assignment.id}`}>
      <p className="text-[13px] text-muted-foreground">{copy.paymentsUsed(total)}</p>
      {rows.length > 0 ? (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
              <Link
                to={settlementDetailPath(row.id)}
                className="font-medium text-primary underline underline-offset-4"
                data-testid={`operators-payment-link-${row.id}`}
              >
                {copy.paymentLink(row.settlementNumber)}
              </Link>
              <span className="text-muted-foreground">
                {formatPayDay(row.periodStart)} – {formatPayDay(row.periodEnd)}
              </span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {formatMxCurrency(row.netAmount)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Historial de asignaciones del operador (CA-U2 / CA-U4): tramos + N pagos + links.
 */
export function OperatorAssignmentHistory({ employeeId }: { employeeId: string }) {
  const today = getTodayString();
  const assignments = useTemplateAssignments({ employeeId, pageSize: 50 });

  if (assignments.isLoading) {
    return (
      <section className="space-y-2" aria-label={copy.historyTitle} data-testid="operators-panel-history">
        <p className="text-sm font-semibold">{copy.historyTitle}</p>
        <Skeleton className="h-16 w-full" />
      </section>
    );
  }

  const rows = [...(assignments.data?.data ?? [])].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  );

  return (
    <section className="space-y-2" aria-label={copy.historyTitle} data-testid="operators-panel-history">
      <p className="text-sm font-semibold">{copy.historyTitle}</p>
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{copy.historyEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((assignment) => {
            const status = getAssignmentDisplayStatus(assignment, today);
            return (
              <li
                key={assignment.id}
                className="space-y-1.5 rounded-md border border-border p-3"
                data-testid={`operators-history-row-${assignment.id}`}
                data-status={status}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">
                    {assignment.templateName ?? settlementsCopy.operatorsList.columns.tariff}
                  </span>
                  <AssignmentDisplayStatusBadge assignment={assignment} status={status} />
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {copy.timelineFrom(formatPayDay(assignment.effectiveFrom))}
                  {assignment.effectiveTo
                    ? ` · ${copy.timelineUntil(formatPayDay(assignment.effectiveTo))}`
                    : ""}
                </p>
                <AssignmentSettlementsBlock assignment={assignment} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
