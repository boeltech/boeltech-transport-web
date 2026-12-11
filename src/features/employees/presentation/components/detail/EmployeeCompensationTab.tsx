import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import { CreditCard, WalletCards } from "lucide-react";
import { useTemplateAssignments } from "@features/compensation/application";
import { formatDayShort, useSettlements } from "@features/settlements/application";
import { SETTLEMENTS_OPERATORS_PATH } from "@features/settlements/application/settlementsRoutes";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import { InfoRow } from "@shared/ui/data-display";
import { getTodayString } from "@shared/utils/dateUtils";
import type { Employee } from "../../../domain/entities";
import { SALARY_TYPE_LABELS } from "../../config/employeeConfig";
import { formatMxCurrency } from "../../helpers/employeeDetailFormatters";
import { employeesCopy } from "../../copy";

const copy = employeesCopy.detail;
const tariffCopy = copy.section.tariff;

/** Cuenta en Empleados: SPEI ·· 4410 (ref Operate-Asig-Empleados). */
function formatAccountLabel(clabe: string | null, paymentMethod: string | null): string | null {
  const digits = clabe?.replace(/\D/g, "") ?? "";
  const tail = digits.length >= 4 ? digits.slice(-4) : null;
  if (paymentMethod === "bank_transfer" || (tail && !paymentMethod)) {
    return tail ? `SPEI ·· ${tail}` : "SPEI";
  }
  if (paymentMethod === "cash") return "Efectivo";
  if (paymentMethod === "check") return "Cheque";
  if (tail) return `·· ${tail}`;
  return null;
}

function assignmentLabel(
  name: string | null | undefined,
  version: number | null | undefined,
  effectiveFrom: string,
): string {
  const base = tariffCopy.version(name?.trim() || "Tarifa", version);
  return `${base} · ${tariffCopy.from(formatDayShort(effectiveFrom))}`;
}

export const EmployeeCompensationTab = memo(function EmployeeCompensationTab({
  employee,
}: {
  employee: Employee;
}) {
  const today = getTodayString();
  const assignmentsQuery = useTemplateAssignments({
    employeeId: employee.id,
    pageSize: 50,
  });
  const paymentsQuery = useSettlements({
    employeeId: employee.id,
    status: "disbursed",
    page: 1,
    pageSize: 1,
  });

  const { current, scheduled } = useMemo(() => {
    const rows = assignmentsQuery.data?.data ?? [];
    let currentRow: (typeof rows)[number] | null = null;
    let scheduledRow: (typeof rows)[number] | null = null;
    for (const row of rows) {
      if (!row.isActive) continue;
      const from = row.effectiveFrom.slice(0, 10);
      const to = row.effectiveTo?.slice(0, 10);
      if (to && to < today) continue;
      if (from > today) {
        if (!scheduledRow || from < scheduledRow.effectiveFrom.slice(0, 10)) {
          scheduledRow = row;
        }
        continue;
      }
      if (!currentRow || from > currentRow.effectiveFrom.slice(0, 10)) {
        currentRow = row;
      }
    }
    return { current: currentRow, scheduled: scheduledRow };
  }, [assignmentsQuery.data?.data, today]);

  const lastPayment = paymentsQuery.data?.data?.[0] ?? null;
  const lastPaymentDate = lastPayment?.disbursedAt?.slice(0, 10) ?? null;
  const operatorsHref = `${SETTLEMENTS_OPERATORS_PATH}?ficha=${encodeURIComponent(employee.id)}`;
  const editHref = `/employees/${employee.id}/edit`;
  const accountValue = formatAccountLabel(employee.bankClabe, employee.paymentMethod);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4 shrink-0 text-primary" />
            {copy.section.compensation.title}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <InfoRow
            variant="inline"
            label={copy.label.baseSalary}
            value={formatMxCurrency(employee.baseSalary)}
          />
          <InfoRow
            variant="inline"
            label={copy.label.salaryType}
            value={
              employee.salaryType ? SALARY_TYPE_LABELS[employee.salaryType] : null
            }
          />
          <InfoRow
            variant="inline"
            label={copy.label.account}
            value={accountValue}
          />
        </CardContent>
        <CardFooter className="pt-0">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to={editHref}>{copy.actions.edit}</Link>
          </Button>
        </CardFooter>
      </Card>

      <Card data-testid="employee-tariff-readonly-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <WalletCards className="h-4 w-4 shrink-0 text-primary" />
            <span>{tariffCopy.title}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {tariffCopy.readOnlyBadge}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          {assignmentsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : current ? (
            <InfoRow
              variant="inline"
              label={tariffCopy.inUse}
              value={assignmentLabel(
                current.templateName,
                current.templateVersion,
                current.effectiveFrom,
              )}
            />
          ) : (
            <InfoRow variant="inline" label={tariffCopy.inUse} value={tariffCopy.empty} />
          )}
          <InfoRow
            variant="inline"
            label={tariffCopy.nextChange}
            value={
              scheduled
                ? assignmentLabel(
                    scheduled.templateName,
                    scheduled.templateVersion,
                    scheduled.effectiveFrom,
                  )
                : null
            }
          />
          <InfoRow
            variant="inline"
            label={tariffCopy.lastPayment}
            value={
              lastPayment && lastPaymentDate
                ? `${formatMxCurrency(lastPayment.netAmount) ?? "—"} · ${formatDayShort(lastPaymentDate)}`
                : null
            }
          />
          <p className="text-xs text-muted-foreground">{tariffCopy.description}</p>
        </CardContent>
        <CardFooter className="pt-0">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to={operatorsHref}>{tariffCopy.viewInOperators}</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
});
