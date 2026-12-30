import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronDown, Download, Info, TrendingUp } from "lucide-react";
import {
  DEFAULT_MONTHLY_PERFORMANCE_MONTHS,
  MONTHLY_PERFORMANCE_MONTH_OPTIONS,
  MONTHLY_PERFORMANCE_REQUEST_MONTHS,
  alignPerformanceMonths,
  summarizePerformanceWindow,
  summarizePeriodPersonnelCost,
  supportsOperatingResult,
  useMonthlyPerformance,
  type MonthlyPerformanceMonths,
} from "@features/finance/application";
import { resolveMonthlyMarginBasis } from "@features/finance/domain";
import { Button } from "@shared/ui/button";
import { Card } from "@shared/ui/card";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@shared/ui/collapsible";
import { EmptyState } from "@shared/ui/feedback-states";
import { Label } from "@shared/ui/label";
import { Switch } from "@shared/ui/switch";
import { useToast } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import { getTodayString } from "@shared/utils/dateUtils";
import { formatMonthPeriodShort, shiftMonthPeriod } from "@shared/utils/monthPeriod";
import {
  PerformanceComparisonChart,
  PerformanceKpiCards,
  PerformanceMonthlyTable,
} from "../components";
import { financeCopy } from "../copy";
import { formatMonthSpan } from "../utils/analysisPeriodFormat";
import { exportMonthlyPerformanceCsv } from "../utils/financeExportHelpers";
import {
  formatPerformanceMonth,
  formatPerformancePeriodNote,
  formatPerformanceProvisionalKpiNote,
} from "../utils/monthlyPerformanceFormat";

const copy = financeCopy.performance;

const WIDEST_MONTHS: MonthlyPerformanceMonths = 12;

function MonthsSelector({
  value,
  onChange,
}: {
  value: MonthlyPerformanceMonths;
  onChange: (months: MonthlyPerformanceMonths) => void;
}) {
  return (
    <div
      role="group"
      aria-label={copy.controls.monthsAriaLabel}
      className="flex w-full gap-0.5 rounded-lg bg-muted/50 p-0.5 sm:w-auto"
    >
      {MONTHLY_PERFORMANCE_MONTH_OPTIONS.map((months) => (
        <Button
          key={months}
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={value === months}
          className={cn(
            "h-11 min-w-0 flex-1 whitespace-normal px-1 leading-tight sm:h-8 sm:flex-none sm:px-3",
            value === months
              ? "bg-background text-foreground shadow-sm hover:bg-background"
              : "text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground",
          )}
          onClick={() => onChange(months)}
        >
          {copy.controls.monthsOption(months)}
        </Button>
      ))}
    </div>
  );
}

