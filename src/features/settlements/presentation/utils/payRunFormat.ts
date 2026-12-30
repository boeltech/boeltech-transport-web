/**
 * Formato es-MX de la corrida del día de pago (F6). Fechas ISO `YYYY-MM-DD` sin zona.
 */

import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PayRunPeriod } from "../../domain/payRun";
import type { PayRunOperatorAmounts } from "../../domain/payRunGroups";
import { payRunCopy } from "../copy/payRunCopy";

const SHORT_MONTH = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const SHORT_WEEKDAY = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function parts(iso: string): { year: number; month: number; day: number; weekday: number } {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month: month - 1, day, weekday };
}

/** `ya pagado $14,400.00 · en camino $500.00`; `null` si no tiene pagos creados. */
export function formatCreatedAmounts({
  alreadyPaid,
  inProgress,
}: PayRunOperatorAmounts): string | null {
  return (
    [
      alreadyPaid.total > 0 ? payRunCopy.created.paid(formatMxCurrency(alreadyPaid.total)) : null,
      inProgress.total > 0
        ? payRunCopy.created.inProgress(formatMxCurrency(inProgress.total))
        : null,
    ]
      .filter(Boolean)
      .join(" · ") || null
  );
}

/** `Vie 11 dic` */
export function formatPayDay(iso: string): string {
  const p = parts(iso);
  return `${SHORT_WEEKDAY[p.weekday]} ${p.day} ${SHORT_MONTH[p.month]}`;
}

/** `viernes 11 dic` */
export function formatPayDayLong(iso: string): string {
  const p = parts(iso);
  const weekday = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(p.year, p.month, p.day)));
  return `${weekday} ${p.day} ${SHORT_MONTH[p.month]}`;
}

/** `16 – 22 nov` · `30 nov – 6 dic` · `28 dic 2026 – 3 ene 2027` */
export function formatPeriodShort(start: string, end: string): string {
  const s = parts(start);
  const e = parts(end);
  if (s.year !== e.year) {
    return `${s.day} ${SHORT_MONTH[s.month]} ${s.year} – ${e.day} ${SHORT_MONTH[e.month]} ${e.year}`;
  }
  if (s.month !== e.month) {
    return `${s.day} ${SHORT_MONTH[s.month]} – ${e.day} ${SHORT_MONTH[e.month]}`;
  }
  return `${s.day} – ${e.day} ${SHORT_MONTH[e.month]}`;
}

/** `1 dic` */
export function formatDayShort(iso: string): string {
  const p = parts(iso);
  return `${p.day} ${SHORT_MONTH[p.month]}`;
}

/** `1 dic 2026` */
export function formatDayWithYear(iso: string): string {
  return `${formatDayShort(iso)} ${parts(iso).year}`;
}

export interface DaysToPayLabel {
  readonly text: string;
  /** Solo lo atrasado usa ámbar (VP-2). */
  readonly overdue: boolean;
}

export function formatDaysToPay(daysToPay: number): DaysToPayLabel {
  if (daysToPay < 0) {
    const days = Math.abs(daysToPay);
    return { text: `atrasada ${days} ${days === 1 ? "día" : "días"}`, overdue: true };
  }
  if (daysToPay === 0) return { text: "es hoy", overdue: false };
  if (daysToPay === 1) return { text: "es mañana", overdue: false };
  return { text: `faltan ${daysToPay} días`, overdue: false };
}

const RUN_TITLE: Record<PayRunPeriod, string> = {
  weekly: "Corte semanal",
  biweekly: "Corte quincenal",
  monthly: "Corte mensual",
};

const PERIOD_NOUN: Record<PayRunPeriod, { one: string; many: string }> = {
  weekly: { one: "semana", many: "semanas" },
  biweekly: { one: "quincena", many: "quincenas" },
  monthly: { one: "mes", many: "meses" },
};

/** `la semana` · `esta semana` · `el mes`: para frases sobre un solo periodo. */
export const PERIOD_WORDS: Record<
  PayRunPeriod,
  { readonly the: string; readonly this: string; readonly thisOne: string; readonly many: string }
> = {
  weekly: { the: "la semana", this: "esta semana", thisOne: "la", many: "semanas" },
  biweekly: { the: "la quincena", this: "esta quincena", thisOne: "la", many: "quincenas" },
  monthly: { the: "el mes", this: "este mes", thisOne: "lo", many: "meses" },
};

export function payRunTitle(
  salaryPeriod: PayRunPeriod,
  period?: { periodStart: string; periodEnd: string },
): string {
  const title = RUN_TITLE[salaryPeriod];
  return period
    ? `${title} · ${formatPeriodShort(period.periodStart, period.periodEnd)}`
    : title;
}

/** `3 semanas` · `1 quincena` */
export function formatPeriodCount(salaryPeriod: PayRunPeriod, count: number): string {
  const noun = PERIOD_NOUN[salaryPeriod];
  return `${count} ${count === 1 ? noun.one : noun.many}`;
}

/** `2 semanas atrasadas` · `1 quincena atrasada` · `2 meses atrasados` */
export function formatArrears(salaryPeriod: PayRunPeriod, arrears: number): string {
  const late = salaryPeriod === "monthly" ? "atrasado" : "atrasada";
  return `${formatPeriodCount(salaryPeriod, arrears)} ${late}${arrears === 1 ? "" : "s"}`;
}

export function isPayRunPeriod(value: string | undefined): value is PayRunPeriod {
  return value === "weekly" || value === "biweekly" || value === "monthly";
}
