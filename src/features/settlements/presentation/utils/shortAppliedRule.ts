/**
 * Addendum A1-3 (pedido 2026-12-05): «Regla aplicada» corta en «Por viajes», como el artboard
 * Detalle («Ruta con tarifa fija», «920 km × $3.00», «Mínimo garantizado»). La ruta y el
 * monto ya tienen su columna, así que no se repiten.
 */
import { formatKmTimesRateRule } from "./formatAppliedRuleKm";

export interface ShortRuleCopy {
  readonly kmTimesRate: (km: string, rate: string) => string;
  readonly fixedRoute: string;
  readonly fixedPerTrip: string;
  readonly percentOfFreight: (percent: string) => string;
  readonly minimumGuaranteed: string;
  readonly noRule: string;
  readonly noTripPay: string;
  readonly fallback: string;
}

const CORRIDOR_RE = /^\s*Corredor\s*:/i;
const FIXED_RE = /^\s*Tarifa fija\b/i;
const PERCENT_RE = /^\s*([\d.]+)\s*%\s*del flete/i;
const NO_TRIP_PAY_RE = /^\s*Sin pago por viaje/i;
const GENERIC_ROUTE_RE = /^\s*Ruta\s+[a-z_]+(\s+sin regla espec[ií]fica)?\s*$/i;

export function shortAppliedRule(
  details:
    | {
        distanceKm?: number | null;
        ratePerKm?: number | null;
        appliedRule?: string | null;
        minimumGuaranteedApplied?: boolean | null;
      }
    | null
    | undefined,
  formatRate: (rate: number) => string,
  copy: ShortRuleCopy,
): string {
  if (details?.minimumGuaranteedApplied) return copy.minimumGuaranteed;
  const rule = details?.appliedRule?.trim() ?? "";
  if (CORRIDOR_RE.test(rule)) return copy.fixedRoute;
  if (FIXED_RE.test(rule)) return copy.fixedPerTrip;
  const percent = rule.match(PERCENT_RE);
  if (percent?.[1]) return copy.percentOfFreight(percent[1]);
  if (NO_TRIP_PAY_RE.test(rule)) return copy.noTripPay;
  if (GENERIC_ROUTE_RE.test(rule)) return copy.noRule;
  return formatKmTimesRateRule({
    distanceKm: details?.distanceKm,
    ratePerKm: details?.ratePerKm,
    appliedRule: rule || null,
    formatRate,
    compose: copy.kmTimesRate,
    fallback: copy.fallback,
  });
}