/** Banner de alcance (D1–D4): mismo patrón que Gasto / ExpenseScopeAlert, sin CTAs. */
function PerformanceScopeAlert({
  title,
  open,
  onOpenChange,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <DetailAlertCard
      severity="info"
      icon={<Info className="h-5 w-5" aria-hidden />}
      title={title}
    >
      <p>{copy.scopeNote}</p>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2 h-auto px-2 py-1 text-xs"
          >
            {open ? copy.scopeIncludesHide : copy.scopeIncludesShow}
            <ChevronDown
              className={cn(
                "ml-1 h-3.5 w-3.5 transition-transform",
                open && "rotate-180",
              )}
              aria-hidden
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-1 pt-1">
          <ul className="list-disc space-y-1 pl-4">
            {copy.scopeNoteDetail.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </DetailAlertCard>
  );
}

export function PerformanceTab() {
  const { toast } = useToast();
  const compareSwitchId = useId();
  const noPreviousNoticeId = useId();
  const [months, setMonths] = useState<MonthlyPerformanceMonths>(
    DEFAULT_MONTHLY_PERFORMANCE_MONTHS,
  );
  /** `null` = sin elección del usuario: se compara cuando hay datos del año anterior. */
  const [compareChoice, setCompareChoice] = useState<boolean | null>(null);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [currentMonth] = useState(() => getTodayString().slice(0, 7));
  const windowNote = copy.controls.windowNote(
    formatMonthSpan(shiftMonthPeriod(currentMonth, -months), shiftMonthPeriod(currentMonth, -1)),
    formatMonthPeriodShort(currentMonth),
  );

  const { data, isLoading, isError, refetch } = useMonthlyPerformance(
    MONTHLY_PERFORMANCE_REQUEST_MONTHS,
  );

  /** Ventana elegida (N completos + mes en curso), recortada de la serie ya pedida. */
  const aligned = useMemo(
    () => (data ? alignPerformanceMonths(data).slice(-(months + 1)) : []),
    [data, months],
  );
  /** KPI, totales y comparación solo sobre meses completos (N5). */
  const summary = useMemo(() => summarizePerformanceWindow(aligned), [aligned]);
  const { hasCurrent, canCompare } = summary;
  const compare = canCompare && (compareChoice ?? true);
  const marginBasis = useMemo(() => {
    const rows = aligned.map((month) => month.current);
    return resolveMonthlyMarginBasis(rows, data?.marginBasis);
  }, [aligned, data?.marginBasis]);
  const personnelCost = useMemo(() => {
    const rows = summary.inProgressOnly && summary.inProgress
      ? [summary.inProgress.current]
      : summary.completed.map((month) => month.current);
    if (!rows.some((row) => row.periodPersonnelCost != null)) return undefined;
    return summarizePeriodPersonnelCost(rows);
  }, [summary]);
  const previousPersonnelCost = useMemo(() => {
    if (personnelCost == null) return undefined;
    return summarizePeriodPersonnelCost(
      summary.completed.map((month) => month.previous),
    );
  }, [personnelCost, summary.completed]);

  /**
   * Con el Resultado operativo arriba, las KPI de Ingreso/Costo/Margen/Personal lo duplican (D7).
   * Antes de la respuesta no se sabe si aplican: no se muestran en cero.
   */
  const showKpis = data != null && !supportsOperatingResult(data);

  const isEmpty = !isLoading && !isError && !hasCurrent;
  const showContent = !isError && !isEmpty;
  const compareUnavailable = !isLoading && !canCompare;

  const completedPrevious = summary.completed.map((month) => month.previous);
  const previousRangeLabel =
    completedPrevious.length > 0 && !summary.inProgressOnly
      ? copy.rangeLabel(
          formatPerformanceMonth(completedPrevious[0]!.period),
          formatPerformanceMonth(completedPrevious.at(-1)!.period),
        )
      : "";
  const periodNote = formatPerformancePeriodNote(summary);
  const provisionalKpiNote = formatPerformanceProvisionalKpiNote(summary);
  const showNoPreviousNotice = showContent && compareUnavailable && !!previousRangeLabel;

  const handleExport = () => {
    exportMonthlyPerformanceCsv(aligned, { compare });
    toast({
      title: financeCopy.exports.toasts.exportedTitle,
      description: financeCopy.exports.toasts.performance,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <MonthsSelector value={months} onChange={setMonths} />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Switch
                id={compareSwitchId}
                checked={compare}
                onCheckedChange={setCompareChoice}
                disabled={isLoading || !canCompare}
                aria-describedby={
                  showNoPreviousNotice ? noPreviousNoticeId : undefined
                }
              />
              <Label
                htmlFor={compareSwitchId}
                className={
                  compareUnavailable
                    ? "cursor-not-allowed text-sm text-muted-foreground"
                    : "cursor-pointer text-sm"
                }
              >
                {copy.controls.compareLabel}
              </Label>
            </div>
            {showNoPreviousNotice ? (
              <p
                id={noPreviousNoticeId}
                role="status"
                className="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {copy.noPreviousData(previousRangeLabel)}
              </p>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isLoading || !hasCurrent}
          onClick={handleExport}
        >
          <Download className="mr-2 h-4 w-4" />
          {copy.exportCsv}
        </Button>
      </div>

      <PerformanceScopeAlert
        title={windowNote}
        open={scopeOpen}
        onOpenChange={setScopeOpen}
      />

      {isError ? (
        <DetailAlertCard
          severity="critical"
          icon={<AlertCircle className="h-5 w-5" aria-hidden />}
          title={copy.error.title}
          items={[{ text: copy.error.description }]}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 sm:h-8"
              onClick={() => {
                void refetch();
              }}
            >
              {copy.error.retry}
            </Button>
          }
        />
      ) : isEmpty ? (
        <Card className="space-y-3 pb-12">
          <EmptyState
            className="px-4 pb-0"
            icon={<TrendingUp className="h-10 w-10 text-muted-foreground" />}
            title={copy.empty.title}
            description={copy.empty.description}
          />
          <div className="flex flex-wrap justify-center gap-2">
            {months !== WIDEST_MONTHS ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-11 sm:h-8"
                onClick={() => setMonths(WIDEST_MONTHS)}
              >
                {copy.empty.widenPeriod}
              </Button>
            ) : null}
            <Button type="button" size="sm" variant="outline" className="h-11 sm:h-8" asChild>
              <Link to="/trips">{copy.empty.goToTrips}</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {showKpis ? (
            <PerformanceKpiCards
              current={summary.current}
              previous={summary.previous}
              compare={compare}
              isLoading={isLoading}
              periodNote={periodNote}
              provisionalNote={provisionalKpiNote}
              marginBasis={marginBasis}
              personnelCost={personnelCost}
              previousPersonnelCost={previousPersonnelCost}
              months={aligned}
            />
          ) : null}
          <PerformanceComparisonChart
            months={aligned}
            compare={compare}
            isLoading={isLoading}
          />
          <PerformanceMonthlyTable
            months={aligned}
            compare={compare}
            showPersonnelColumn={isLoading || personnelCost != null}
            isLoading={isLoading}
          />
        </>
      )}
    </div>
  );
}
