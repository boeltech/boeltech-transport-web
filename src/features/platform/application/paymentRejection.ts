import { mapBackendError } from "@shared/utils/errorMapper";
import type { PaymentRejection } from "../domain/externalComplements";
import { mapPaymentRejection } from "../infrastructure/platformExternalComplementRead";

/** El rechazo de Registrar pago, con la pausa de la tarjeta si la hubo. */
export function readPaymentRejection(error: unknown): PaymentRejection {
  return mapPaymentRejection(mapBackendError(error));
}
