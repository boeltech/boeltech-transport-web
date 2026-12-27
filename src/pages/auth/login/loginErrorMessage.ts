/** Texto de una falla al entrar o en dos pasos. */
import { mapBackendError } from "@shared/utils/errorMapper";
import { authFunnelErrorMessage } from "../authFunnelErrors";
import { loginCopy as copy } from "./loginCopy";

const MINUTE_MS = 60_000;

/** `retryAfter` en ISO. Sin hora útil (pasada, o después de mañana) no la dice. */
export function accountLockedMessage(retryAfter: unknown): string {
  const until = typeof retryAfter === "string" ? Date.parse(retryAfter) : NaN;
  if (!(until > Date.now())) return copy.locked.unknown;

  const at = new Date(Math.ceil(until / MINUTE_MS) * MINUTE_MS);
  const time = [at.getHours(), at.getMinutes()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

  const day = new Date();
  if (at.toDateString() === day.toDateString()) return copy.locked.today(time);
  day.setDate(day.getDate() + 1);
  return at.toDateString() === day.toDateString()
    ? copy.locked.tomorrow(time)
    : copy.locked.unknown;
}

export function loginErrorMessage(error: unknown): string {
  if (!navigator.onLine) return copy.offline;
  const { code, details } = mapBackendError(error);
  switch (code) {
    case "INVALID_CREDENTIALS":
      return copy.invalidCredentials;
    case "ACCOUNT_LOCKED":
      return accountLockedMessage(details?.retry_after);
    case "MFA_INVALID":
      return copy.mfa.invalid;
    case "MFA_CHALLENGE_EXPIRED":
      return copy.mfa.expired;
    default:
      return authFunnelErrorMessage(error);
  }
}
