import { tripFiscalCopy } from "../../copy/tripFiscalCopy";

const copy = tripFiscalCopy.postClose.correctCargo;

/**
 * «Dónde fue» de solo lectura al corregir una carga ya cerrada (M-3).
 * Con los dos movimientos resueltos: «A → B». Si falta uno, nombra el que sí se conoce
 * en vez de caer al texto genérico sin parada.
 */
export function resolveCargoWhereLabel(
  pickupLabel: string | null,
  deliveryLabel: string | null,
): string {
  if (pickupLabel && deliveryLabel) {
    return copy.whereArrow(pickupLabel, deliveryLabel);
  }
  if (pickupLabel) return copy.wherePickupOnly(pickupLabel);
  if (deliveryLabel) return copy.whereDeliveryOnly(deliveryLabel);
  return copy.whereReadonly;
}
