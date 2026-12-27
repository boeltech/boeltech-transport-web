/** Fallas de un envío a ventas: las comparten el formulario y la corrección. */
import { ApiError } from "@shared/api/interceptors/error-handler";

/**
 * El correo pudo haber salido: el navegador o la api dejaron de esperar, o
 * contestó el balanceador (sin código) en lugar de la api.
 */
export function isUnconfirmed(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 504 ||
      ([502, 503].includes(error.status) && !error.code) ||
      error.code === "TIMEOUT" ||
      error.code === "NETWORK_ERROR")
  );
}

export type SalesContactFailureKind =
  | "unconfirmed"
  | "rateLimit"
  | "captchaRejected"
  | "generic";

export function salesContactFailureKind(
  error: unknown,
): SalesContactFailureKind {
  if (isUnconfirmed(error)) return "unconfirmed";
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === "RATE_LIMIT_EXCEEDED") return "rateLimit";
  if (code === "CAPTCHA_REQUIRED" || code === "CAPTCHA_INVALID") {
    return "captchaRejected";
  }
  return "generic";
}

export function scrollToCenter(element: Element | null | undefined) {
  element?.scrollIntoView({
    block: "center",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}
