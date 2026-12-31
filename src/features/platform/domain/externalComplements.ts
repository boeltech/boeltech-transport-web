/**
 * Complemento de pago que alguien hace a mano porque el depósito paga una factura a crédito hecha
 * por fuera, y pausa de la tarjeta cuando un depósito se rechaza. La API decide reglas y fechas.
 */

export type ExternalComplementStatus = "pending" | "due_soon" | "overdue" | "captured";

export interface ExternalComplementParty {
  name: string | null;
  rfc: string | null;
  postalCode: string | null;
  taxRegime: string | null;
  cfdiUse: string | null;
}

export interface ExternalComplementInvoice {
  invoiceId: string;
  folio: string | null;
  madeOutside: boolean;
  uuid: string | null;
  partiality: number | null;
  previousCents: number | null;
  paidCents: number | null;
  remainingCents: number | null;
  /** null = el sistema no lo tiene: está en el XML de la factura hecha por fuera. */
  tax: { baseCents: number; rate: number; amountCents: number } | null;
}

/** Con qué datos se hace. Los trae Registrar pago antes de que exista el pendiente, y el pendiente. */
export interface ExternalComplementBasis {
  receiverRfc: string;
  /** Solo las facturas a crédito de ese RFC. */
  amountCents: number;
  issuer: ExternalComplementParty | null;
  receiver: ExternalComplementParty | null;
  invoices: ExternalComplementInvoice[];
}

/** Uno por RFC receptor. */
export interface ExternalComplementPreview extends ExternalComplementBasis {
  invoiceIds: string[];
  /** El guardado al cerrar la factura; null = hay que preguntarlo. */
  responsibleName: string | null;
  /** «2027-01-05» */
  deadline: string | null;
  /** Negativo = ya venció. */
  daysLeft: number | null;
}

/** Lo que se dice del pendiente fuera de su hoja. */
export interface ExternalComplementBrief {
  id: string;
  status: ExternalComplementStatus;
  invoiceCount: number;
  responsibleName: string | null;
  /** Es quien cerró la factura: falta confirmar quién lo hace. */
  responsibleAssumed: boolean;
  deadline: string | null;
  /** 0 = vence hoy; null = ya tiene folio. */
  daysLeft: number | null;
}

/** Complemento que emitió el sistema para ese pago y se conserva junto con el hecho a mano. */
export interface CoexistingComplement {
  uuid: string;
  /** El guardado; el SAT se consulta al abrir la captura. */
  status: string;
  /** Monto y cobros, solo de ese pago. */
  amountCents: number;
  coveredFolios: string[];
  coveredInvoices: { chargeFolio: string | null; uuid: string | null; paidCents: number | null }[];
  /** Lo pagado de todas las facturas a crédito: los dos deben sumarlo. */
  creditPaidCents: number;
}

/** El que cubre el pago de un cobro. */
export interface ChargeExternalComplement extends ExternalComplementBrief {
  currentFolio: { uuid: string; issuedOn: string | null } | null;
  /** null = un solo complemento. */
  coexistsWith: CoexistingComplement | null;
}

/** Cómo está en el SAT el del sistema. */
export type CoexistingSatStatus = "valid" | "cancelled" | "in_process" | "unconfirmed";

/** El que quedó al registrar un pago. */
export interface RegisteredExternalComplement extends ExternalComplementBrief {
  joined: boolean;
}

export type ExternalFolioVoidCause = "capture_error" | "complement_invalid";

export interface ExternalComplementFolio {
  id: string;
  uuid: string;
  issuedOn: string | null;
  issuedByName: string | null;
  filesLocation: string | null;
  capturedByName: string | null;
  capturedAt: string | null;
}

