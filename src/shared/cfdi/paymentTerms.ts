import { PAYMENT_FORM_TO_BE_DEFINED } from "./pueCollection";

/**
 * HS-52 — la forma de pago según el método. De contado (PUE) lleva una forma real: «99» se guarda
 * mientras no se elige, pero en pantalla es un campo vacío. A crédito (PPD) lleva «99».
 */
const PUE_EXCLUDED_FORMS: readonly string[] = [PAYMENT_FORM_TO_BE_DEFINED];

/** Un cobro ya recibido tiene una forma real: «99» no se ofrece ni se acepta. */
export const RECEIVED_PAYMENT_EXCLUDED_FORMS = PUE_EXCLUDED_FORMS;

export function isRealPaymentForm(form: string): boolean {
  return form !== "" && form !== PAYMENT_FORM_TO_BE_DEFINED;
}

/** Forma guardada → valor del campo. */
export function toPaymentFormField(
  method: string | null | undefined,
  storedForm: string | null | undefined,
): string {
  if (method === "PPD") return storedForm || PAYMENT_FORM_TO_BE_DEFINED;
  return storedForm === PAYMENT_FORM_TO_BE_DEFINED ? "" : (storedForm ?? "");
}

/** Valor del campo → forma que se guarda en un borrador. */
export function toStoredPaymentForm(fieldValue: string): string {
  return fieldValue || PAYMENT_FORM_TO_BE_DEFINED;
}

/** Valor del campo al cambiar de método. */
export function paymentFormOnMethodChange(
  method: string,
  current: string | undefined,
): string {
  return method === "PPD"
    ? PAYMENT_FORM_TO_BE_DEFINED
    : toPaymentFormField(method, current);
}

/** Formas que no se ofrecen con el método. */
export function excludedPaymentForms(
  method: string | null | undefined,
): readonly string[] | undefined {
  return method === "PUE" ? PUE_EXCLUDED_FORMS : undefined;
}
