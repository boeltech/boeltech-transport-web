import { useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { DateField } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Skeleton } from "@shared/ui/skeleton";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { useUpdatePaySchedule } from "../../../application/hooks/usePayRunRegister";
import { useSettlementSettings } from "../../../application/hooks/useSettlementSettings";
import type { SettlementPaySchedule } from "../../../domain/entities";
import type { PayRunDetail } from "../../../domain/payRun";
import { payRunStartDateArrears } from "../../../domain/payRunGroups";
import { payRunCopy } from "../../copy/payRunCopy";
import { formatDayWithYear, formatPeriodShort } from "../../utils/payRunFormat";
import {
  OFFSET_CUSTOM,
  OFFSET_PERIOD_END,
  offsetDraft,
  parseOffset,
  type OffsetDraft,
} from "../../utils/payRunSheetRules";

const copy = payRunCopy.schedule;

const PERIOD_END = OFFSET_PERIOD_END;
const CUSTOM = OFFSET_CUSTOM;

const FOOTER_CLASS = "mt-6 flex-row justify-end gap-2 border-t border-border pt-4";

export interface PayRunScheduleSaved {
  /** Cambió el día de pago de algún ritmo: la fecha del corte abierto ya no sirve. */
  readonly payDayChanged: boolean;
}

/**
 * «Configurar días de pago» (addendum ADR-0085 F7, D3): desde cuándo se paga en el
 * sistema (QA-37) y qué día se paga cada ritmo. El PUT pide el cuerpo completo: el
 * formulario solo se monta con los ajustes recién pedidos.
 */
