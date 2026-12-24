import { formatMxCurrency, formatMxCurrencyWhole } from "@shared/utils/formatMxCurrency";
import {
  MID_TRIP_PAYOUT_POLICY_LABELS,
  type MidTripPayoutPolicy,
} from "@features/settlements/domain/enums";
import type { CompensationTemplateRule, RouteCorridorTariff } from "../../domain/entities";
import {
  FIXED_ALLOWANCE_PERIOD_LABELS,
  type FixedAllowancePeriod,
  type TemplatePaymentPeriod,
} from "../../domain/enums";
import { compensationCopy } from "../copy/compensationCopy";
import { conceptAmount, type TemplateConceptPair } from "./pairTemplateConcepts";
import { routeTypeLabel } from "./rulePhrase";

const copy = compensationCopy.builder.changes;

/** `$1,500` si es entero; `$1,500.50` si no. */
export function formatWholeOrCents(amount: number): string {
  return Number.isInteger(amount) ? formatMxCurrencyWhole(amount) : formatMxCurrency(amount);
}

function finite(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function ruleRate(rule: CompensationTemplateRule): string {
  const rate = finite(rule.rateValue);
  return rule.commissionType === "percentage_of_freight" ? `${rate}%` : formatMxCurrency(rate);
}

function ruleUnit(rule: CompensationTemplateRule): string {
  switch (rule.commissionType) {
    case "rate_per_km":
      return copy.unitPerKm;
    case "percentage_of_freight":
      return copy.unitFreight;
    default:
      return copy.unitPerTrip;
  }
}

const rulePay = (rule: CompensationTemplateRule) => `${ruleRate(rule)} ${ruleUnit(rule)}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Cambio de mínimo en minúscula (va tras «Foráneo: »); `null` si no cambia. */
function minimumChange(previous: number, current: number): string | null {
  if (previous === current) return null;
  if (previous <= 0) return copy.minimumNew(formatWholeOrCents(current));
  if (current <= 0) return copy.minimumRemoved(formatWholeOrCents(previous));
  return copy.minimumChanged(formatWholeOrCents(previous), formatWholeOrCents(current));
}

/** Las reglas llegan sin «Sin pago»: ausente = no paga por viaje. */
export function describeRuleChange(
  previous: CompensationTemplateRule | null,
  current: CompensationTemplateRule | null,
): string {
  if (!current) {
    return copy.ruleRemoved(routeTypeLabel(previous!.routeType), rulePay(previous!));
  }
  const label = routeTypeLabel(current.routeType);
  const currentMinimum = finite(current.minimumGuaranteedAmount);
  if (!previous) {
    const minimum = minimumChange(0, currentMinimum);
    const text = copy.ruleAdded(label, rulePay(current));
    return minimum ? `${text} ${capitalize(minimum)}` : text;
  }

  const minimum = minimumChange(finite(previous.minimumGuaranteedAmount), currentMinimum);
  const sameType = previous.commissionType === current.commissionType;
  if (sameType && finite(previous.rateValue) === finite(current.rateValue)) {
    return `${label}: ${minimum ?? ""}`;
  }

  const text = copy.valueChanged(
    label,
    sameType ? ruleRate(previous) : rulePay(previous),
    rulePay(current),
  );
  if (minimum) return `${text} ${capitalize(minimum)}`;
  return currentMinimum > 0
    ? `${text} ${copy.minimumSame(formatWholeOrCents(currentMinimum))}`
    : text;
}

/** `null` si la ruta que paga no cambia de importe. */
export function describeCorridorChange(
  previous: RouteCorridorTariff | null,
  current: RouteCorridorTariff | null,
): string | null {
  if (previous && current) {
    return previous.fixedAmount === current.fixedAmount
      ? null
      : copy.corridorChanged(
          current.name,
          formatMxCurrency(previous.fixedAmount),
          formatMxCurrency(current.fixedAmount),
        );
  }
  if (current) return copy.corridorAdded(current.name, formatMxCurrency(current.fixedAmount));
  if (previous) return copy.corridorRemoved(previous.name, formatMxCurrency(previous.fixedAmount));
  return null;
}

export function describeUnknownCorridor(kind: "added" | "removed"): string {
  return kind === "added" ? copy.corridorUnknownAdded : copy.corridorUnknownRemoved;
}

export function describeMidTripChange(
  previous: MidTripPayoutPolicy,
  current: MidTripPayoutPolicy,
): string {
  return copy.midTrip(
    MID_TRIP_PAYOUT_POLICY_LABELS[previous],
    MID_TRIP_PAYOUT_POLICY_LABELS[current],
  );
}

export function describeSalaryOnlyChange(salaryOnly: boolean): string {
  return salaryOnly ? copy.salaryOnlyOn : copy.salaryOnlyOff;
}

function periodLabel(period: FixedAllowancePeriod): string {
  return FIXED_ALLOWANCE_PERIOD_LABELS[period].toLowerCase();
}

/** `null` si el fijo o descuento es el mismo en las dos versiones. */
export function describeConceptChange<
  T extends { label: string; amount: number; period: FixedAllowancePeriod },
>(
  pair: TemplateConceptPair<T>,
  kind: "allowance" | "deduction",
  getLabel: (item: T) => string,
): string | null {
  const { previous, current } = pair;
  const amount = (item: T) =>
    conceptAmount(item) > 0 ? formatMxCurrency(conceptAmount(item)) : null;
  const texts = kind === "allowance" ? copy.allowance : copy.deduction;

  if (!previous) return current ? texts.added(getLabel(current), amount(current)) : null;
  if (!current) return texts.removed(getLabel(previous), amount(previous));

  const label = getLabel(current);
  const before = amount(previous) ?? copy.noAmount;
  const after = amount(current) ?? copy.noAmount;
  const period =
    previous.period === current.period
      ? null
      : copy.period(periodLabel(previous.period), periodLabel(current.period));

  let text: string | null = null;
  if (pair.renamed && getLabel(previous) !== label) {
    text = copy.renamed(getLabel(previous), label, before === after ? null : [before, after]);
  } else if (before !== after) {
    text = texts.changed(label, before, after);
  }

  if (text && period) return `${text} ${capitalize(period)}`;
  return text ?? (period ? `${label}: ${period}` : null);
}

export function describePaymentPeriodChange(
  previous: TemplatePaymentPeriod,
  current: TemplatePaymentPeriod,
): string {
  return copy.paymentPeriod(periodLabel(previous), periodLabel(current));
}

export function describeNameChange(previous: string, current: string): string {
  return copy.name(previous, current);
}
