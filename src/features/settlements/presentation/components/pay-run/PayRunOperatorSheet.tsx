import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Separator } from "@shared/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import type { PayRunLine, PayRunPeriod } from "../../../domain/payRun";
import {
  adjustmentOfLine,
  canAdjustOperator,
  isAdjustableLine,
  operatorWeeks,
} from "../../../domain/payRunAdjustments";
import {
  pickAdvanceTargetLine,
  type PayRunAdvanceDeduction,
} from "../../../domain/payRunAdvances";
import {
  isAdjustmentUnresolved,
  isUncalculated,
  payRunLineTrips,
  payRunOperatorAmounts,
  pendingAckCodes,
  type PayRunOperatorView,
} from "../../../domain/payRunGroups";
import { settlementDetailPath, settlementsWorkbenchBucketPath } from "../../../application/settlementsRoutes";
import { hirePeriodCopy } from "../../copy/hirePeriodCopy";
import { payRunCopy } from "../../copy/payRunCopy";
import { hireMessages } from "../../utils/hirePeriod";
import {
  formatArrears,
  formatCreatedAmounts,
  formatDayShort,
  formatPeriodShort,
} from "../../utils/payRunFormat";
import { PayRunChangeTariff } from "./PayRunChangeTariff";
import { PayRunCredits } from "./PayRunCredits";
import { TariffTimelineBar } from "@features/compensation/presentation/components/tariff-change/TariffTimelineBar";
import { advancePeriodLabel, payRunReasonSentences } from "../../utils/payRunReasons";

const copy = payRunCopy.panel;

/** Problemas que se arreglan en el panel con «Cambiar de tarifa». */
const TARIFF_REASONS = new Set(["no_payable_template"]);

/**
 * Panel lateral de la corrida (C, D10): por qué este monto, semanas, tarifa y, si hay
 * problema, su arreglo en el mismo panel.
 */
