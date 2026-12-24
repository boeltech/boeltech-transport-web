import { isApiError } from "@shared/api/interceptors/error-handler";

/** `details.voided`: el error llegó después de anular el cobro, con cualquier código. */
export function isSaasInvoiceVoidedError(error: unknown): boolean {
  return isApiError(error) && error.details?.voided === true;
}
