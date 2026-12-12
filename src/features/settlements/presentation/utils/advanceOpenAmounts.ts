import type { DriverAdvance } from "../../domain/entities";

/** Saldo visible en Abiertos (`availableBalance` si viene; si no, `balanceRemaining`). */
export function advanceVisibleBalance(advance: DriverAdvance): number {
  return advance.availableBalance ?? advance.balanceRemaining;
}

/** Entregado = monto original del anticipo. */
export function advanceDeliveredAmount(advance: DriverAdvance): number {
  return advance.amount;
}

/** Descontado = entregado − saldo visible. */
export function advanceDeductedAmount(advance: DriverAdvance): number {
  return Math.max(0, advance.amount - advanceVisibleBalance(advance));
}