export function PayRunOperatorSheet({
  operator,
  salaryPeriod,
  acknowledged,
  onOpenChange,
  onAcknowledge,
  onResolved,
  canSplitAdvance,
  onRepartirAdvance,
  onRetryAdvances,
  onAdjustLine,
}: {
  operator: PayRunOperatorView | null;
  salaryPeriod: PayRunPeriod;
  acknowledged: boolean;
  onOpenChange: (open: boolean) => void;
  onAcknowledge: (operator: PayRunOperatorView) => void;
  onResolved: () => void;
  canSplitAdvance: boolean;
  onRepartirAdvance: (advance: PayRunAdvanceDeduction) => void;
  onRetryAdvances: () => void;
  /** Sin permiso de crear pagos no se ofrece. */
  onAdjustLine?: (operator: PayRunOperatorView, line: PayRunLine) => void;
}) {
  return (
    <Sheet open={operator !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-testid="pay-run-operator-sheet">
        {operator ? (
          <OperatorPanelBody
            key={operator.employeeId}
            operator={operator}
            salaryPeriod={salaryPeriod}
            acknowledged={acknowledged}
            onAcknowledge={onAcknowledge}
            onResolved={onResolved}
            canSplitAdvance={canSplitAdvance}
            onRepartirAdvance={onRepartirAdvance}
            onRetryAdvances={onRetryAdvances}
            onAdjustLine={onAdjustLine}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function OperatorPanelBody({
  operator,
  salaryPeriod,
  acknowledged,
  onAcknowledge,
  onResolved,
  canSplitAdvance,
  onRepartirAdvance,
  onRetryAdvances,
  onAdjustLine,
}: {
  operator: PayRunOperatorView;
  salaryPeriod: PayRunPeriod;
  acknowledged: boolean;
  onAcknowledge: (operator: PayRunOperatorView) => void;
  onResolved: () => void;
  canSplitAdvance: boolean;
  onRepartirAdvance: (advance: PayRunAdvanceDeduction) => void;
  onRetryAdvances: () => void;
  onAdjustLine?: (operator: PayRunOperatorView, line: PayRunLine) => void;
}) {
  const [changingTariff, setChangingTariff] = useState(false);
  const lines = operator.lines;
  const weeks = operatorWeeks(operator);
  const canAdjust = onAdjustLine !== undefined && canAdjustOperator(operator);
  const hasHireReason = weeks.some((line) => hireMessages(line).length > 0);
  const adjustmentStatus = operator.adjustment?.status;
  const rangeStart = weeks[0]?.periodStart ?? "";
  const rangeEnd = weeks[weeks.length - 1]?.periodEnd ?? rangeStart;
  const assignments = useTemplateAssignments({ employeeId: operator.employeeId, pageSize: 50 });

  const { advance, pendingReasons } = operator;
  const ackPending = pendingAckCodes(operator).length > 0;
  const needsTariff = pendingReasons.some((code) => TARIFF_REASONS.has(code));
  const needsOther = pendingReasons.length > pendingAckCodes(operator).length && !needsTariff;
  const problemMessages = payRunReasonSentences(operator);
  const advanceBlocks = advance.kind === "exceeds" || advance.kind === "unavailable";
  const deduction =
    (advance.kind === "fits" || advance.kind === "exceeds") && !isAdjustmentUnresolved(operator)
      ? advance
      : null;
  const notDeducted =
    advance.kind === "none" &&
    (advance.reason === "target_exists" || advance.reason === "no_capacity");
  const targetLine = pickAdvanceTargetLine(lines);
  const firstSettlement = lines.find((line) => line.settlementId)?.settlementId ?? null;
  // Sin saber el descuento no hay monto que mostrar (D6).
  const withoutAmount =
    advance.kind === "loading" || adjustmentStatus === "loading"
      ? payRunCopy.advance.calculating
      : advance.kind === "unavailable" ||
          adjustmentStatus === "error" ||
          isUncalculated(operator)
        ? payRunCopy.uncalculated
        : null;
  // Lo que falta crear; lo que ya tiene folio va aparte (ST-2).
  const amounts = payRunOperatorAmounts(operator);
  const created = formatCreatedAmounts(amounts);
  const onlyCreated = created !== null && amounts.toCreate.count === 0;
  const lineWithoutAmount = (line: PayRunLine) =>
    isAdjustmentUnresolved(operator) ||
    (line === targetLine && (advance.kind === "loading" || advance.kind === "unavailable"))
      ? withoutAmount
      : line.estimatedNet === null
        ? payRunCopy.uncalculated
        : null;

  return (
    <div className="space-y-5">
      <SheetHeader className="space-y-1 text-left">
        <div className="flex items-start justify-between gap-3">
          <SheetTitle>{operator.employeeFullName}</SheetTitle>
          {operator.arrearsPeriods > 0 ? (
            <Badge variant="warning" tone="soft">
              {formatArrears(salaryPeriod, operator.arrearsPeriods)}
            </Badge>
          ) : null}
        </div>
        <SheetDescription>{payRunCopy.method[operator.paymentMethod]}</SheetDescription>
        <p className="font-mono text-2xl font-semibold tabular-nums">
          {withoutAmount ? (
            <span className="font-sans text-base font-normal text-muted-foreground">
              {withoutAmount}
            </span>
          ) : onlyCreated ? (
            <span className="block font-sans text-base font-normal text-muted-foreground first-letter:uppercase">
              {created}
            </span>
          ) : (
            formatMxCurrency(amounts.toCreate.total)
          )}
        </p>
        {created && (withoutAmount || !onlyCreated) ? (
          <p className="text-xs text-muted-foreground">{created}</p>
        ) : null}
      </SheetHeader>

      {adjustmentStatus === "error" ? (
        <section className="space-y-2" aria-label={payRunCopy.adjust.rowFailed}>
          <ul>
            <ProblemItem>
              {`${payRunCopy.adjust.previewFailed}: ${payRunCopy.adjust.rowFailedHint}.`}
            </ProblemItem>
          </ul>
          <Button type="button" variant="outline" size="sm" onClick={onRetryAdvances}>
            {payRunCopy.adjust.retry}
          </Button>
        </section>
      ) : adjustmentStatus === "removed" ? (
        <p className="text-sm text-muted-foreground">{payRunCopy.adjust.allRemoved}.</p>
      ) : null}
      {operator.group === "attention" && (problemMessages.length > 0 || advanceBlocks) ? (
        <section className="space-y-3" aria-label={copy.problem}>
          <p className="text-sm font-semibold">{copy.problem}</p>
          {problemMessages.length > 0 ? (
            <ul className="space-y-1.5">
              {problemMessages.map((message) => (
                <ProblemItem key={message}>{message}</ProblemItem>
              ))}
            </ul>
          ) : null}
          {ackPending ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{copy.confirmTripsHint}</p>
              <Button variant="outline" size="sm" onClick={() => onAcknowledge(operator)}>
                {copy.confirmTrips}
              </Button>
            </div>
          ) : null}
          {needsTariff ? (
            changingTariff ? (
              <PayRunChangeTariff
                employeeId={operator.employeeId}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                onCancel={() => setChangingTariff(false)}
                onDone={() => {
                  setChangingTariff(false);
                  onResolved();
                }}
              />
            ) : (
              <Button variant="outline" size="sm" onClick={() => setChangingTariff(true)}>
                {copy.changeTariff}
              </Button>
            )
          ) : null}
          {needsOther ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link
                  to={settlementsWorkbenchBucketPath("pending", { employeeId: operator.employeeId })}
                >
                  {copy.seePayments}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to={`/employees/${operator.employeeId}`}>{copy.seeEmployee}</Link>
              </Button>
            </div>
          ) : null}
          {advance.kind === "exceeds" ? (
            <div className="space-y-2">
              {acknowledged && pendingReasons.length === 0 ? (
                <p className="text-sm text-success">{copy.confirmedNeedsSplit}</p>
              ) : null}
              <ul>
                <ProblemItem>
                  {[
                    copy.advanceExceeds(
                      formatMxCurrency(advance.amount),
                      advancePeriodLabel(advance),
                      formatMxCurrency(advance.capacity),
                    ),
                    ...advanceNotes(advance),
                  ].join(" ")}
                </ProblemItem>
              </ul>
              {canSplitAdvance ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onRepartirAdvance(advance)}
                >
                  {payRunCopy.advance.split}
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">{copy.advanceAskSplit}</p>
              )}
            </div>
          ) : null}
          {advance.kind === "unavailable" ? (
            <div className="space-y-2">
              <ul>
                <ProblemItem>{copy.advanceUnavailable}</ProblemItem>
              </ul>
              <Button type="button" variant="outline" size="sm" onClick={onRetryAdvances}>
                {payRunCopy.advance.retry}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      {operator.group === "ready" && acknowledged ? (
        <p className="text-sm text-success">{copy.confirmed}</p>
      ) : null}

      <Separator />

      <section className="space-y-2" aria-label={copy.periodsPaid[salaryPeriod]}>
        <p className="text-sm font-semibold">{copy.whyAmount}</p>
        <ul className="divide-y divide-border text-sm">
          {weeks.map((line) => (
            <li key={line.periodStart} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                {formatPeriodShort(line.periodStart, line.periodEnd)}
                <LineTrips line={line} />
                {hireMessages(line).map((message) => (
                  <p key={message} className="text-xs text-muted-foreground">
                    {message}
                  </p>
                ))}
                <PayRunCredits line={line} />
                <LineAdjustment operator={operator} line={line} />
                {canAdjust && isAdjustableLine(line) ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="block h-auto px-0 py-0.5"
                    aria-label={payRunCopy.adjust.actionSr(
                      formatPeriodShort(line.periodStart, line.periodEnd),
                      operator.employeeFullName,
                    )}
                    onClick={() => onAdjustLine(operator, line)}
                  >
                    {payRunCopy.adjust.action}
                  </Button>
                ) : null}
              </div>
              {adjustmentOfLine(operator, line)?.exclude ? (
                <span className="text-muted-foreground">—</span>
              ) : lineWithoutAmount(line) ? (
                <span className="text-muted-foreground">{lineWithoutAmount(line)}</span>
              ) : (
                <span className="shrink-0 text-right">
                  <span className="block font-mono tabular-nums">
                    {formatMxCurrency(line.estimatedNet ?? 0)}
                  </span>
                  {deduction?.kind === "fits" && line === targetLine ? (
                    <span className="block text-xs text-muted-foreground">
                      {copy.advanceLine(formatMxCurrency(deduction.amount))}
                    </span>
                  ) : null}
                </span>
              )}
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 py-2 font-semibold">
            <span>{copy.toPay}</span>
            {withoutAmount ? (
              <span className="font-normal text-muted-foreground">{withoutAmount}</span>
            ) : (
              <span className="font-mono tabular-nums">{formatMxCurrency(amounts.toCreate.total)}</span>
            )}
          </li>
        </ul>
        {hasHireReason ? (
          <p className="text-xs text-muted-foreground">
            {hirePeriodCopy.fixDate}{" "}
            <Link
              to={`/employees/${operator.employeeId}`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {copy.seeEmployee}
            </Link>
          </p>
        ) : null}
        {deduction?.kind === "fits" ? (
          <div className="mt-2 flex items-start justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {[
                copy.advanceDeducted(
                  formatMxCurrency(deduction.amount),
                  deduction.advance.folio,
                  advancePeriodLabel(deduction),
                ),
                ...advanceNotes(deduction),
              ].join(" ")}
            </p>
            {canSplitAdvance ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => onRepartirAdvance(deduction)}
              >
                {payRunCopy.advance.split}
              </Button>
            ) : null}
          </div>
        ) : null}
        {notDeducted ? (
          <p className="mt-2 text-xs text-muted-foreground">{copy.advanceNotDeducted}</p>
        ) : null}
      </section>

      <Separator />

      <section className="space-y-2" aria-label={copy.tariff}>
        <p className="text-sm font-semibold">{copy.tariff}</p>
        {rangeStart ? (
          <TariffTimelineBar
            items={(assignments.data?.data ?? [])
              .filter((assignment) => assignment.isActive)
              .map((assignment) => ({
                key: assignment.id,
                label: assignment.effectiveTo
                  ? `${assignment.templateName ?? "Tarifa"} · ${copy.tariffUntil(formatDayShort(assignment.effectiveTo))}`
                  : `${assignment.templateName ?? "Tarifa"} · ${copy.tariffFrom(formatDayShort(assignment.effectiveFrom))}`,
                from: assignment.effectiveFrom,
                to: assignment.effectiveTo ?? null,
                emphasis: !assignment.effectiveTo || assignment.effectiveTo >= rangeEnd,
              }))}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            emptyLabel={copy.noTariff}
          />
        ) : null}
      </section>

      {firstSettlement ? (
        <Button asChild variant="outline" size="sm">
          <Link to={settlementDetailPath(firstSettlement)}>{copy.seeDetail}</Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Lo escrito a mano en la semana, tal como se capturó, o que está fuera del corte. */
function LineAdjustment({
  operator,
  line,
}: {
  operator: PayRunOperatorView;
  line: PayRunLine;
}) {
  const adjustment = adjustmentOfLine(operator, line);
  if (!adjustment) return null;
  if (adjustment.exclude) {
    return <p className="text-xs text-muted-foreground">{payRunCopy.adjust.removed}</p>;
  }
  return (
    <ul className="text-xs text-muted-foreground">
      {(adjustment.customItems ?? []).map((item, index) => (
        <li key={index} className="break-words">
          {item.description}{" "}
          <span className="whitespace-nowrap font-mono tabular-nums">
            {`${item.isDeduction ? "−" : "+"}${formatMxCurrency(item.amount)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ProblemItem({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2 text-sm">
      <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
      <span>{children}</span>
    </li>
  );
}

/** Lo que completa la frase del descuento: pago en cero, tope y otros anticipos. */
function advanceNotes(advance: PayRunAdvanceDeduction): string[] {
  return [
    ...(advance.leavesZero ? [copy.advanceLeavesZero] : []),
    ...(advance.cappedByPlan
      ? [copy.advanceCapped(formatMxCurrency(advance.freeBalance))]
      : []),
    ...(advance.others.count > 0
      ? [copy.advanceOthers(advance.others.count, formatMxCurrency(advance.others.total))]
      : []),
  ];
}

function LineTrips({ line }: { line: PayRunLine }) {
  const trips = payRunLineTrips(line);
  return trips ? <span className="text-muted-foreground"> · {copy.trips(trips)}</span> : null;
}
