import { Fragment, useState, type ReactNode, type Ref } from "react";
import { Banknote, Landmark } from "lucide-react";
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
  return (
    <section
      className="flex flex-col gap-6 rounded-lg border border-border bg-card p-6 lg:flex-row lg:items-center"
      aria-label={payRunTitle(run.salaryPeriod)}
    >
      <div className="flex flex-col gap-2">
        <h2 className="sr-only">{payRunTitle(run.salaryPeriod)}</h2>
        <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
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
      </div>
      <dl className="flex flex-wrap gap-8 lg:ml-auto lg:justify-end">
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
            {uncalculatedCount > 0 ? copy.summary.uncalculated(uncalculatedCount) : " "}
          </span>
        </SummaryCell>
      </dl>
    </section>
  );
}

function SummaryCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 lg:text-right">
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
              className="truncate text-left text-sm font-medium hover:underline"
              onClick={() => onOpen(operator, "view")}
            >
              {operator.employeeFullName}
            </button>
            <span className="hidden items-start gap-2 text-sm md:flex">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
              {attentionSentence(operator)}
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

function attentionSentence(operator: PayRunOperator): string {
  const reasons = new Set(blockingReasons(operator));
  for (const line of operator.lines) {
    const warning = line.warnings.find((w) => reasons.has(w.code));
    if (warning) return warning.message;
  }
  return operator.warnings[0]?.message ?? "";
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
        <table className="w-full border-t border-border text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr className="h-9">
              <th scope="col" className="px-4 text-left font-normal">{copy.columns.operator}</th>
              <th scope="col" className="px-4 text-left font-normal">{periodsLabel}</th>
              <th scope="col" className="hidden px-4 text-left font-normal md:table-cell">{copy.columns.method}</th>
              <th scope="col" className="px-4 text-right font-normal">{copy.columns.amount}</th>
            </tr>
          </thead>
          <tbody>
            {operators.map((operator) => (
              <ReadyRows key={operator.employeeId} operator={operator} salaryPeriod={salaryPeriod} onOpen={onOpen} />
            ))}
          </tbody>
          <tfoot>
            <tr className="h-11 border-t border-border font-semibold">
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
  onOpen,
}: {
  operator: PayRunOperator;
  salaryPeriod: PayRunPeriod;
  onOpen: (operator: PayRunOperator) => void;
}) {
  const multi = operator.lines.length > 1;
  const single = operator.lines[0];
  return (
    <>
      <tr className="h-11 border-t border-border hover:bg-muted/50">
        <td className="px-4">
          <button
            type="button"
            className="text-left font-medium hover:underline"
            onClick={() => onOpen(operator)}
          >
            {operator.employeeFullName}
          </button>
        </td>
        <td className="px-4">
          {operator.arrearsPeriods > 0 ? (
            <Badge variant="warning" tone="soft">
              {formatArrears(salaryPeriod, operator.arrearsPeriods)}
            </Badge>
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
        <td className="px-4 text-right font-mono tabular-nums">{formatMxCurrency(operator.estimatedNet)}</td>
      </tr>
      {multi
        ? operator.lines.map((line) => (
            <tr key={line.periodStart} className="h-9 border-t border-border/60 bg-muted/30 text-muted-foreground">
              <td className="py-0 pl-10 pr-4" colSpan={3}>
                {formatPeriodShort(line.periodStart, line.periodEnd)}
              </td>
              <td className="px-4 text-right font-mono text-xs tabular-nums">
                {line.estimatedNet === null ? (
                  <span className="font-sans">{copy.uncalculated}</span>
                ) : (
                  formatMxCurrency(line.estimatedNet)
                )}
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
            {first.employeeFullName} · {excludedReason(first)}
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
              <span className="text-muted-foreground">{excludedReason(operator)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function excludedReason(operator: PayRunOperator): string {
  return (
    operator.warnings[0]?.message ??
    operator.lines.flatMap((line) => line.warnings)[0]?.message ??
    ""
  );
}