export function PayRunScheduleSheet({
  open,
  onOpenChange,
  run,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Corte abierto: de él salen la fecha sugerida y el efecto. */
  run: PayRunDetail | null;
  onSaved: (saved: PayRunScheduleSaved) => void;
}) {
  const save = useUpdatePaySchedule();
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <SheetContent
        className="flex w-full flex-col overflow-y-auto sm:max-w-md"
        data-testid="pay-run-schedule-sheet"
        // Sheet desde ⋯ «Configurar días de pago»: Radix dispara onFocusOutside al cerrar el menú.
        // Ver .cursor/rules/sheet-from-menu-focus.mdc
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription>{copy.description}</SheetDescription>
        </SheetHeader>
        <ScheduleLoader onClose={close}>
          {(schedule) => (
            <ScheduleForm
              schedule={schedule}
              run={run}
              save={save}
              onClose={close}
              onSaved={onSaved}
            />
          )}
        </ScheduleLoader>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Pide los ajustes al abrir y no deja guardar hasta tenerlos (QA-37, H3). La primera
 * respuesta queda fija: un refresco posterior no borra lo escrito.
 */
function ScheduleLoader({
  onClose,
  children,
}: {
  onClose: () => void;
  children: (schedule: SettlementPaySchedule) => ReactNode;
}) {
  const query = useSettlementSettings({ refreshOnOpen: true });
  const [schedule, setSchedule] = useState<SettlementPaySchedule | null>(null);
  const settled = query.isFetchedAfterMount && !query.isFetching;
  const loaded = settled && query.isSuccess ? query.data.paySchedule : null;
  if (!schedule && loaded) setSchedule(loaded);

  if (schedule) return children(schedule);
  return (
    <>
      <div className="mt-6 flex-1">
        {settled ? (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AlertDescription>{copy.loadFailed}</AlertDescription>
              <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
                {copy.retry}
              </Button>
            </div>
          </Alert>
        ) : (
          <div role="status" className="space-y-6">
            <span className="sr-only">{copy.loading}</span>
            {["start", "weekly", "biweekly", "monthly"].map((field) => (
              <div key={field} className="space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </div>
        )}
      </div>
      <SheetFooter className={FOOTER_CLASS}>
        <Button variant="outline" onClick={onClose}>
          {copy.cancel}
        </Button>
      </SheetFooter>
    </>
  );
}

function ScheduleForm({
  schedule,
  run,
  save,
  onClose,
  onSaved,
}: {
  schedule: SettlementPaySchedule;
  run: PayRunDetail | null;
  save: ReturnType<typeof useUpdatePaySchedule>;
  onClose: () => void;
  onSaved: (saved: PayRunScheduleSaved) => void;
}) {
  const { toast } = useToast();
  const [startDate, setStartDate] = useState(schedule.payRunsStartDate ?? "");
  const [weekly, setWeekly] = useState<string>(
    schedule.payWeekdayWeekly === null ? PERIOD_END : String(schedule.payWeekdayWeekly),
  );
  const [biweekly, setBiweekly] = useState<OffsetDraft>(() => offsetDraft(schedule.payOffsetDaysBiweekly));
  const [monthly, setMonthly] = useState<OffsetDraft>(() => offsetDraft(schedule.payOffsetDaysMonthly));

  const biweeklyValue = parseOffset(biweekly, 15);
  const monthlyValue = parseOffset(monthly, 28);
  const valid = biweeklyValue !== undefined && monthlyValue !== undefined;

  const submit = async () => {
    if (!valid || save.isPending) return;
    const next: SettlementPaySchedule = {
      payWeekdayWeekly: weekly === PERIOD_END ? null : Number(weekly),
      payOffsetDaysBiweekly: biweeklyValue,
      payOffsetDaysMonthly: monthlyValue,
      perTripPayRun: schedule.perTripPayRun,
      payRunsStartDate: startDate || null,
    };
    try {
      await save.mutateAsync(next);
      toast({ title: copy.saved, variant: "success" });
      onSaved({
        payDayChanged:
          next.payWeekdayWeekly !== schedule.payWeekdayWeekly ||
          next.payOffsetDaysBiweekly !== schedule.payOffsetDaysBiweekly ||
          next.payOffsetDaysMonthly !== schedule.payOffsetDaysMonthly,
      });
      onClose();
    } catch (error) {
      toast({ title: copy.failed, description: getErrorMessage(error), variant: "destructive" });
    }
  };

  return (
    <>
      <div className="mt-6 flex-1 space-y-6">
        <StartDateField
          value={startDate}
          saved={schedule.payRunsStartDate}
          run={run}
          onChange={setStartDate}
        />

        <div className="space-y-1.5">
          <Label htmlFor="pay-schedule-weekly">{copy.weekly}</Label>
          <Select value={weekly} onValueChange={setWeekly}>
            <SelectTrigger id="pay-schedule-weekly">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={PERIOD_END}>{copy.periodEnd}</SelectItem>
              {copy.weekdays.map((label, index) => (
                <SelectItem key={label} value={String(index + 1)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{copy.weeklyHint}</p>
        </div>

        <OffsetField
          id="pay-schedule-biweekly"
          label={copy.biweekly}
          max={15}
          draft={biweekly}
          invalid={biweeklyValue === undefined}
          onChange={setBiweekly}
        />
        <OffsetField
          id="pay-schedule-monthly"
          label={copy.monthly}
          max={28}
          draft={monthly}
          invalid={monthlyValue === undefined}
          onChange={setMonthly}
        />
      </div>

      <SheetFooter className={FOOTER_CLASS}>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          {copy.cancel}
        </Button>
        <Button onClick={() => void submit()} disabled={!valid || save.isPending}>
          {save.isPending ? copy.saving : copy.save}
        </Button>
      </SheetFooter>
    </>
  );
}

const START_DATE_ID = "pay-schedule-start-date";

/** Con fecha guardada no hay datos para calcular el efecto (D5): solo se avisa del cambio. */
function startDateEffect(
  value: string,
  saved: string | null,
  run: PayRunDetail | null,
): string | null {
  if (!value) return null;
  if (saved !== null) return value === saved ? null : copy.startDateChanged;
  if (run?.payRunsStartDate !== null) return null;
  const { periodStart, periodEnd } = run.currentPeriod;
  if (value > periodEnd) {
    return copy.startDateAfterPeriod(formatPeriodShort(periodStart, periodEnd));
  }
  const { count, total } = payRunStartDateArrears(run, value);
  return copy.startDateEffect(count, total === null ? null : formatMxCurrency(total));
}

function StartDateField({
  value,
  saved,
  run,
  onChange,
}: {
  value: string;
  saved: string | null;
  run: PayRunDetail | null;
  onChange: (value: string) => void;
}) {
  const suggested = run?.currentPeriod.periodStart;
  const effect = startDateEffect(value, saved, run);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={START_DATE_ID}>{copy.startDate}</Label>
      <DateField
        id={START_DATE_ID}
        value={value}
        onChange={onChange}
        aria-describedby={`${START_DATE_ID}-hint ${START_DATE_ID}-effect`}
      />
      <p id={`${START_DATE_ID}-hint`} className="text-xs text-muted-foreground">
        {copy.startDateHint}
      </p>
      {!value && suggested ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {copy.startDateSuggestion}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onChange(suggested);
              // El botón se quita al usarlo: el foco pasa al campo que llenó.
              document.getElementById(START_DATE_ID)?.focus();
            }}
          >
            {copy.startDateUse(formatDayWithYear(suggested))}
          </Button>
        </p>
      ) : null}
      <p id={`${START_DATE_ID}-effect`} role="status" className="text-sm">
        {effect}
      </p>
    </div>
  );
}

function OffsetField({
  id,
  label,
  max,
  draft,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  max: number;
  draft: OffsetDraft;
  invalid: boolean;
  onChange: (draft: OffsetDraft) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Select
          value={draft.mode}
          onValueChange={(mode) =>
            onChange({ mode: mode as OffsetDraft["mode"], days: mode === CUSTOM && !draft.days ? "0" : draft.days })
          }
        >
          <SelectTrigger id={id} className="flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={PERIOD_END}>{copy.periodEnd}</SelectItem>
            <SelectItem value={CUSTOM}>{copy.custom}</SelectItem>
          </SelectContent>
        </Select>
        {draft.mode === CUSTOM ? (
          <Input
            aria-label={`${label}: ${copy.custom}`}
            className="w-20"
            inputMode="numeric"
            value={draft.days}
            onChange={(event) => onChange({ ...draft, days: event.target.value })}
            aria-invalid={invalid ? true : undefined}
          />
        ) : null}
      </div>
      {draft.mode === CUSTOM ? (
        <p className={invalid ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {copy.offsetHint(max)}
        </p>
      ) : null}
    </div>
  );
}
