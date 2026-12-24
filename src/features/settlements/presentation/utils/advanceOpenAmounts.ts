import type { DriverAdvance } from "../../domain/entities";

/** Entregado = monto original del anticipo. */
export function advanceDeliveredAmount(advance: DriverAdvance): number {
  return advance.amount;
}

/** Saldo = deuda real del operador; incluye lo reservado en pagos sin registrar. */
export function advanceBalance(advance: DriverAdvance): number {
  return advance.balanceRemaining;
}

/** Descontado = entregado − saldo: solo cuenta pagos ya registrados. */
export function advanceDeductedAmount(advance: DriverAdvance): number {
  return Math.max(0, advance.amount - advanceBalance(advance));
}

/** Reservado = comprometido en un pago pendiente de registrar. */
export function advanceReservedAmount(advance: DriverAdvance): number {
  return advance.reservedAmount ?? 0;
}

/** Disponible = saldo sin reservar; tope de las decisiones sobre el siguiente pago. */
export function advanceAvailableAmount(advance: DriverAdvance): number {
  return (
    advance.availableBalance ??
    Math.max(0, advance.balanceRemaining - advanceReservedAmount(advance))
  );
}

export function isAdvanceOpen(advance: DriverAdvance): boolean {
  return (
    advance.status === "disbursed" || advance.status === "partially_applied"
  );
}

/** Lo que descontaría el siguiente corte: el plan si lo hay, sin pasar de lo disponible. */
export function advanceNextDeductionAmount(advance: DriverAdvance): number {
  const available = advanceAvailableAmount(advance);
  const plan = advance.periodDeductionCap ?? 0;
  return plan > 0 ? Math.min(available, plan) : available;
}

/**
 * «Supera su pago»: el descuento del siguiente corte no cabe en el pago. Con una reserva viva el siguiente pago no descuenta el
 * anticipo, así que solo aplica sin reserva.
 */
export function advanceExceedsPayment(
  advance: DriverAdvance,
  paymentByEmployee?: ReadonlyMap<string, number>,
): boolean {
  const payment = paymentByEmployee?.get(advance.employeeId);
  return (
    payment != null &&
    isAdvanceOpen(advance) &&
    advanceReservedAmount(advance) === 0 &&
    advanceNextDeductionAmount(advance) > payment
  );
}
