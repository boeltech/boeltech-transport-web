import { Fragment, useState, type ReactNode, type Ref } from "react";
import { Link } from "react-router-dom";
import { Banknote, ChevronDown, ChevronRight, Landmark } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type {
  PayRunDetail,
  PayRunLine,
  PayRunOperator,
  PayRunPeriod,
} from "../../../domain/payRun";
import {
  adjustmentOfLine,
  canAdjustOperator,
  countAdjustments,
  isAdjustableLine,
  operatorWeeks,
} from "../../../domain/payRunAdjustments";
import { pickAdvanceTargetLine } from "../../../domain/payRunAdvances";
import {
  ackCodesToConfirm,
  blockingReasons,
  hasArrearsInCut,
  hasOlderPeriods,
  isAdjustmentUnresolved,
  isUncalculated,
  payRunCutTotals,
  payRunOperatorAmounts,
  pendingAckCodes,
  type PayRunOperatorView,
} from "../../../domain/payRunGroups";
import { payRunCopy } from "../../copy/payRunCopy";
import {
  formatArrears,
  formatCreatedAmounts,
  formatDaysToPay,
  formatPayDay,
  formatPeriodCount,
  formatPeriodShort,
  payRunTitle,
} from "../../utils/payRunFormat";
import type { PayRunStep } from "../../utils/payRunPrimaryAction";
import { PayRunCredits } from "./PayRunCredits";
import {
  advancePeriodLabel,
  payRunOperatorSublabel,
  payRunReasonExplanation,
  payRunReasonLabel,
  payRunReasonSentence,
} from "../../utils/payRunReasons";

const copy = payRunCopy;

// ============================================================================
// Encabezado de la corrida (VP-1, VP-2)
// ============================================================================

export function PayRunSummaryCard({
  run,
  steps,
  attentionCount,
  uncalculatedCount,
}: {
  run: PayRunDetail;
  steps: readonly PayRunStep[];
  attentionCount: number;
  uncalculatedCount: number;
}) {
  const due = formatDaysToPay(run.daysToPay);
  // P2-1 (V4): primero la fecha, cuántos y cuánto; los pasos al final.
  return (
    <section
      className="flex flex-col gap-6 rounded-lg border border-border bg-card p-6 lg:flex-row lg:items-center"
      aria-label={payRunTitle(run.salaryPeriod, run.currentPeriod)}
    >
      <h2 className="sr-only">{payRunTitle(run.salaryPeriod, run.currentPeriod)}</h2>
      <dl className="flex flex-wrap gap-8">
        <SummaryCell label={copy.summary.payDay}>
          <span className="text-xl font-semibold leading-9">{formatPayDay(run.payDate)}</span>
          <span className={cn("text-xs", due.overdue ? "font-medium text-warning" : "text-muted-foreground")}>
            {due.text}
          </span>
        </SummaryCell>
        <SummaryCell label={copy.summary.operators}>
          <span className="text-xl font-semibold leading-9">{run.operatorsCount}</span>
          <span className="text-xs text-muted-foreground">
            {attentionCount > 0 ? copy.summary.toResolve(attentionCount) : copy.summary.noneToResolve}
          </span>
        </SummaryCell>
        <SummaryCell label={copy.summary.total}>
          <span className="font-mono text-[30px] font-semibold leading-9 tabular-nums">
            {formatMxCurrency(run.estimatedTotal)}
          </span>
          <span className="text-xs text-muted-foreground">
            {uncalculatedCount > 0 ? copy.summary.uncalculated(uncalculatedCount) : " "}
          </span>
        </SummaryCell>
      </dl>
      <ol
        className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground lg:ml-auto"
        aria-label={copy.summary.steps}
      >
        {steps.map((step, index) => (
          <Fragment key={step.label}>
            {index > 0 ? <li aria-hidden>·</li> : null}
            <li
              className={cn("inline-flex items-center gap-1.5", step.active && "font-semibold text-foreground")}
              aria-current={step.active ? "step" : undefined}
            >
              <span
                className={cn(
                  "grid h-[18px] w-[18px] place-items-center rounded-full border border-border text-[11px]",
                  step.active && "border-primary bg-primary text-primary-foreground",
                  step.done && "border-success text-success",
                )}
              >
                {index + 1}
              </span>
              {step.label}
            </li>
          </Fragment>
        ))}
      </ol>
    </section>
  );
}

function SummaryCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 flex flex-col">{children}</dd>
    </div>
  );
}

// ============================================================================
// Necesitan atención (VP-4)
// ============================================================================

