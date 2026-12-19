/**
 * Confirm PaymentIntent when tenant pay returns requires_action (3DS).
 * Never surfaces Stripe `error.message` to the account.
 */
import {
  getStripePromise,
  isStripePublishableConfigured,
} from "../../infrastructure/stripeClient";
import { billingCopy } from "../copy/billingCopy";

export interface ConfirmCardPaymentOptions {
  paymentMethodId?: string | null;
  returnUrl?: string;
}

export async function confirmCardPayment(
  clientSecret: string,
  options?: ConfirmCardPaymentOptions,
): Promise<{ ok: true } | { ok: false }> {
  try {
    if (!isStripePublishableConfigured()) {
      return { ok: false };
    }
    const stripe = await getStripePromise();
    if (!stripe) {
      return { ok: false };
    }
    const paymentMethod = options?.paymentMethodId?.trim();
    const returnUrl = options?.returnUrl?.trim();
    const data =
      paymentMethod || returnUrl
        ? {
            ...(paymentMethod ? { payment_method: paymentMethod } : {}),
            ...(returnUrl ? { return_url: returnUrl } : {}),
          }
        : undefined;
    const result = data
      ? await stripe.confirmCardPayment(clientSecret, data)
      : await stripe.confirmCardPayment(clientSecret);
    if (result.error) {
      return { ok: false };
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Compat: callers that still expect a message get the sanitized setupError. */
export async function confirmCardPaymentIfRequired(
  clientSecret: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await confirmCardPayment(clientSecret);
  if (result.ok) return result;
  return {
    ok: false,
    message: billingCopy.paymentMethods.setupError,
  };
}
