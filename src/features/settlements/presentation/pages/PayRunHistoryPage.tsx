import { Link } from "react-router-dom";
import { AlertTriangle, History } from "lucide-react";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Badge } from "@shared/ui/badge";
import { EmptyState } from "@shared/ui/feedback-states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@shared/ui/table";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { usePayRunHistory } from "../../application/hooks/usePayRunRegister";
import { SETTLEMENTS_LIST_PATH, payRunPath } from "../../application/settlementsRoutes";
import { payRunCopy } from "../copy/payRunCopy";
import { formatPayDay } from "../utils/payRunFormat";
import { payRunHistoryResult } from "../utils/payRunHistory";

const copy = payRunCopy.history;

/**
 * Historial de corridas (addendum ADR-0085 F7, D7 · CA-7): una fila por día de pago con
 * la fecha real y si fue a tiempo.
 */
export default function PayRunHistoryPage() {
  const historyQuery = usePayRunHistory();
  const rows = historyQuery.data ?? [];
  const crumbs = [
    { label: payRunCopy.breadcrumbRoot, to: SETTLEMENTS_LIST_PATH },
    { label: copy.title },
  ];

  return (
    <DetailPageShell
      isLoading={historyQuery.isLoading}
      header={{ title: copy.title, subtitle: copy.description, crumbs }}
    >
      {historyQuery.isError ? (
        <EmptyState
          icon={<AlertTriangle aria-hidden className="h-6 w-6" />}
          title={copy.error}
          description={getErrorMessage(historyQuery.error)}
          cta={{ label: payRunCopy.run.retry, onClick: () => void historyQuery.refetch(), variant: "outline" }}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={<History aria-hidden className="h-6 w-6" />} title={copy.empty} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table data-testid="pay-run-history">
            <TableHeader>
              <TableRow>
                <TableHead>{copy.payDay}</TableHead>
                <TableHead>{copy.rhythm}</TableHead>
                <TableHead className="text-right">{copy.operators}</TableHead>
                <TableHead className="text-right">{copy.total}</TableHead>
                <TableHead>{copy.paidOn}</TableHead>
                <TableHead>{copy.result}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const result = payRunHistoryResult(row);
                return (
                  <TableRow key={`${row.salaryPeriod}-${row.payDate}`}>
                    <TableCell className="font-medium">
                      <Link
                        to={payRunPath(row.salaryPeriod, row.payDate)}
                        className="underline-offset-4 hover:underline"
                      >
                        {formatPayDay(row.payDate)}
                      </Link>
                    </TableCell>
                    <TableCell>{copy.rhythms[row.salaryPeriod]}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.operatorsCount}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatMxCurrency(row.totalNet)}
                      {row.state === "partial" ? (
                        <span className="block text-xs text-muted-foreground">
                          {`${formatMxCurrency(row.paidTotal)} pagado`}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{row.paidOn ? formatPayDay(row.paidOn) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={result.tone} tone="soft">
                        {result.label}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </DetailPageShell>
  );
}
