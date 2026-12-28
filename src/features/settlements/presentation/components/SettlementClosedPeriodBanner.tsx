import { CalendarDays } from "lucide-react";
import { Button } from "@shared/ui/button";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PayRunPeriod } from "../../domain/payRun";
import {
  formatDayShort,
  formatPayDay,
  formatPeriodShort,
} from "../utils/payRunFormat";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.workbench.closedPeriod;

export interface ClosedPeriodBannerModel {
  salaryPeriod: PayRunPeriod;
  periodStart: string;
  periodEnd: string;
  /** Operadores con algún pago por crear en este corte. */
  operatorCount: number;
  /** Pagos de periodos anteriores que entran en el mismo corte. */
  arrearsPaymentsCount: number;
  /** `null` = sin monto legible (PM-01); no publicar Estimado $0.00. */
  estimatedAmount: number | null;
  /** Pagos cuyo monto no se pudo calcular; no están en el estimado. */
  unknownAmountCount: number;
  /** Los atrasados no se pueden armar sin «Pagos en el sistema desde» (QA-37). */
  needsStartDate: boolean;
  /** Otros ritmos con pagos por armar. */
  otherPendingPeriods: readonly PayRunPeriod[];
  /** Negativo = atraso (chip «N días tarde»). */
  daysToPay: number;
  payDate: string;
}

interface SettlementClosedPeriodBannerProps {
  model: ClosedPeriodBannerModel;
  onArmCut: () => void;
  canArmCut: boolean;
  armCutDisabledReason?: string;
  /** ST-12: con filtro de sucursal activo, avisa que el corte no se filtra. */
  branchNote?: string;
}

/**
 * Aviso del corte por armar (pieza #10). Anuncia el mismo corte que abre su botón:
 * los datos salen de `PayRunSummary.toCreate`, no de «Por armar».
 */
export function SettlementClosedPeriodBanner({
  model,
  onArmCut,
  canArmCut,
  armCutDisabledReason,
  branchNote,
}: SettlementClosedPeriodBannerProps) {
  const periodLabel = formatPeriodShort(model.periodStart, model.periodEnd);
  const startDay = formatDayShort(model.periodStart).split(" ")[0];
  const [endDay, endMonth] = formatDayShort(model.periodEnd).split(" ");

  const metaParts: string[] = [];
  if (model.estimatedAmount != null) {
    metaParts.push(copy.estimate(formatMxCurrency(model.estimatedAmount)));
    if (model.unknownAmountCount > 0) {
      metaParts.push(copy.unknownAmount(model.unknownAmountCount));
    }
  } else {
    metaParts.push(copy.estimateUnavailable);
  }
  const payDay = formatPayDay(model.payDate);
  metaParts.push(model.daysToPay < 0 ? copy.paidOn(payDay) : copy.paysOn(payDay));

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4"
      data-testid="settlement-closed-period-banner"
      role="status"
    >
      <div
        className="flex h-11 w-12 shrink-0 flex-col items-center justify-center rounded-[10px] border border-primary/30 bg-card text-[10px] font-bold leading-3 text-primary"
        data-testid="settlement-closed-period-cal"
      >
        <span className="uppercase">{endMonth}</span>
        <span className="whitespace-nowrap text-xs text-foreground">
          {startDay}–{endDay}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">
          {copy.title(periodLabel, model.operatorCount)}
        </p>
        {model.arrearsPaymentsCount > 0 ? (
          <p className="text-sm text-muted-foreground">
            {copy.arrearsInCut[model.salaryPeriod](model.arrearsPaymentsCount)}
          </p>
        ) : null}
        {model.needsStartDate ? (
          <p className="text-sm text-warning">{copy.needsStartDate}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">{metaParts.join(" · ")}</p>
        {branchNote ? <p className="text-sm text-foreground">{branchNote}</p> : null}
        {model.otherPendingPeriods.map((period) => (
          <p key={period} className="text-sm text-muted-foreground">
            {copy.otherCut[period]}
          </p>
        ))}
      </div>
      {model.daysToPay < 0 ? (
        <span
          className="shrink-0 self-start rounded-full bg-warning-soft sm:self-auto px-2 py-0.5 text-xs font-medium text-warning-soft-foreground"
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
        {copy.cta(periodLabel)}
      </Button>
    </div>
  );
}
