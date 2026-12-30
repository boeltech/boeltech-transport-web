import { Link } from "react-router-dom";
import { useTemplateAssignments, useAssignmentSettlements } from "@features/compensation/application/hooks";
import { AssignmentDisplayStatusBadge } from "@features/compensation/presentation/config/compensationStatusConfig";
import { getAssignmentDisplayStatus } from "@features/compensation/presentation/utils/getAssignmentDisplayStatus";
import type { TemplateAssignment } from "@features/compensation/domain/entities";
import { getTodayString, toMexicoDayKey } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { settlementDetailPath } from "../../application/settlementsRoutes";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatDayShort, formatPayDay } from "../utils/payRunFormat";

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
  // F3-P3-7: no sumar solo la página si el conteo es el total.
  const pageComplete = rows.length >= total;
  const pageSum = rows.reduce((sum, row) => sum + row.netAmount, 0);

  return (
    <div className="space-y-1.5" data-testid={`operators-assignment-payments-${assignment.id}`}>
      <p className="text-[13px]">
        <span className="font-medium">{copy.paymentsUsed(total)}</span>
        {total > 0 && pageComplete ? (
          <span className="text-muted-foreground">
            {" · "}
            <span className="font-mono tabular-nums">{formatMxCurrency(pageSum)}</span>
          </span>
        ) : null}
      </p>
      {rows.length > 0 ? (
        <ul className="space-y-1">
          {rows.slice(0, 3).map((row) => (
            <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]">
              <span>
                <Link
                  to={settlementDetailPath(row.id)}
                  className="font-medium text-primary underline underline-offset-4"
                  data-testid={`operators-payment-link-${row.id}`}
                >
                  {copy.paymentLink(row.settlementNumber)}
                </Link>
                <span className="text-muted-foreground">
                  {" · "}
                  {formatPayDay(row.periodStart)} – {formatPayDay(row.periodEnd)}
                </span>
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

function assignedLine(assignment: TemplateAssignment): string | null {
  // `createdAt` es un momento: su día es el de México, no el de UTC (ST-14).
  const when = formatPayDay(toMexicoDayKey(assignment.createdAt) ?? assignment.effectiveFrom);
  const who = assignment.assignedByName?.trim();
  if (who) {
    return copy.assignedBy(who, when);
  }
  // Sin nombre: copy humano (fecha). Nunca interpolar UUID de `assignedBy`.
  if (assignment.createdAt || assignment.assignedBy) {
    return copy.assignedByUnknown(when);
  }
  return null;
}

/**
 * Historial de asignaciones del operador (CA-U2 / CA-U4 / F3 Tarifas):
 * quién, nota, pagos. Badge D7 «En uso».
 */
export function OperatorAssignmentHistory({
  employeeId,
  onManageScheduled,
}: {
  employeeId: string;
  onManageScheduled?: (assignmentId: string) => void;
}) {
  const today = getTodayString();
  const assignments = useTemplateAssignments({ employeeId, pageSize: 50 });

  if (assignments.isLoading) {
    return (
      <section className="space-y-2" aria-label={copy.historyTitle} data-testid="operators-panel-history">
        <Skeleton className="h-16 w-full" />
      </section>
    );
  }

  const rows = [...(assignments.data?.data ?? [])].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  );

  return (
    <section className="space-y-2" aria-label={copy.historyTitle} data-testid="operators-panel-history">
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{copy.historyEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((assignment) => {
            const status = getAssignmentDisplayStatus(assignment, today);
            const who = assignedLine(assignment);
            return (
              <li
                key={assignment.id}
                className="space-y-1.5 rounded-md border border-border p-3"
                data-testid={`operators-history-row-${assignment.id}`}
                data-status={status}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">
                    {assignment.templateVersion != null && assignment.templateName
                      ? settlementsCopy.operatorsList.tariffVersion(
                          assignment.templateName,
                          assignment.templateVersion,
                        )
                      : (assignment.templateName ??
                        settlementsCopy.operatorsList.columns.tariff)}
                  </span>
                  <AssignmentDisplayStatusBadge assignment={assignment} status={status} />
                  <span className="ml-auto text-[13px] text-muted-foreground">
                    {formatDayShort(assignment.effectiveFrom)}
                    {assignment.effectiveTo
                      ? ` – ${formatDayShort(assignment.effectiveTo)}`
                      : ""}
                  </span>
                </div>
                {who ? (
                  <p className="text-xs text-muted-foreground">
                    {who}
                    {assignment.reason ? ` · «${assignment.reason}»` : ""}
                  </p>
                ) : assignment.reason ? (
                  <p className="text-xs text-muted-foreground">«{assignment.reason}»</p>
                ) : null}
                <AssignmentSettlementsBlock assignment={assignment} />
                {status === "scheduled" && onManageScheduled ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      data-testid={`operators-history-manage-${assignment.id}`}
                      onClick={() => onManageScheduled(assignment.id)}
                    >
                      {copy.nextChangeManage}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > 0 ? (
        <p className="pt-1 text-xs text-muted-foreground" data-testid="operators-history-footer">
          {copy.historyFooter}
        </p>
      ) : null}
    </section>
  );
}
