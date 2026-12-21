import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { cn } from "@shared/lib/utils/cn";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useCancelScheduledAssignment,
  useRescheduleAssignment,
} from "../../../application/hooks";
import type { AssignmentPayRhythm } from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { formatTariffDay, shiftTariffDay } from "../../utils/tariffDates";
import {
  nextPeriodStartAfter,
  periodContainingDate,
} from "../../utils/tariffChangePlan";
import { TariffTimelineBar } from "./TariffTimelineBar";

const copy = tariffCopy.scheduled;

export interface ScheduledChangeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeName: string;
  /** Asignación programada (C2/C3). */
  scheduled: {
    assignmentId: string;
    templateName: string;
    templateVersion: number;
    effectiveFrom: string;
  } | null;
  /** Tarifa en uso hoy (puede ser null si solo hay programada). */
  current: {
    templateName: string;
    templateVersion: number;
    effectiveFrom: string;
  } | null;
  payRhythm: AssignmentPayRhythm | null;
  onDone?: () => void;
}

type StartChoice = "keep" | "next" | "other";

function asRhythm(raw: string | null | undefined): AssignmentPayRhythm | null {
  if (raw === "weekly" || raw === "biweekly" || raw === "monthly") return raw;
  return null;
}

function OptRow({
  active,
  onClick,
  title,
  subtitle,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "grid grid-cols-[18px_1fr] gap-2.5 rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
        active
          ? "border-primary bg-primary/5"
          : "border-border hover:bg-muted/50",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 h-[18px] w-[18px] rounded-full border",
          active ? "border-primary border-[5px]" : "border-muted-foreground/40",
        )}
      />
      <span>
        <span className="block font-medium">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block text-xs text-muted-foreground">{subtitle}</span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * Sheet F3: mover (C2, solo inicios de periodo) o cancelar (C3, nunca DELETE).
 */
