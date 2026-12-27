/** Textos de falla que el acceso elige por código. */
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
    // El servidor no pudo consultar a Cloudflare: la salida es la misma.
    case "CAPTCHA_VERIFY_FAILED":
    case "CAPTCHA_NOT_CONFIGURED":
      return copy.captchaNotLoaded;
    default:
      return message;
  }
}
