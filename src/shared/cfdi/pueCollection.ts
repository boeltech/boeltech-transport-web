/**
 * HS-51 — cobro de una factura PUE. `deadline` es el límite de la primera PUE de la cadena
 * (fecha civil de México, `YYYY-MM-DD`).
 */

type PuePhaseLike =
  | { readonly phase: "ok" }
  | { readonly phase: "in_term"; readonly deadline?: string }
  | { readonly phase: "approaching"; readonly deadline: string }
  | {
      readonly phase: "overdue_unpaid";
      readonly deadline: string;
      readonly deadlineFromOriginal?: boolean;
    };

export interface PueInvoiceLike {
  readonly paymentMethod: string;
  readonly paymentForm?: string | null;
  readonly totalPaid: number;
  readonly balanceDue: number;
  readonly pueCollection?: PuePhaseLike | null;
}

const MONEY_TOLERANCE = 0.009;

/** «99 · Por definir» en el catálogo de formas de pago del SAT. */
export const PAYMENT_FORM_TO_BE_DEFINED = "99";

/** Mes del límite, en minúsculas: «diciembre». */
export function pueDeadlineMonth(deadlineYmd: string): string {
  return new Date(`${deadlineYmd}T12:00:00Z`).toLocaleDateString("es-MX", {
    month: "long",
    timeZone: "UTC",
  });
}

/** PUE con una parte cobrada: no se registra otro cobro ni se sustituye. */
export function isPuePartiallyPaid(invoice: PueInvoiceLike): boolean {
  return (
    invoice.paymentMethod === "PUE" &&
    invoice.totalPaid > MONEY_TOLERANCE &&
    invoice.balanceDue > MONEY_TOLERANCE
  );
}

/** Límite ya vencido de una PUE sin cobros; `null` si sigue en plazo, tiene cobros o es PPD. */
export function closedPueDeadline(invoice: PueInvoiceLike): string | null {
  return invoice.paymentMethod === "PUE" &&
    invoice.totalPaid <= MONEY_TOLERANCE &&
    invoice.pueCollection?.phase === "overdue_unpaid"
    ? invoice.pueCollection.deadline
    : null;
}

/**
 * PUE corregida que nació con el plazo vencido: sustituye a otra PUE y ya dice la forma real, así
 * que lo que sigue es registrar el cobro (D33).
 */
export function isCorrectedPueToCollect(invoice: PueInvoiceLike): boolean {
  return (
    closedPueDeadline(invoice) !== null &&
    invoice.pueCollection?.phase === "overdue_unpaid" &&
    invoice.pueCollection.deadlineFromOriginal === true &&
    invoice.paymentForm !== PAYMENT_FORM_TO_BE_DEFINED
  );
}