export function ScheduledChangeSheet({
  open,
  onOpenChange,
  employeeName,
  scheduled,
  current,
  payRhythm: payRhythmProp,
  onDone,
}: ScheduledChangeSheetProps) {
  const { toast } = useToast();
  const reschedule = useRescheduleAssignment();
  const cancelScheduled = useCancelScheduledAssignment();
  const payRhythm = payRhythmProp ?? asRhythm(null);
  const today = getTodayString();

  const [choice, setChoice] = useState<StartChoice>("keep");
  const [otherDate, setOtherDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setChoice("keep");
    setOtherDate("");
    setFormError(null);
  }, [open, scheduled?.assignmentId]);

  const currentFrom = scheduled?.effectiveFrom ?? "";
  const nextStart = useMemo(() => {
    if (!currentFrom || !payRhythm) return null;
    return nextPeriodStartAfter(currentFrom, payRhythm);
  }, [currentFrom, payRhythm]);

  const keepPeriod = useMemo(
    () => (currentFrom && payRhythm ? periodContainingDate(currentFrom, payRhythm) : null),
    [currentFrom, payRhythm],
  );
  const nextPeriod = useMemo(
    () => (nextStart && payRhythm ? periodContainingDate(nextStart, payRhythm) : null),
    [nextStart, payRhythm],
  );

  const resolvedDate = useMemo(() => {
    if (choice === "keep") return currentFrom;
    if (choice === "next") return nextStart ?? currentFrom;
    if (!otherDate) return "";
    if (!payRhythm) return otherDate;
    const period = periodContainingDate(otherDate, payRhythm);
    return period?.start ?? otherDate;
  }, [choice, currentFrom, nextStart, otherDate, payRhythm]);

  const resolvedPeriod = useMemo(
    () =>
      resolvedDate && payRhythm
        ? periodContainingDate(resolvedDate, payRhythm)
        : null,
    [resolvedDate, payRhythm],
  );

  const currentLabel = current
    ? tariffCopy.change.version(current.templateName, current.templateVersion)
    : null;
  const currentShort = current
    ? tariffCopy.change.versionShort(current.templateName, current.templateVersion)
    : "—";
  const scheduledLabel = scheduled
    ? tariffCopy.change.version(scheduled.templateName, scheduled.templateVersion)
    : "";
  const scheduledShort = scheduled
    ? tariffCopy.change.versionShort(scheduled.templateName, scheduled.templateVersion)
    : "";

  const previousEnds = resolvedDate ? shiftTariffDay(resolvedDate, -1) : null;
  const periodKindLabel = payRhythm ? copy.periodKind[payRhythm] : copy.periodKind.weekly;

  const timelineRangeStart = current?.effectiveFrom ?? shiftTariffDay(today, -28);
  const timelineRangeEnd = shiftTariffDay(resolvedDate || currentFrom || today, 45);

  const busy = reschedule.isPending || cancelScheduled.isPending;
  const dateChanged = Boolean(resolvedDate && scheduled && resolvedDate !== scheduled.effectiveFrom);

  const handleSave = async () => {
    if (!scheduled) return;
    if (!resolvedDate) {
      setFormError("Elige un inicio de periodo.");
      return;
    }
    if (payRhythm) {
      const period = periodContainingDate(resolvedDate, payRhythm);
      if (!period || period.start !== resolvedDate) {
        setFormError(`La fecha debe ser un inicio de ${periodKindLabel}.`);
        return;
      }
    }
    setFormError(null);
    try {
      await reschedule.mutateAsync({
        id: scheduled.assignmentId,
        effectiveFrom: resolvedDate,
      });
      toast({ title: copy.saved, variant: "success" });
      onOpenChange(false);
      onDone?.();
    } catch (error) {
      setFormError(getErrorMessage(error) || copy.failed);
    }
  };

  const handleCancel = async () => {
    if (!scheduled) return;
    setFormError(null);
    try {
      await cancelScheduled.mutateAsync({ id: scheduled.assignmentId });
      toast({ title: copy.cancelled, variant: "success" });
      onOpenChange(false);
      onDone?.();
    } catch (error) {
      setFormError(getErrorMessage(error) || copy.cancelFailed);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 sm:max-w-[520px]"
        data-testid="scheduled-change-sheet"
        // Stack ficha+cambio programado (Operadores): Sheet no-modal; Radix dispara
        // onFocusOutside al mover el foco al otro panel y cierra este.
        // Ver .cursor/rules/sheet-from-menu-focus.mdc
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="border-b border-border px-1 pb-4 text-left">
          <SheetTitle>{copy.title(employeeName)}</SheetTitle>
          <SheetDescription>
            {currentLabel
              ? copy.description(currentLabel, scheduledLabel)
              : copy.descriptionToOnly(scheduledLabel)}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-1 py-4">
          {!scheduled ? (
            <Alert variant="info">
              <AlertDescription>{copy.noScheduled}</AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="space-y-2">
                <Label>{copy.starts}</Label>
                <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={copy.starts}>
                  <OptRow
                    active={choice === "keep"}
                    onClick={() => setChoice("keep")}
                    title={copy.keepCurrent(formatTariffDay(currentFrom))}
                    subtitle={
                      keepPeriod
                        ? copy.periodPhrase(
                            payRhythm ?? "weekly",
                            formatTariffDay(keepPeriod.start),
                            formatTariffDay(keepPeriod.end),
                          )
                        : undefined
                    }
                    testId="scheduled-choice-keep"
                  />
                  {nextStart ? (
                    <OptRow
                      active={choice === "next"}
                      onClick={() => setChoice("next")}
                      title={copy.nextPeriod(formatTariffDay(nextStart))}
                      subtitle={
                        nextPeriod
                          ? copy.periodPhrase(
                              payRhythm ?? "weekly",
                              formatTariffDay(nextPeriod.start),
                              formatTariffDay(nextPeriod.end),
                            )
                          : undefined
                      }
                      testId="scheduled-choice-next"
                    />
                  ) : null}
                  <OptRow
                    active={choice === "other"}
                    onClick={() => setChoice("other")}
                    title={copy.otherPeriod(payRhythm ?? "weekly")}
                    testId="scheduled-choice-other"
                  />
                </div>
                {choice === "other" ? (
                  <div className="space-y-1.5 pl-7">
                    <Label htmlFor="scheduled-other-date">{copy.otherDateLabel}</Label>
                    <Input
                      id="scheduled-other-date"
                      type="date"
                      value={otherDate}
                      data-testid="scheduled-other-date"
                      onChange={(event) => setOtherDate(event.target.value)}
                    />
                    {otherDate && resolvedDate && resolvedDate !== otherDate ? (
                      <p className="text-xs text-muted-foreground">
                        Se usará el inicio de periodo: {formatTariffDay(resolvedDate)}.
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {copy.periodHint(periodKindLabel, currentLabel ?? currentShort)}
                </p>
              </div>

              <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.whatHappens}
                </p>
                <TariffTimelineBar
                  items={[
                    ...(current
                      ? [
                          {
                            key: "current",
                            label: currentShort,
                            from: current.effectiveFrom,
                            to: previousEnds,
                            emphasis: true,
                          },
                        ]
                      : []),
                    {
                      key: "scheduled",
                      label: scheduledShort,
                      from: resolvedDate || currentFrom,
                      to: null,
                      emphasis: !current,
                    },
                  ]}
                  rangeStart={timelineRangeStart}
                  rangeEnd={timelineRangeEnd}
                  emptyLabel={tariffCopy.change.noTariff}
                  endLabel="sin fin"
                />
                <ul className="space-y-2 text-sm">
                  {currentLabel && previousEnds ? (
                    <li className="grid grid-cols-[10px_1fr] gap-2">
                      <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
                      <span>
                        {copy.keepsUntil(currentLabel, formatTariffDay(previousEnds))}
                      </span>
                    </li>
                  ) : null}
                  <li className="grid grid-cols-[10px_1fr] gap-2">
                    <span
                      className="mt-1.5 h-2.5 w-2.5 rounded-full bg-muted-foreground"
                      aria-hidden
                    />
                    <span>
                      {copy.startsAlone(
                        scheduledLabel,
                        formatTariffDay(resolvedDate || currentFrom),
                      )}
                    </span>
                  </li>
                </ul>
              </div>

              <div className="flex items-center gap-3 rounded-md border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{copy.cancelTitle}</p>
                  <p className="text-xs text-muted-foreground">
                    {copy.cancelHint(currentLabel ?? currentShort)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  data-testid="scheduled-cancel"
                  onClick={() => void handleCancel()}
                >
                  {cancelScheduled.isPending ? copy.cancelPending : copy.cancelAction}
                </Button>
              </div>

              {formError ? (
                <Alert variant="destructive" data-testid="scheduled-error">
                  <AlertTitle>No se pudo guardar</AlertTitle>
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              ) : null}
              {resolvedPeriod ? (
                <span className="sr-only" data-testid="scheduled-resolved-period">
                  {resolvedPeriod.start}–{resolvedPeriod.end}
                </span>
              ) : null}
            </>
          )}
        </div>

        <SheetFooter className="border-t border-border px-1 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {copy.close}
          </Button>
          <Button
            type="button"
            disabled={!scheduled || busy || !dateChanged}
            data-testid="scheduled-save"
            onClick={() => void handleSave()}
          >
            {reschedule.isPending ? copy.saving : copy.save}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
