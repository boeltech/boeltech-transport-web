/**
 * Operate-Pag-FueraDeCiclo · H-DOM-1: select de una semana/quincena/mes del ritmo.
 */

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { Label } from "@shared/ui/label";
import {
  alignToSalaryPeriod,
  getPreviousPeriod,
  type PeriodResult,
  type SalaryPeriodKind,
} from "../utils/buildSuggestedSettlementPeriod";
import { formatPeriodShort } from "../utils/payRunFormat";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.createPage.outOfCyclePeriod;

const OPTIONS_COUNT = 16;

function buildPeriodOptions(
  salaryPeriod: SalaryPeriodKind,
  asOf: string,
): PeriodResult[] {
  const latest = alignToSalaryPeriod(salaryPeriod, asOf);
  const options: PeriodResult[] = [latest];
  let cursor = latest.periodStart;
  for (let i = 0; i < OPTIONS_COUNT - 1; i++) {
    const prev = getPreviousPeriod(salaryPeriod, cursor);
    options.push(prev);
    cursor = prev.periodStart;
  }
  return options;
}

function optionKey(period: PeriodResult): string {
  return `${period.periodStart}|${period.periodEnd}`;
}

function optionLabel(
  salaryPeriod: SalaryPeriodKind,
  period: PeriodResult,
  isLatest: boolean,
): string {
  const span = formatPeriodShort(period.periodStart, period.periodEnd);
  if (!isLatest) return span;
  const suffix =
    salaryPeriod === "biweekly"
      ? copy.lastSuffixBiweekly
      : salaryPeriod === "monthly"
        ? copy.lastSuffixMonthly
        : copy.lastSuffix;
  return `${span} ${suffix}`;
}

export interface OutOfCyclePeriodSelectProps {
  salaryPeriod: SalaryPeriodKind;
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  onChange: (start: string, end: string) => void;
  disabled?: boolean;
  /** Etiqueta propia: el periodo solo ubica el pago, sin la ayuda sobre sueldo y fijos. */
  label?: string;
}

export function OutOfCyclePeriodSelect({
  salaryPeriod,
  periodStart,
  periodEnd,
  asOfDate,
  onChange,
  disabled = false,
  label: ownLabel,
}: OutOfCyclePeriodSelectProps) {
  const recent = buildPeriodOptions(salaryPeriod, asOfDate);
  const value = optionKey({ periodStart, periodEnd });
  // «Por armar» puede traer un atraso más viejo que la lista: sin él se vería otro periodo.
  const isListed = recent.some((o) => optionKey(o) === value);
  const options =
    isListed || !periodStart || !periodEnd
      ? recent
      : [...recent, { periodStart, periodEnd }];
  const label =
    ownLabel ??
    (salaryPeriod === "biweekly"
      ? copy.labelBiweekly
      : salaryPeriod === "monthly"
        ? copy.labelMonthly
        : copy.label);
  const hint =
    salaryPeriod === "biweekly"
      ? copy.hintBiweekly
      : salaryPeriod === "monthly"
        ? copy.hintMonthly
        : copy.hint;

  return (
    <div className="space-y-1.5" data-testid="out-of-cycle-period-select">
      <Label htmlFor="out-of-cycle-period">{label}</Label>
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          const [start, end] = next.split("|");
          if (start && end) onChange(start, end);
        }}
      >
        <SelectTrigger id="out-of-cycle-period" className="w-full">
          <SelectValue placeholder={copy.placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((period, index) => (
            <SelectItem key={optionKey(period)} value={optionKey(period)}>
              {optionLabel(salaryPeriod, period, index === 0 && !ownLabel)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {ownLabel ? null : <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
