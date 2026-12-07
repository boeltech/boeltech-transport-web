import { useState } from "react";
import { Button } from "@shared/ui/button";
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
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useUpdatePaySchedule } from "../../../application/hooks/usePayRunRegister";
import type { SettlementPaySchedule } from "../../../domain/entities";
import { payRunCopy } from "../../copy/payRunCopy";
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

const EMPTY_SCHEDULE: SettlementPaySchedule = {
  payWeekdayWeekly: null,
  payOffsetDaysBiweekly: null,
  payOffsetDaysMonthly: null,
  perTripPayRun: "weekly",
  payRunsStartDate: null,
};

/**
 * «Configurar días de pago» (addendum ADR-0085 F7, D3): qué día se paga cada ritmo.
 * Conserva la corrida de los pagados por viaje y la fecha de arranque que ya tenga el
 * tenant; el PUT pide el cuerpo completo.
 */
export function PayRunScheduleSheet({
  open,
  onOpenChange,
  schedule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: SettlementPaySchedule | null;
}) {
  const { toast } = useToast();
  const save = useUpdatePaySchedule();
  const current = schedule ?? EMPTY_SCHEDULE;
  const [weekly, setWeekly] = useState<string>(
    current.payWeekdayWeekly === null ? PERIOD_END : String(current.payWeekdayWeekly),
  );
  const [biweekly, setBiweekly] = useState<OffsetDraft>(() => offsetDraft(current.payOffsetDaysBiweekly));
  const [monthly, setMonthly] = useState<OffsetDraft>(() => offsetDraft(current.payOffsetDaysMonthly));

  const biweeklyValue = parseOffset(biweekly, 15);
  const monthlyValue = parseOffset(monthly, 28);
  const valid = biweeklyValue !== undefined && monthlyValue !== undefined;

  const submit = async () => {
    if (!valid || save.isPending) return;
    try {
      await save.mutateAsync({
        ...current,
        payWeekdayWeekly: weekly === PERIOD_END ? null : Number(weekly),
        payOffsetDaysBiweekly: biweeklyValue,
        payOffsetDaysMonthly: monthlyValue,
      });
      toast({ title: copy.saved, variant: "success" });
      onOpenChange(false);
    } catch (error) {
      toast({ title: copy.failed, description: getErrorMessage(error), variant: "destructive" });
    }
  };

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

        <div className="mt-6 flex-1 space-y-6">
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

        <SheetFooter className="mt-6 flex-row justify-end gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            {copy.cancel}
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || save.isPending}>
            {save.isPending ? copy.saving : copy.save}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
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