export function PayRunAttentionGroup({
  operators,
  onOpen,
}: {
  operators: readonly PayRunOperator[];
  onOpen: (operator: PayRunOperator, intent: "resolve" | "view") => void;
}) {
  if (operators.length === 0) return null;
  return (
    <section
      className="overflow-hidden rounded-lg border border-warning/40 bg-card"
      aria-label={copy.groups.attention}
      data-testid="pay-run-group-attention"
    >
      <header className="flex flex-wrap items-center gap-3 bg-warning-soft/50 px-4 py-3">
        <h3 className="text-base font-semibold">{copy.groups.attention}</h3>
        <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-warning px-1.5 text-xs font-semibold text-warning-foreground">
          {operators.length}
        </span>
        <span className="text-sm text-muted-foreground">{copy.groups.attentionHint}</span>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={() => onOpen(operators[0]!, "resolve")}
        >
          {copy.groups.resolveFirst}
        </Button>
      </header>
      <ul className="divide-y divide-border">
        {operators.map((operator) => (
          <li
            key={operator.employeeId}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8rem_auto]"
          >
            <button
              type="button"
              className="min-w-0 break-words text-left text-sm font-medium hover:underline"
              onClick={() => onOpen(operator, "view")}
            >
              {operator.employeeFullName}
            </button>
            <span className="hidden items-start gap-2 text-sm md:flex">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
              {payRunReasonSentence(operator)}
            </span>
            <AmountCell operator={operator} />
            <Button variant="outline" size="sm" onClick={() => onOpen(operator, "resolve")}>
              {attentionVerb(operator)}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function attentionVerb(operator: PayRunOperator): string {
  if (ackCodesToConfirm(operator)) return copy.panel.confirmTrips;
  if (blockingReasons(operator).includes("no_payable_template")) return copy.panel.changeTariff;
  return "Ver qué falta";
}

function AmountCell({ operator }: { operator: PayRunOperator }) {
  const uncalculated = operator.lines.some((line) => line.estimatedNet === null);
  return uncalculated ? (
    <span className="text-right text-sm text-muted-foreground">{copy.uncalculated}</span>
  ) : (
    <span className="text-right font-mono text-sm tabular-nums">{formatMxCurrency(operator.estimatedNet)}</span>
  );
}

// ============================================================================
// Listos para pagar (B + fila de totales de A)
// ============================================================================

export function PayRunReadyGroup({
  operators,
  salaryPeriod,
  total,
  byMethod,
  headerRef,
  action,
  onOpen,
}: {
  operators: readonly PayRunOperator[];
  salaryPeriod: PayRunPeriod;
  total: number;
  byMethod: { bank_transfer: number; cash: number };
  headerRef?: Ref<HTMLElement>;
  action: ReactNode;
  onOpen: (operator: PayRunOperator) => void;
}) {
  const periodsLabel = copy.columns.periodsByRhythm[salaryPeriod];
  const [expandedEmployees, setExpandedEmployees] = useState<Set<string>>(
    () => new Set(),
  );
  const toggleExpanded = (employeeId: string) => {
    setExpandedEmployees((current) => {
      const next = new Set(current);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  };
  return (
    <section
      className="overflow-hidden rounded-lg border border-border bg-card"
      aria-label={copy.groups.ready}
      data-testid="pay-run-group-ready"
    >
      <header ref={headerRef} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h3 className="text-base font-semibold">{copy.groups.ready}</h3>
        <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-success-soft px-1.5 text-xs font-semibold text-success-soft-foreground">
          {operators.length}
        </span>
        <span className="hidden text-sm text-muted-foreground md:inline">
          {copy.groups.byMethod(formatMxCurrency(byMethod.bank_transfer), formatMxCurrency(byMethod.cash))}
        </span>
        <span className="ml-auto font-mono text-sm font-semibold tabular-nums">{formatMxCurrency(total)}</span>
        {action}
      </header>
      {operators.length === 0 ? (
        <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">{copy.groups.readyEmpty}</p>
      ) : (
        // A1-9: bajo 640 px cada renglón se acomoda como tarjeta (nombre e insignia a la izquierda, monto a la derecha), sin duplicar el DOM.
        <table className="w-full border-t border-border text-sm max-sm:block">
          <thead className="bg-muted text-xs text-muted-foreground max-sm:hidden">
            <tr className="h-9">
              <th scope="col" className="px-4 text-left font-normal">{copy.columns.operator}</th>
              <th scope="col" className="px-4 text-left font-normal">{periodsLabel}</th>
              <th scope="col" className="hidden px-4 text-left font-normal md:table-cell">{copy.columns.method}</th>
              <th scope="col" className="px-4 text-right font-normal">{copy.columns.amount}</th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {operators.map((operator) => (
              <ReadyRows
                key={operator.employeeId}
                operator={operator}
                salaryPeriod={salaryPeriod}
                expanded={expandedEmployees.has(operator.employeeId)}
                onToggleExpanded={() => toggleExpanded(operator.employeeId)}
                onOpen={onOpen}
              />
            ))}
          </tbody>
          <tfoot className="max-sm:block">
            <tr className="h-11 border-t border-border font-semibold max-sm:flex max-sm:items-center max-sm:justify-between">
              <td className="px-4" colSpan={3}>
                {copy.panel.toPay}
              </td>
              <td className="px-4 text-right font-mono tabular-nums">{formatMxCurrency(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

function ReadyRows({
  operator,
  salaryPeriod,
  expanded,
  onToggleExpanded,
  onOpen,
}: {
  operator: PayRunOperator;
  salaryPeriod: PayRunPeriod;
  expanded: boolean;
  onToggleExpanded: () => void;
  onOpen: (operator: PayRunOperator) => void;
}) {
  const multi = operator.lines.length > 1;
  const single = operator.lines[0];
  const last = operator.lines[operator.lines.length - 1];
  const span = multi && single && last ? formatPeriodShort(single.periodStart, last.periodEnd) : null;
  return (
    <>
      <tr
        className="h-11 border-t border-border hover:bg-muted/50 max-sm:grid max-sm:h-auto max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:gap-y-1 max-sm:py-2.5"
        data-testid="pay-run-ready-row"
      >
        <td className="px-4 max-sm:col-start-1 max-sm:pr-0">
          <span className="flex min-w-0 items-center gap-1">
            {multi ? (
              <button
                type="button"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${expanded ? "Ocultar" : "Mostrar"} periodos de ${operator.employeeFullName}`}
                aria-expanded={expanded}
                onClick={onToggleExpanded}
              >
                {expanded ? (
                  <ChevronDown aria-hidden className="h-4 w-4" />
                ) : (
                  <ChevronRight aria-hidden className="h-4 w-4" />
                )}
              </button>
            ) : (
              <span aria-hidden className="w-7" />
            )}
            <button
              type="button"
              className="min-w-0 break-words text-left font-medium hover:underline"
              onClick={() => onOpen(operator)}
            >
              {operator.employeeFullName}
            </button>
          </span>
        </td>
        <td className="px-4 max-sm:col-start-1 max-sm:row-start-2 max-sm:pr-0">
          {operator.arrearsPeriods > 0 ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Badge variant="warning" tone="soft">
                {formatArrears(salaryPeriod, operator.arrearsPeriods)}
              </Badge>
              {span ? <span className="hidden text-xs text-muted-foreground lg:inline">{span}</span> : null}
            </span>
          ) : operator.suggestedAdvanceDeduction > 0 ? (
            <Badge variant="neutral" tone="soft">
              {copy.advanceDeducted(formatMxCurrency(operator.suggestedAdvanceDeduction))}
            </Badge>
          ) : multi ? (
            <span className="text-muted-foreground">{formatPeriodCount(salaryPeriod, operator.lines.length)}</span>
          ) : single ? (
            <span className="text-muted-foreground">{formatPeriodShort(single.periodStart, single.periodEnd)}</span>
          ) : null}
        </td>
        <td className="hidden px-4 md:table-cell">
          <MethodLabel method={operator.paymentMethod} />
        </td>
        <td className="px-4 text-right font-mono tabular-nums max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 max-sm:self-center max-sm:pl-0">
          {formatMxCurrency(operator.estimatedNet)}
        </td>
      </tr>
      {multi && expanded
        ? operator.lines.map((line) => (
            <tr
              key={`${operator.employeeId}-${line.periodStart}-${line.periodEnd}`}
              className="h-9 border-t border-border/70 bg-muted/30 text-xs text-muted-foreground max-sm:grid max-sm:h-auto max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:py-2"
              data-testid="pay-run-period-row"
            >
              <td className="px-4 pl-12">
                {formatPeriodShort(line.periodStart, line.periodEnd)}
              </td>
              <td className="px-4">
                {copy.panel.trips(line.tripIds.length)}
                <PayRunCredits line={line} />
              </td>
              <td className="hidden px-4 md:table-cell">
                {line.isArrears ? "Atrasado" : "Actual"}
              </td>
              <td className="px-4 text-right font-mono tabular-nums">
                {line.estimatedNet == null
                  ? copy.uncalculated
                  : formatMxCurrency(line.estimatedNet)}
              </td>
            </tr>
          ))
        : null}
    </>
  );
}

/** CV-6: icono + texto, no solo color. */
function MethodLabel({ method }: { method: PayRunOperator["paymentMethod"] }) {
  const Icon = method === "cash" ? Banknote : Landmark;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />
      {copy.method[method]}
    </span>
  );
}

// ============================================================================
// No entran (colapsado)
// ============================================================================

export function PayRunExcludedGroup({ operators }: { operators: readonly PayRunOperator[] }) {
  const [open, setOpen] = useState(false);
  if (operators.length === 0) return null;
  const first = operators[0]!;
  return (
    <section
      className="rounded-lg border border-border bg-card"
      aria-label={copy.groups.excluded}
      data-testid="pay-run-group-excluded"
    >
      <header className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h3 className="text-sm font-semibold">{copy.groups.excluded}</h3>
        <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-neutral-soft px-1.5 text-xs font-semibold text-neutral-soft-foreground">
          {operators.length}
        </span>
        {!open ? (
          <span className="truncate text-sm text-muted-foreground">
            {first.employeeFullName} · {payRunReasonSentence(first)}
          </span>
        ) : null}
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? copy.groups.hide : copy.groups.show}
        </Button>
      </header>
      {open ? (
        <ul className="divide-y divide-border border-t border-border">
          {operators.map((operator) => (
            <li key={operator.employeeId} className="flex flex-wrap gap-2 px-4 py-2.5 text-sm">
              <span className="font-medium">{operator.employeeFullName}</span>
              <span className="text-muted-foreground">{payRunReasonSentence(operator)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

// ============================================================================
// Corte Operate firmado (TB3): resumen, toolbar y una sola tabla agrupada
// ============================================================================

export type PayRunCutFilter = "all" | "attention" | "arrears" | "excluded";

export function PayRunCutSummary({
  run,
  attention,
  ready,
}: {
  run: PayRunDetail;
  attention: readonly PayRunOperatorView[];
  ready: readonly PayRunOperatorView[];
}) {
  const candidates = [...attention, ...ready];
  const calculable = candidates.filter((operator) =>
    operator.lines.some((line) => line.estimatedNet !== null),
  );
  const totals = payRunCutTotals({ ready, attention });
  const deductions = totals.deductions + totals.lineDeductions;
  const deductionsLabel = totals.calculating
    ? copy.advance.calculating
    : deductions > 0.005
      ? `-${formatMxCurrency(deductions)}`
      : "—";

  return (
    <section
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      aria-label="Resumen del corte"
      data-testid="pay-run-cut-summary"
    >
      <dl className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5">
        <CutSummaryCell label={copy.summary.operators}>
          <strong>{`${calculable.length} de ${run.operatorsCount}`}</strong>
          <span>{copy.summary.payments(totals.payments)}</span>
        </CutSummaryCell>
        <CutSummaryCell label={copy.summary.gross}>
          <strong className="font-mono tabular-nums">
            {totals.gross === null ? "—" : formatMxCurrency(totals.gross)}
          </strong>
        </CutSummaryCell>
        <CutSummaryCell label={copy.summary.reimbursements}>
          <strong className="font-mono tabular-nums">—</strong>
          <span>Sin desglose en esta corrida</span>
        </CutSummaryCell>
        <CutSummaryCell label={copy.summary.deductions}>
          <strong
            className="font-mono tabular-nums"
            data-testid="pay-run-cut-deductions"
          >
            {deductionsLabel}
          </strong>
          {totals.toSplitCount > 0 ? (
            <span>{copy.advance.toSplit(totals.toSplitCount)}</span>
          ) : null}
          {totals.unavailableCount > 0 ? (
            <span>{copy.advance.notLoaded(totals.unavailableCount)}</span>
          ) : null}
        </CutSummaryCell>
        <CutSummaryCell label={copy.summary.toPay} emphasize>
          <strong className="font-mono text-lg tabular-nums">
            {totals.calculating
              ? copy.advance.calculating
              : formatMxCurrency(totals.toPay.total)}
          </strong>
          {totals.calculating ? null : (
            <>
              <span>
                {`${copy.summary.spei} ${formatMxCurrency(totals.toPay.bank_transfer)} · ${copy.summary.cash} ${formatMxCurrency(totals.toPay.cash)}`}
              </span>
              {totals.alreadyPaid.total > 0 ? (
                <span>{copy.summary.alreadyPaid(formatMxCurrency(totals.alreadyPaid.total))}</span>
              ) : null}
              {totals.inProgress.total > 0 ? (
                <span>{copy.summary.inProgress(formatMxCurrency(totals.inProgress.total))}</span>
              ) : null}
              {totals.attention.total > 0 ? (
                <span>{copy.summary.toReview(formatMxCurrency(totals.attention.total))}</span>
              ) : null}
            </>
          )}
        </CutSummaryCell>
      </dl>
    </section>
  );
}

function CutSummaryCell({
  label,
  children,
  emphasize = false,
}: {
  label: string;
  children: ReactNode;
  emphasize?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 px-4 py-3",
        emphasize && "xl:items-end xl:text-right",
      )}
    >
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 flex min-w-0 flex-col text-sm [&>span]:text-xs [&>span]:text-muted-foreground">
        {children}
      </dd>
    </div>
  );
}

export function PayRunCutToolbar({
  salaryPeriod,
  periodLabel,
  filter,
  counts,
  onSalaryPeriodChange,
  onFilterChange,
}: {
  salaryPeriod: PayRunPeriod;
  periodLabel: string;
  filter: PayRunCutFilter;
  counts: {
    all: number;
    attention: number;
    arrears: number;
    excluded: number;
  };
  onSalaryPeriodChange: (period: PayRunPeriod) => void;
  onFilterChange: (filter: PayRunCutFilter) => void;
}) {
  const rhythms: Array<{ value: PayRunPeriod; label: string }> = [
    { value: "weekly", label: copy.toolbar.weekly },
    { value: "biweekly", label: copy.toolbar.biweekly },
    ...(salaryPeriod === "monthly"
      ? [{ value: "monthly" as const, label: copy.toolbar.monthly }]
      : []),
  ];
  const filters: Array<{ value: PayRunCutFilter; label: string }> = [
    { value: "all", label: copy.toolbar.all },
    { value: "attention", label: copy.toolbar.attention },
    { value: "arrears", label: copy.toolbar.arrears },
    { value: "excluded", label: copy.toolbar.excluded },
  ];

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex rounded-lg border border-border bg-card p-0.5"
          aria-label="Ritmo del corte"
        >
          {rhythms.map((rhythm) => (
            <Button
              key={rhythm.value}
              type="button"
              size="sm"
              variant={salaryPeriod === rhythm.value ? "secondary" : "ghost"}
              className="h-7 px-2.5"
              aria-pressed={salaryPeriod === rhythm.value}
              onClick={() => onSalaryPeriodChange(rhythm.value)}
            >
              {rhythm.label}
            </Button>
          ))}
        </div>
        <span className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-sm">
          {periodLabel}
        </span>
      </div>
      <div
        className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.5"
        aria-label="Filtrar operadores del corte"
      >
        {filters.map((item) => (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant={filter === item.value ? "secondary" : "ghost"}
            className="h-7 shrink-0 px-2.5"
            aria-pressed={filter === item.value}
            onClick={() => onFilterChange(item.value)}
          >
            {`${item.label} ${counts[item.value]}`}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function PayRunCutTable({
  attention,
  ready,
  excluded,
  salaryPeriod,
  filter,
  outOfCycleHref,
  onOpen,
  onAcknowledge,
  onChangeAmount,
  onRetryAdvances,
  canSplitAdvance,
  onAssignTariff,
  onAdjustLine,
  onRestore,
}: {
  attention: readonly PayRunOperatorView[];
  ready: readonly PayRunOperatorView[];
  excluded: readonly PayRunOperatorView[];
  salaryPeriod: PayRunPeriod;
  filter: PayRunCutFilter;
  outOfCycleHref: string;
  onOpen: (operator: PayRunOperatorView) => void;
  onAcknowledge: (operator: PayRunOperatorView) => void;
  /** «Repartir» (anticipo que no cabe) o «Cambiar monto» (anticipo abierto). */
  onChangeAmount: (operator: PayRunOperatorView) => void;
  onRetryAdvances: () => void;
  canSplitAdvance: boolean;
  onAssignTariff: (operator: PayRunOperatorView) => void;
  /** «Ajustar» una semana; sin permiso de crear pagos no se ofrece. */
  onAdjustLine?: (operator: PayRunOperatorView, line: PayRunLine) => void;
  /** Devuelve al corte las semanas que se sacaron. */
  onRestore?: (operator: PayRunOperatorView) => void;
}) {
  const [expandedEmployees, setExpandedEmployees] = useState<Set<string>>(
    () => new Set(),
  );
  const [showAllReady, setShowAllReady] = useState(false);
  const visibleAttention =
    filter === "all" || filter === "attention" ? attention : [];
  const filteredReady =
    filter === "all"
      ? ready
      : filter === "arrears"
        ? ready.filter(hasArrearsInCut)
        : [];
  const visibleExcluded =
    filter === "all" || filter === "excluded" ? excluded : [];
  const readyLimit = 5;
  const visibleReady = showAllReady
    ? filteredReady
    : filteredReady.slice(0, readyLimit);
  const remaining = filteredReady.length - visibleReady.length;

  const toggleExpanded = (employeeId: string) => {
    setExpandedEmployees((current) => {
      const next = new Set(current);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  };

  return (
    <section
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      aria-label="Operadores del corte"
      data-testid="pay-run-cut-table"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="h-9 bg-muted text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 text-left font-medium">
                {copy.columns.operator}
              </th>
              <th scope="col" className="px-4 text-left font-medium">
                {copy.columns.outcome}
              </th>
              <th scope="col" className="px-4 text-right font-medium">
                {copy.columns.amount}
              </th>
              <th scope="col" className="px-4 text-right font-medium">
                {copy.columns.action}
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleAttention.length > 0 ? (
              <>
                <GroupHeader
                  label={copy.groups.attention}
                  count={visibleAttention.length}
                  hint={copy.groups.attentionHint}
                />
                {visibleAttention.map((operator) => (
                  <AttentionRow
                    key={operator.employeeId}
                    operator={operator}
                    onOpen={onOpen}
                    onAcknowledge={onAcknowledge}
                    onChangeAmount={onChangeAmount}
                    onRetryAdvances={onRetryAdvances}
                    canSplitAdvance={canSplitAdvance}
                    onAssignTariff={onAssignTariff}
                  />
                ))}
              </>
            ) : null}
            {visibleReady.length > 0 ? (
              <>
                <GroupHeader
                  label={copy.groups.ready}
                  count={filteredReady.length}
                  hint={copy.groups.readyHint}
                />
                {visibleReady.map((operator) => (
                  <CutReadyRows
                    key={operator.employeeId}
                    operator={operator}
                    salaryPeriod={salaryPeriod}
                    expanded={expandedEmployees.has(operator.employeeId)}
                    onToggle={() => toggleExpanded(operator.employeeId)}
                    onOpen={onOpen}
                    onAdjustLine={onAdjustLine}
                  />
                ))}
                {remaining > 0 || showAllReady ? (
                  <tr className="border-t border-border">
                    <td colSpan={4} className="px-4 py-2 text-center">
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => setShowAllReady((current) => !current)}
                      >
                        {showAllReady
                          ? copy.table.hideRemaining
                          : copy.table.remaining(remaining)}
                      </Button>
                    </td>
                  </tr>
                ) : null}
              </>
            ) : null}
            {visibleExcluded.length > 0 ? (
              <>
                <GroupHeader
                  label={copy.groups.excluded}
                  count={visibleExcluded.length}
                  hint={copy.groups.excludedHint}
                />
                {visibleExcluded.map((operator) => (
                  <ExcludedRow
                    key={operator.employeeId}
                    operator={operator}
                    outOfCycleHref={outOfCycleHref}
                    onAssignTariff={onAssignTariff}
                    onOpen={onOpen}
                    onRestore={onRestore}
                  />
                ))}
              </>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GroupHeader({
  label,
  count,
  hint,
}: {
  label: string;
  count: number;
  hint: string;
}) {
  return (
    <tr className="border-t border-border bg-muted/70">
      <th colSpan={4} scope="rowgroup" className="px-4 py-2 text-left text-xs">
        <span className="font-semibold">{`${label} · ${count}`}</span>
        <span className="font-normal text-muted-foreground">{` — ${hint}`}</span>
      </th>
    </tr>
  );
}

function OperatorCell({ operator }: { operator: PayRunOperatorView }) {
  const sublabel = payRunOperatorSublabel(operator);
  return (
    <div className="min-w-0">
      <p className="break-words font-medium">{operator.employeeFullName}</p>
      {sublabel ? (
        <p className="text-xs text-muted-foreground">{sublabel}</p>
      ) : null}
    </div>
  );
}

/** Texto en lugar del monto mientras no se sabe cuánto se descuenta o no se calculó. */
function amountNotice(operator: PayRunOperatorView): string | null {
  if (operator.adjustment?.status === "loading" || operator.advance.kind === "loading") {
    return copy.advance.calculating;
  }
  return isAdjustmentUnresolved(operator) ||
    operator.advance.kind === "unavailable" ||
    isUncalculated(operator)
    ? copy.uncalculated
    : null;
}

/** «A pagar» de la fila: lo que falta crear y, debajo, lo ya creado (ST-2). */
function CutAmount({ operator }: { operator: PayRunOperatorView }) {
  const amounts = payRunOperatorAmounts(operator);
  const notice = amountNotice(operator);
  const created = formatCreatedAmounts(amounts);
  if (!notice && created && amounts.toCreate.count === 0) {
    return (
      <span className="block text-xs text-muted-foreground first-letter:uppercase">{created}</span>
    );
  }
  return (
    <>
      {notice ? (
        <span className="text-sm text-muted-foreground">{notice}</span>
      ) : (
        <span className="font-mono text-sm tabular-nums">
          {formatMxCurrency(amounts.toCreate.total)}
        </span>
      )}
      {created ? <span className="block text-xs text-muted-foreground">{created}</span> : null}
    </>
  );
}

function AttentionOutcome({ operator }: { operator: PayRunOperatorView }) {
  if (operator.adjustment?.status === "error") {
    return (
      <OutcomeNotice
        variant="warning"
        label={copy.adjust.rowFailed}
        detail={copy.adjust.rowFailedHint}
      />
    );
  }
  if (operator.pendingReasons.length === 0) {
    if (operator.advance.kind === "loading") {
      return (
        <span className="text-xs text-muted-foreground">
          {copy.advance.calculatingNotice}
        </span>
      );
    }
    if (operator.advance.kind === "unavailable") {
      return (
        <OutcomeNotice
          variant="warning"
          label={copy.advance.unavailable}
          detail={copy.advance.unavailableHint}
        />
      );
    }
  }
  return (
    <OutcomeNotice
      variant={
        operator.pendingReasons.includes("no_payable_template")
          ? "destructive"
          : "warning"
      }
      label={payRunReasonLabel(operator)}
      detail={payRunReasonExplanation(operator)}
    />
  );
}

function OutcomeNotice({
  variant,
  label,
  detail,
}: {
  variant: "destructive" | "warning" | "neutral";
  label: string;
  detail?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant={variant} tone="soft">
        {label}
      </Badge>
      {detail ? (
        <span className="text-xs text-muted-foreground">{detail}</span>
      ) : null}
    </div>
  );
}

type AttentionRowProps = {
  operator: PayRunOperatorView;
  onOpen: (operator: PayRunOperatorView) => void;
  onAcknowledge: (operator: PayRunOperatorView) => void;
  onChangeAmount: (operator: PayRunOperatorView) => void;
  onRetryAdvances: () => void;
  canSplitAdvance: boolean;
  onAssignTariff: (operator: PayRunOperatorView) => void;
};

/** Una sola acción por fila: primero los avisos y, sin avisos, el anticipo. */
function attentionAction({
  operator,
  onOpen,
  onAcknowledge,
  onChangeAmount,
  onRetryAdvances,
  canSplitAdvance,
  onAssignTariff,
}: AttentionRowProps): {
  label: string;
  onClick: () => void;
  outline?: boolean;
} | null {
  const { advance, pendingReasons } = operator;
  const review = { label: copy.table.review, onClick: () => onOpen(operator) };

  if (operator.adjustment?.status === "error") {
    return { label: copy.adjust.retry, onClick: onRetryAdvances };
  }

  if (pendingReasons.includes("no_payable_template")) {
    return {
      label: copy.table.assignTariff,
      onClick: () => onAssignTariff(operator),
      outline: true,
    };
  }
  if (pendingReasons.includes("open_advance")) {
    return {
      label: copy.table.changeAmount,
      onClick: () => onChangeAmount(operator),
    };
  }
  if (pendingReasons.length > 0) {
    if (pendingReasons.length > 1 || pendingAckCodes(operator).length === 0) {
      return review;
    }
    return {
      label: pendingReasons.includes("missing_ack_zero_km")
        ? copy.table.confirmKm
        : copy.table.confirm,
      onClick: () => onAcknowledge(operator),
    };
  }
  if (advance.kind === "loading") return null;
  if (advance.kind === "unavailable") {
    return { label: copy.advance.retry, onClick: onRetryAdvances };
  }
  if (advance.kind === "exceeds" && canSplitAdvance) {
    return {
      label: copy.advance.split,
      onClick: () => onChangeAmount(operator),
    };
  }
  return review;
}

function AttentionRow(props: AttentionRowProps) {
  const { operator } = props;
  const action = attentionAction(props);

  return (
    <tr
      className="h-12 border-t border-border hover:bg-muted/30"
      data-testid="pay-run-attention-row"
    >
      <td className="px-4 py-2">
        {/* Con atrasos, sus semanas se ajustan o se sacan desde el panel. */}
        {canAdjustOperator(operator) ? (
          <button
            type="button"
            className="min-w-0 text-left hover:underline"
            onClick={() => props.onOpen(operator)}
          >
            <OperatorCell operator={operator} />
          </button>
        ) : (
          <OperatorCell operator={operator} />
        )}
      </td>
      <td className="px-4 py-2">
        <AttentionOutcome operator={operator} />
      </td>
      <td className="px-4 py-2 text-right">
        <CutAmount operator={operator} />
      </td>
      <td className="px-4 py-2 text-right">
        {action ? (
          <Button
            type="button"
            variant={action.outline ? "outline" : "ghost"}
            size="sm"
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}

function ReadyOutcome({
  operator,
  salaryPeriod,
  periodName,
}: {
  operator: PayRunOperatorView;
  salaryPeriod: PayRunPeriod;
  periodName: string;
}) {
  const { advance } = operator;
  const leavesZero =
    advance.kind === "fits" && advance.leavesZero
      ? copy.advance.leavesZero(advancePeriodLabel(advance))
      : null;
  const olderPeriods = hasOlderPeriods(operator) ? copy.olderPeriods : null;
  const counts = countAdjustments(operator.adjustment?.lines ?? []);
  const adjusted = operator.adjustment
    ? copy.adjust.counts(counts.adjusted, counts.removed)
    : null;
  const joined = (...parts: Array<string | null>) =>
    parts.filter(Boolean).join(" · ") || undefined;

  if (operator.adjustment?.status === "loading") {
    return (
      <span className="block text-xs text-muted-foreground">{copy.adjust.rowCalculating}</span>
    );
  }
  if (operator.arrearsPeriods > 0) {
    const payments = copy.table.paymentPerPeriod(operator.lines.length, periodName);
    const detail =
      advance.kind === "fits"
        ? copy.advance.inPayments(payments, formatMxCurrency(advance.amount))
        : advance.kind === "loading"
          ? copy.advance.calculatingNotice
          : payments;
    return (
      <OutcomeNotice
        variant="warning"
        label={formatArrears(salaryPeriod, operator.arrearsPeriods)}
        detail={joined(detail, adjusted, leavesZero, olderPeriods)}
      />
    );
  }
  if (advance.kind === "fits") {
    return (
      <OutcomeNotice
        variant="neutral"
        label={copy.advanceDeducted(formatMxCurrency(advance.amount))}
        detail={joined(adjusted, leavesZero, olderPeriods)}
      />
    );
  }
  const status =
    advance.kind === "loading"
      ? copy.advance.calculatingNotice
      : operator.paymentMethod === "cash"
        ? copy.table.noClabe
        : adjusted || olderPeriods
          ? null
          : copy.table.noWarnings;
  return (
    <span className="block text-xs text-muted-foreground first-letter:uppercase">
      {joined(status, adjusted, olderPeriods)}
    </span>
  );
}

function CutReadyRows({
  operator,
  salaryPeriod,
  expanded,
  onToggle,
  onOpen,
  onAdjustLine,
}: {
  operator: PayRunOperatorView;
  salaryPeriod: PayRunPeriod;
  expanded: boolean;
  onToggle: () => void;
  onOpen: (operator: PayRunOperatorView) => void;
  onAdjustLine?: (operator: PayRunOperatorView, line: PayRunLine) => void;
}) {
  const weeks = operatorWeeks(operator);
  const multi = weeks.length > 1;
  const canAdjust = onAdjustLine !== undefined && canAdjustOperator(operator);
  const adjustAction = (line: PayRunLine) =>
    canAdjust && isAdjustableLine(line) ? (
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto px-3 py-0"
        aria-label={copy.adjust.actionSr(
          formatPeriodShort(line.periodStart, line.periodEnd),
          operator.employeeFullName,
        )}
        onClick={() => onAdjustLine(operator, line)}
      >
        {copy.adjust.action}
      </Button>
    ) : (
      "—"
    );
  const periodName =
    salaryPeriod === "weekly"
      ? "semana"
      : salaryPeriod === "biweekly"
        ? "quincena"
        : "mes";
  return (
    <>
      <tr
        className="h-12 border-t border-border hover:bg-muted/30"
        data-testid="pay-run-ready-row"
      >
        <td className="px-4 py-2">
          <div className="flex items-start gap-1">
            {multi ? (
              <button
                type="button"
                className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${expanded ? "Ocultar" : "Mostrar"} periodos de ${operator.employeeFullName}`}
                aria-expanded={expanded}
                onClick={onToggle}
              >
                {expanded ? (
                  <ChevronDown aria-hidden className="h-4 w-4" />
                ) : (
                  <ChevronRight aria-hidden className="h-4 w-4" />
                )}
              </button>
            ) : (
              <span aria-hidden className="w-7" />
            )}
            <button
              type="button"
              className="min-w-0 text-left hover:underline"
              onClick={() => onOpen(operator)}
            >
              <OperatorCell operator={operator} />
            </button>
          </div>
        </td>
        <td className="px-4 py-2">
          <ReadyOutcome
            operator={operator}
            salaryPeriod={salaryPeriod}
            periodName={periodName}
          />
          {multi || !weeks[0] ? null : <PayRunCredits line={weeks[0]} />}
        </td>
        <td className="px-4 py-2 text-right">
          <CutAmount operator={operator} />
        </td>
        <td className="px-4 py-2 text-right text-muted-foreground">
          {multi || !weeks[0] ? "—" : adjustAction(weeks[0])}
        </td>
      </tr>
      {multi && expanded
        ? weeks.map((line) => {
            const adjustment = adjustmentOfLine(operator, line);
            return (
              <tr
                key={`${operator.employeeId}-${line.periodStart}-${line.periodEnd}`}
                className="h-9 border-t border-border/70 bg-muted/30 text-xs text-muted-foreground"
                data-testid="pay-run-period-row"
              >
                <td className="whitespace-nowrap px-4 py-2 pl-12">
                  {formatPeriodShort(line.periodStart, line.periodEnd)}
                </td>
                <td className="px-4 py-2">
                  {adjustment?.exclude ? (
                    copy.adjust.removed
                  ) : (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {`${copy.panel.trips(line.tripIds.length)} · ${line.isArrears ? "atrasado" : "actual"}`}
                      {adjustment ? (
                        <Badge variant="info" tone="soft">
                          {copy.adjust.adjustedBadge}
                        </Badge>
                      ) : null}
                      <PayRunCredits line={line} />
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {adjustment?.exclude
                    ? "—"
                    : operator.adjustment?.status === "loading" ||
                        (operator.advance.kind === "loading" &&
                          line === pickAdvanceTargetLine(operator.lines))
                      ? copy.advance.calculating
                      : line.estimatedNet === null
                        ? copy.uncalculated
                        : formatMxCurrency(line.estimatedNet)}
                </td>
                <td className="px-4 py-2 text-right">{adjustAction(line)}</td>
              </tr>
            );
          })
        : null}
    </>
  );
}

function ExcludedRow({
  operator,
  outOfCycleHref,
  onAssignTariff,
  onOpen,
  onRestore,
}: {
  operator: PayRunOperatorView;
  outOfCycleHref: string;
  onAssignTariff: (operator: PayRunOperatorView) => void;
  onOpen: (operator: PayRunOperatorView) => void;
  onRestore?: (operator: PayRunOperatorView) => void;
}) {
  if (operator.adjustment?.status === "removed") {
    return (
      <tr className="h-12 border-t border-border" data-testid="pay-run-excluded-row">
        <td className="px-4 py-2">
          <button
            type="button"
            className="min-w-0 text-left hover:underline"
            onClick={() => onOpen(operator)}
          >
            <OperatorCell operator={operator} />
          </button>
        </td>
        <td className="px-4 py-2 text-xs text-muted-foreground">{copy.adjust.allRemoved}</td>
        <td className="px-4 py-2 text-right text-muted-foreground">—</td>
        <td className="px-4 py-2 text-right">
          {onRestore ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onRestore(operator)}>
              {copy.adjust.restore}
            </Button>
          ) : (
            "—"
          )}
        </td>
      </tr>
    );
  }
  const noTariff = operator.pendingReasons.includes("no_payable_template");
  return (
    <tr className="h-12 border-t border-border" data-testid="pay-run-excluded-row">
      <td className="px-4 py-2">
        <OperatorCell operator={operator} />
      </td>
      <td className="px-4 py-2 text-xs text-muted-foreground">
        {payRunReasonSentence(operator)}
      </td>
      <td className="px-4 py-2 text-right text-muted-foreground">—</td>
      <td className="px-4 py-2 text-right">
        {noTariff ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAssignTariff(operator)}
          >
            {copy.table.assignTariff}
          </Button>
        ) : (
          <Button asChild variant="link" size="sm">
            <Link to={outOfCycleHref}>{copy.table.outOfCycle}</Link>
          </Button>
        )}
      </td>
    </tr>
  );
}
