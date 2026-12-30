import { useCallback, useMemo } from "react";
import {
  getCurrentMonthExpenseRange,
  useAgingByClient,
  useExpensesByDimension,
  useProfitabilityTrips,
} from "@features/finance";
import { DEFAULT_PROFITABILITY_SCOPE } from "@features/finance/application";
import { financeCopy } from "@features/finance/presentation/copy/financeCopy";
import {
  formatAnalysisPeriodRange,
  formatDayShort,
} from "@features/finance/presentation/utils/analysisPeriodFormat";
import {
  exportAgingByClientCsv,
  exportExpensesByDimensionCsv,
  exportProfitabilityTripsCsv,
} from "@features/finance/presentation/utils/financeExportHelpers";
import { tripsUseOperationalBasis } from "@features/finance/presentation/utils/operationalMarginDisplay";
import { useToast } from "@shared/hooks";
import { Card } from "@shared/ui/card";
import { getTodayString } from "@shared/utils/dateUtils";
import { reportsCopy } from "../copy/reportsCopy";
import {
  useCsvDownload,
  type CsvDownload,
  type CsvDownloadOutcome,
} from "../hooks/useCsvDownload";
import { FinanceExportRow } from "./FinanceExportRow";

const copy = reportsCopy.exports.finance;
const toastCopy = financeCopy.exports.toasts;

/** La consulta puede seguir en curso aunque la página se haya vuelto a abrir. */
function withFetchStatus(download: CsvDownload, fetchStatus: string): CsvDownload {
  return fetchStatus === "idle" ? download : { ...download, status: "preparing" };
}

/** Las tres consultas se piden al pulsar su botón, no al abrir Reportes. */
export function FinanceExportsCard() {
  const { toast } = useToast();
  const today = getTodayString();
  const { from, to } = useMemo(() => getCurrentMonthExpenseRange(today), [today]);

  const notifyExported = useCallback(
    (description: string) => toast({ title: toastCopy.exportedTitle, description }),
    [toast],
  );

  const { refetch: fetchAging, fetchStatus: agingStatus } = useAgingByClient({
    enabled: false,
  });
  const prepareAging = useCallback(async (): Promise<CsvDownloadOutcome> => {
    const { data: rows, isError } = await fetchAging();
    if (isError || !rows) return "failed";
    if (rows.length === 0) return "empty";
    exportAgingByClientCsv(rows);
    notifyExported(toastCopy.aging);
    return "downloaded";
  }, [fetchAging, notifyExported]);
  const aging = useCsvDownload(today, prepareAging);

  const marginFilters = useMemo(
    () => ({
      limit: 100,
      page: 1,
      scope: DEFAULT_PROFITABILITY_SCOPE,
      from,
      to,
      sortBy: "scheduledDeparture" as const,
      sortOrder: "desc" as const,
    }),
    [from, to],
  );
  const { refetch: fetchMargin, fetchStatus: marginStatus } = useProfitabilityTrips(
    marginFilters,
    { enabled: false },
  );
  const prepareMargin = useCallback(async (): Promise<CsvDownloadOutcome> => {
    const { data: response, isError } = await fetchMargin();
    if (isError || !response) return "failed";
    const rows = response.data;
    if (rows.length === 0) return "empty";
    exportProfitabilityTripsCsv(rows, {
      operational: tripsUseOperationalBasis(response),
    });
    const { total } = response.pagination;
    notifyExported(
      total > rows.length
        ? toastCopy.profitabilityTruncated(rows.length, total)
        : toastCopy.profitability,
    );
    return "downloaded";
  }, [fetchMargin, notifyExported]);
  const margin = useCsvDownload(from, prepareMargin);

  const expensesFilters = useMemo(
    () => ({
      dimension: "vehicle" as const,
      from,
      to,
      sortBy: "total" as const,
      sortOrder: "desc" as const,
    }),
    [from, to],
  );
  const { refetch: fetchExpenses, fetchStatus: expensesStatus } =
    useExpensesByDimension(expensesFilters, { enabled: false });
  const prepareExpenses = useCallback(async (): Promise<CsvDownloadOutcome> => {
    const { data: rows, isError } = await fetchExpenses();
    if (isError || !rows) return "failed";
    if (rows.length === 0) return "empty";
    exportExpensesByDimensionCsv(rows, "vehicle");
    notifyExported(toastCopy.expenses("Unidad"));
    return "downloaded";
  }, [fetchExpenses, notifyExported]);
  const expenses = useCsvDownload(from, prepareExpenses);

  return (
    <Card role="region" aria-labelledby="reports-finance-heading">
      <div className="px-4 pb-3 pt-4 sm:px-5">
        <h2 id="reports-finance-heading" className="text-base font-semibold">
          {copy.title}
        </h2>
        <p className="text-xs text-muted-foreground">
          {copy.period(formatAnalysisPeriodRange(from, to), formatDayShort(today))}
        </p>
      </div>
      <ul className="divide-y divide-border border-t">
        <FinanceExportRow
          copy={copy.aging}
          download={withFetchStatus(aging, agingStatus)}
        />
        <FinanceExportRow
          copy={copy.margin}
          download={withFetchStatus(margin, marginStatus)}
        />
        <FinanceExportRow
          copy={copy.expenses}
          download={withFetchStatus(expenses, expensesStatus)}
        />
      </ul>
    </Card>
  );
}
