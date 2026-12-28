import { shouldAttachCartaPorte } from "@boeltech/cfdi-domain";
import type { TripStatusType } from "@features/trips/domain";
import {
  isServiceOnlyBillingScope,
  type InvoiceBillingScope,
} from "./entities";

/** Medio centavo: la misma tolerancia con la que el API decide si cambia la tarifa. */
const RATE_TOLERANCE = 0.005;
/** Reparto: conserva la comparación de siempre. */
const SPLIT_TOLERANCE = 0.01;

export interface FreightNoticeTrip {
  readonly status: TripStatusType;
  readonly baseRate: number;
}

export interface FreightRateNoticeInput {
  readonly billingScope: InvoiceBillingScope;
  /** Viajes de la factura: con más de uno, el API no toca la tarifa. */
  readonly tripCount: number;
  /** `undefined` mientras el viaje carga: no se anuncia un cambio sin conocer la tarifa. */
  readonly trip: FreightNoticeTrip | undefined;
  /** `undefined` si no hay línea de flete: así no se puede guardar. */
  readonly freightAmount: number | undefined;
}

export interface FreightRateNotice {
  /** `will_update`: guardar cambia la tarifa del viaje. `differs`: solo informa (reparto). */
  readonly kind: "will_update" | "differs";
  readonly currentRate: number;
  readonly freightAmount: number;
}

/**
 * Aviso previo a guardar o timbrar (HS-18). Mismas condiciones con las que el API
 * copia el flete a la tarifa del viaje: flete con Carta Porte, un solo viaje y no
 * cancelado.
 */
export function resolveFreightRateNotice({
  billingScope,
  tripCount,
  trip,
  freightAmount,
}: FreightRateNoticeInput): FreightRateNotice | null {
  if (!trip || isServiceOnlyBillingScope(billingScope)) return null;

  const currentRate = trip.baseRate;

  if (billingScope === "split_share") {
    const amount = freightAmount ?? 0;
    return currentRate > 0 && Math.abs(amount - currentRate) >= SPLIT_TOLERANCE
      ? { kind: "differs", currentRate, freightAmount: amount }
      : null;
  }

  if (
    !shouldAttachCartaPorte(billingScope) ||
    tripCount !== 1 ||
    trip.status === "cancelled" ||
    freightAmount === undefined ||
    Math.abs(freightAmount - currentRate) < RATE_TOLERANCE
  ) {
    return null;
  }
  return { kind: "will_update", currentRate, freightAmount };
}
