import { CalendarDays } from "lucide-react";
import { Button } from "@shared/ui/button";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { formatPayDay, formatPeriodShort } from "../utils/payRunFormat";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.workbench.closedPeriod;

export interface ClosedPeriodBannerModel {
  /** Etiqueta corta del calendario (p. ej. «NOV») — legacy; preferir weekLabel + namedWeek. */
  monthLabel: string;
  /** Rango compacto (p. ej. «2–8»). */
  dayRange: string;
  /** Número de semana ISO. */
  weekLabel: string;
  operatorCount: number;
  /** `null` = sin monto legible (PM-01); no publicar Estimado $0.00. */
  estimatedAmount: number | null;
  warningsCount?: number;
  /** Operadores por armar de periodos distintos al anunciado. */
  otherPeriodsCount?: number;
  /**
   * Operadores del periodo anunciado con atrasos (filas con más de un periodo
   * o marcadas vía otherPeriods del corte). TB2-P3-2.
   */
  arrearsOperatorsCount?: number;
  periodStart: string;
  periodEnd: string;
  /** Si false, copy genérico sin número de semana (D4). */
  namedWeek: boolean;
  /**
   * TEC-B F2: `PayRunSummary.days_to_pay` del ritmo del periodo anunciado.
   * Negativo = atraso (chip «N días tarde»).
   */
  daysToPay?: number | null;
  /** Día de pago de la corrida (`PayRunSummary.pay_date`). */
  payDate?: string | null;
}

interface SettlementClosedPeriodBannerProps {
  model: ClosedPeriodBannerModel;
  onArmCut: () => void;
  canArmCut: boolean;
  armCutDisabledReason?: string;
}

/**
 * Aviso periodo cerrado (pieza #10 · CA F4.2 · remediación C7 · TB2-P3-2).
 * Ícono SEM + semana; título con rango; atrasados + día en que se pagaba.
 */
export function SettlementClosedPeriodBanner({
  model,
  onArmCut,
  canArmCut,
  armCutDisabledReason,
}: SettlementClosedPeriodBannerProps) {
  const periodLabel =
    model.periodStart && model.periodEnd
      ? formatPeriodShort(model.periodStart, model.periodEnd)
      : model.weekLabel;
  const title = model.namedWeek
    ? copy.title(periodLabel, model.operatorCount)
    : copy.titleGeneric(model.operatorCount);
  const cta = model.namedWeek
    ? copy.cta(model.weekLabel)
    : copy.ctaGeneric;

  const metaParts: string[] = [];
  if (model.estimatedAmount != null) {
    metaParts.push(copy.estimate(formatMxCurrency(model.estimatedAmount)));
  } else {
    metaParts.push(copy.estimateUnavailable);
  }
  if (model.warningsCount != null && model.warningsCount > 0) {
    metaParts.push(copy.warnings(model.warningsCount));
  }
  if (model.payDate) {
    metaParts.push(copy.paidOn(formatPayDay(model.payDate)));
  }

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4"
      data-testid="settlement-closed-period-banner"
      role="status"
    >
      <div
        className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[10px] border border-primary/30 bg-card text-[10px] font-bold leading-3 text-primary"
        data-testid="settlement-closed-period-cal"
      >
        {model.namedWeek && model.weekLabel ? (
          <>
            <span>{copy.calendarWeekEyebrow}</span>
            <span className="text-[15px] text-foreground">{model.weekLabel}</span>
          </>
        ) : (
          <>
            <span>{model.monthLabel}</span>
            <span className="text-[15px] text-foreground">{model.dayRange}</span>
          </>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">{title}</p>
        {model.arrearsOperatorsCount != null && model.arrearsOperatorsCount > 0 ? (
          <p className="text-sm text-muted-foreground">
            {copy.arrearsInCut(model.arrearsOperatorsCount)}
          </p>
        ) : model.otherPeriodsCount != null && model.otherPeriodsCount > 0 ? (
          <p className="text-sm text-muted-foreground">
            {copy.otherPeriods(model.otherPeriodsCount)}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">{metaParts.join(" · ")}</p>
      </div>
      {model.daysToPay != null && model.daysToPay < 0 ? (
        <span
          className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-soft-foreground"
          data-testid="settlement-closed-period-days-late"
        >
          {copy.daysLate(Math.abs(model.daysToPay))}
        </span>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 gap-2"
        onClick={onArmCut}
        disabled={!canArmCut}
        title={!canArmCut ? armCutDisabledReason : undefined}
      >
        <CalendarDays className="h-4 w-4" aria-hidden />
        {cta}
      </Button>
    </div>
  );
}
