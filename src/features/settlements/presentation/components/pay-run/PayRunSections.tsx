import { Fragment, useState, type ReactNode, type Ref } from "react";
import { Banknote, ChevronDown, ChevronRight, Landmark } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PayRunDetail, PayRunOperator, PayRunPeriod } from "../../../domain/payRun";
import { ackCodesToConfirm, blockingReasons } from "../../../domain/payRunGroups";
import { payRunCopy } from "../../copy/payRunCopy";
import {
  formatArrears,
  formatDaysToPay,
  formatPayDay,
  formatPeriodCount,
  formatPeriodShort,
  payRunTitle,
} from "../../utils/payRunFormat";
import type { PayRunStep } from "../../utils/payRunPrimaryAction";
import { payRunReasonSentence } from "../../utils/payRunReasons";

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
  const periodsLabel = salaryPeriod === "weekly" ? copy.columns.periods : "Periodos";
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