export interface ExternalComplementDetail extends ExternalComplementBrief, ExternalComplementBasis {
  version: number;
  accountName: string | null;
  depositCents: number;
  productCodes: string[];
  payment: {
    paidAt: string | null;
    hasTime: boolean;
    satPaymentForm: string | null;
    currency: string;
    reference: string | null;
  };
  currentFolio: ExternalComplementFolio | null;
  /** null = un solo complemento. */
  coexistsWith: CoexistingComplement | null;
  /** El último que se quitó. null = ninguno. */
  removedFolio: { uuid: string; cause: ExternalFolioVoidCause } | null;
  /** Los del sistema ya cancelados que incluían estas facturas, mientras no haya otro vigente. */
  cancelledComplementUuids: string[];
  /** Folio que el nuevo debe sustituir (relación 04). Puede ser de uno anterior al último quitado. */
  replacesUuid: string | null;
  /** Primer día válido para la fecha de emisión. null = la API no lo manda. */
  issuedOnMin: string | null;
}

export interface CaptureExternalFolioPayload {
  complementId: string;
  expectedVersion: number;
  uuid: string;
  issuedOn: string;
  issuedByName: string;
  filesLocation: string;
  /** Lo que dice el complemento. Solo si el del sistema sigue vigente. */
  amountCents?: number;
}

export interface VoidExternalFolioPayload {
  complementId: string;
  folioId: string;
  expectedVersion: number;
  cause: ExternalFolioVoidCause;
  reason: string;
}

/** Pendientes de una cuenta, sin folio y primero el que vence antes. */
export interface AccountExternalComplements {
  open: number;
  overdue: number;
  items: { id: string; status: ExternalComplementStatus }[];
}

/** Cobros abiertos de la cuenta en pausa por un depósito rechazado. */
export interface AccountCardPauses {
  count: number;
  lastRejectedOn: string | null;
}

/** Por qué la tarjeta no cobra un cobro. */
export interface ChargeCardPause {
  origin: "rejected_deposit" | "transfer_notice";
  /** Día del rechazo. */
  pausedOn: string | null;
}

/** Un depósito rechazado: solo esa pausa se quita desde la consola. */
export function isPausedByRejection(pause: ChargeCardPause | null | undefined): boolean {
  return pause?.origin === "rejected_deposit";
}

export interface PaymentCardPause {
  pausedIds: string[];
  /** Ese intento sigue, pero no habrá otro. */
  inFlightIds: string[];
  failedIds: string[];
}

export const PAYMENT_SPLIT_REASONS = [
  "can_join",
  "folio_captured",
  "data_differs",
  "own_complement_exists",
] as const;
export type PaymentSplitReason = (typeof PAYMENT_SPLIT_REASONS)[number];

/** El complemento de la clave repetida. Con `can_join`, ya con los cobros de ahora. */
export interface PaymentSplitComplement {
  /** null = todavía no hay registro: nuestro complemento sigue en cola. */
  id: string | null;
  expectedVersion: number | null;
  responsibleName: string | null;
  responsibleAssumed: boolean;
  invoiceCount: number | null;
  amountCents: number | null;
  deadline: string | null;
  /** Folio del cobro cuyo complemento ya no emitirá el sistema. */
  replacedFolio: string | null;
}

export interface PaymentRejection {
  code: string;
  message: string;
  invoiceIds: string[];
  /** null = el rechazo no tocó la tarjeta. */
  pause: PaymentCardPause | null;
  /** Cuándo vence el complemento de ese depósito; null = no lleva. */
  deadline: string | null;
  /** Negativo = ya venció. */
  daysLeft: number | null;
  split: { reason: PaymentSplitReason; complement: PaymentSplitComplement | null } | null;
}

export const RESPONSIBLE_NAME_MIN = 3;
export const RESPONSIBLE_NAME_MAX = 120;

export function isResponsibleName(value: string): boolean {
  const { length } = value.trim();
  return length >= RESPONSIBLE_NAME_MIN && length <= RESPONSIBLE_NAME_MAX;
}

export const externalComplementQueryKeys = {
  all: () => ["platform", "external-complements"] as const,
  detail: (id: string) => ["platform", "external-complements", id] as const,
};
