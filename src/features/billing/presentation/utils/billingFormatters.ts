import { formatDate } from "@shared/utils/dateUtils";
import { billingCopy } from "../copy/billingCopy";
import {
  getProfitabilityLevelCopy,
  type ProfitabilityLevelCopy,
} from "../copy/profitabilityLevelCopy";
import {
  resolveStampUsageAlertLevel,
  STAMP_USAGE_EXHAUSTED_PERCENT,
  STAMP_USAGE_WARNING_PERCENT,
} from "./stampUsageThresholds";

export function formatBillingPriceCents(cents: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatBillingPeriodKey(periodKey: string): string {
  const [year, month] = periodKey.split("-");
  if (!year || !month) return periodKey;

  const date = new Date(Number(year), Number(month) - 1, 1);
  return new Intl.DateTimeFormat("es-MX", {
    month: "short",
    year: "numeric",
  }).format(date);
}

/** «Noviembre 2026» para avisos de varios cargos y el toast de pago. */
export function formatBillingPeriodKeyLong(periodKey: string): string {
  const [year, month] = periodKey.split("-");
  if (!year || !month) return periodKey;

  const date = new Date(Number(year), Number(month) - 1, 1);
  const monthLabel = new Intl.DateTimeFormat("es-MX", {
    month: "long",
  }).format(date);
  const pretty = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
  return `${pretty} ${year}`;
}

/** Periodo de facturación: solo fechas, la hora no aporta al usuario. */
export function formatBillingPeriodRange(start: string, end: string): string {
  return billingCopy.plan.periodRange(formatDate(start), formatDate(end));
}

export function formatHistoryMonths(months: number | null | undefined): string {
  if (months == null) return billingCopy.plan.unlimited;
  return billingCopy.plan.historyMonths(months);
}

/** SoT ADR-0095: historial = consultable en listados. */
export function formatHistoryMonthsConsultable(
  months: number | null | undefined,
): string {
  if (months == null) return billingCopy.plan.unlimited;
  return billingCopy.plan.historyMonthsConsultable(months);
}

export function formatLimitValue(value: number | null | undefined): string {
  if (value == null) return billingCopy.plan.unlimited;
  return String(value);
}

/** usage/granted; si usage es null (legacy) solo muestra granted. */
export function formatUsageGranted(
  usage: number | null | undefined,
  granted: number | null | undefined,
): string {
  const grantedLabel = formatLimitValue(granted);
  if (usage == null) return grantedLabel;
  return billingCopy.plan.usageGranted(usage, grantedLabel);
}


export function getSubscriptionStatusLabel(status: string): string {
  return billingCopy.plan.statusLabels[status] ?? status;
}

export function getBillingCycleLabel(cycle: string): string {
  return billingCopy.plan.cycleLabels[cycle] ?? cycle;
}

/** Qué pasa al agotar el paquete incluido, en una frase (antes: política de excedente). */
export function getStampRunOutSentence(quotaPolicy: string): string {
  return billingCopy.stamps.runOut[quotaPolicy] ?? "";
}

export function formatModuleActivatedAt(iso: string): string {
  return billingCopy.modules.activatedAt(formatDate(iso));
}

export function getProfitabilityLevelLabel(level: string): string {
  return getProfitabilityLevelCopy(level).label;
}

export function getProfitabilityLevelDetail(
  level: string,
): ProfitabilityLevelCopy {
  return getProfitabilityLevelCopy(level);
}

export function formatProfitabilityLevelBadge(level: string): string {
  return getProfitabilityLevelCopy(level).label;
}

/** Tone de badge/progress alineado a SoT §4.7 (80 warning / 100 destructive). */
export function getStampUsageTone(
  usagePercent: number,
): "primary" | "warning" | "destructive" {
  const level = resolveStampUsageAlertLevel(usagePercent);
  if (level === "exhausted" || usagePercent >= STAMP_USAGE_EXHAUSTED_PERCENT) {
    return "destructive";
  }
  if (level === "warning" || usagePercent >= STAMP_USAGE_WARNING_PERCENT) {
    return "warning";
  }
  return "primary";
}
