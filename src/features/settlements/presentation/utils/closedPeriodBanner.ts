import type { PayRunPeriod, PayRunSummary } from "../../domain/payRun";
import type { ClosedPeriodBannerModel } from "../components/SettlementClosedPeriodBanner";

const RHYTHM_ORDER: Record<PayRunPeriod, number> = {
  weekly: 0,
  biweekly: 1,
  monthly: 2,
};

const DAY_MS = 86_400_000;

/** Ritmo por duración del periodo: el pago no guarda el suyo. */
function periodRhythm(period: {
  readonly periodStart: string;
  readonly periodEnd: string;
}): PayRunPeriod {
  const days =
    (Date.parse(period.periodEnd) - Date.parse(period.periodStart)) / DAY_MS + 1;
  if (days <= 8) return "weekly";
  return days <= 16 ? "biweekly" : "monthly";
}

/** Cortes con pagos por crear: el día de pago más antiguo primero. */
function listPendingPayRuns(payRuns: readonly PayRunSummary[]): PayRunSummary[] {
  return payRuns
    .filter((run) => (run.toCreate?.paymentsCount ?? 0) > 0)
    .sort(
      (a, b) =>
        a.payDate.localeCompare(b.payDate) ||
        RHYTHM_ORDER[a.salaryPeriod] - RHYTHM_ORDER[b.salaryPeriod],
    );
}

/** Único criterio para el aviso y los dos botones «Armar corte»: siempre el mismo corte. */
export function pickArmCutPayRun(
  payRuns: readonly PayRunSummary[],
): PayRunSummary | null {
  return listPendingPayRuns(payRuns)[0] ?? null;
}

/**
 * Corte al que pertenecen los pagos por registrar: el del mismo ritmo, si todos lo comparten.
 * `null` si mezclan ritmos o son de un periodo que ese corte no alcanza.
 */
export function pickRegisterPayRun(
  payRuns: readonly PayRunSummary[],
  settlements: readonly { readonly periodStart: string; readonly periodEnd: string }[],
): PayRunSummary | null {
  const rhythms = new Set(settlements.map(periodRhythm));
  if (rhythms.size !== 1) return null;
  const [rhythm] = rhythms;
  const run = payRuns.find((candidate) => candidate.salaryPeriod === rhythm);
  if (!run) return null;
  return settlements.every((s) => s.periodEnd <= run.currentPeriod.periodEnd)
    ? run
    : null;
}

/** Aviso del corte por armar; `null` si no falta crear ningún pago (o el API no lo informa). */
export function resolveClosedPeriodBanner(
  payRuns: readonly PayRunSummary[],
): ClosedPeriodBannerModel | null {
  const [payRun, ...others] = listPendingPayRuns(payRuns);
  const toCreate = payRun?.toCreate;
  if (!payRun || !toCreate) return null;

  return {
    salaryPeriod: payRun.salaryPeriod,
    periodStart: payRun.currentPeriod.periodStart,
    periodEnd: payRun.currentPeriod.periodEnd,
    operatorCount: toCreate.operatorsCount,
    arrearsPaymentsCount: toCreate.arrearsPaymentsCount,
    // PM-01: no publicar Estimado $0.00 con operadores por pagar.
    estimatedAmount: toCreate.estimatedTotal > 0 ? toCreate.estimatedTotal : null,
    unknownAmountCount: toCreate.unknownAmountCount,
    needsStartDate: toCreate.needsStartDate,
    otherPendingPeriods: others.map((run) => run.salaryPeriod),
    daysToPay: payRun.daysToPay,
    payDate: payRun.payDate,
  };
}
