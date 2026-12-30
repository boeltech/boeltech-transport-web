/** Fallas del acceso: textos por código y qué pasó con un enlace. */
import type { TurnstileProblem } from "@shared/ui/turnstile/useTurnstileToken";
import { mapBackendError } from "@shared/utils/errorMapper";
import { authFunnelCopy as copy } from "./authFunnelCopy";

export function authFunnelCaptchaMessage(problem: TurnstileProblem): string {
  return problem === "interactive"
    ? copy.captchaRequired
    : copy.captchaNotLoaded;
}

export function authFunnelErrorMessage(
  error: unknown,
  /** Plazo de la pantalla; por omisión, el del acceso. */
  rateLimit: string = copy.rateLimit,
): string {
  const { code, message } = mapBackendError(error);
  switch (code) {
    case "RATE_LIMIT_EXCEEDED":
      return rateLimit;
    case "CAPTCHA_REQUIRED":
      return copy.captchaRequired;
    case "CAPTCHA_INVALID":
      return copy.captchaRejected;
    case "CAPTCHA_VERIFY_FAILED":
    case "CAPTCHA_NOT_CONFIGURED":
      return copy.captchaUnavailable;
    default:
      return message;
  }
}

/**
 * El servidor rechazó el enlace. Con falla de red, espera, límite o error del
 * servidor, el enlace puede seguir sirviendo.
 */
export function isDeadLinkError(error: unknown): boolean {
  const status = mapBackendError(error).statusCode ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/**
 * Por qué no se pudo con un enlace de correo:
 * - `dead`: ya no sirve.
 * - `offline`: no hubo respuesta a tiempo; no se sabe si llegó.
 * - `limit`: demasiados intentos.
 * - `server`: falla nuestra.
 */
export type LinkFailure = "dead" | "offline" | "limit" | "server";

export function linkFailure(error: unknown): LinkFailure {
  if (isDeadLinkError(error)) return "dead";
  const { statusCode } = mapBackendError(error);
  // 0: sin red o tiempo agotado.
  if (statusCode === 0 || statusCode === 408) return "offline";
  return statusCode === 429 ? "limit" : "server";
}
