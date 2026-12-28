/**
 * Texto en español del 401 que ya no tiene arreglo (la sesión se cerró).
 *
 * Solo cambia `message` del mismo error. El texto también queda registrado para
 * los traductores (`ApiError`, `errorMapper`), que leen el cuerpo del API y no
 * `message`.
 */

import type { AxiosError } from "axios";

export const SESSION_ENDED_MESSAGE =
  "Tu sesión terminó. Entra de nuevo para continuar.";
export const SESSION_CHANGED_MESSAGE =
  "Tu sesión cambió. Vuelve a iniciar sesión.";

/** El texto del API ya dice la causa, en español. */
const CODES_WITH_OWN_MESSAGE: ReadonlySet<string> = new Set([
  "MFA_INVALID",
  "INVALID_CURRENT_PASSWORD",
]);

const messageByError = new WeakMap<object, string>();

function resolveMessage(data: unknown): string | undefined {
  const body = data as { code?: unknown; error?: unknown } | null | undefined;
  const code = typeof body?.code === "string" ? body.code : "";
  if (CODES_WITH_OWN_MESSAGE.has(code)) {
    return typeof body?.error === "string" && body.error.trim()
      ? body.error
      : undefined;
  }
  return code === "SESSION_IDENTITY_MISMATCH"
    ? SESSION_CHANGED_MESSAGE
    : SESSION_ENDED_MESSAGE;
}

/** Devuelve el mismo objeto. Si no es un 401 con respuesta, no hace nada. */
export function markSessionEnded(error: AxiosError): AxiosError {
  if (error.response?.status !== 401) return error;
  const message = resolveMessage(error.response.data);
  if (message) {
    error.message = message;
    messageByError.set(error, message);
  }
  return error;
}

export function getSessionEndedMessage(error: unknown): string | undefined {
  return typeof error === "object" && error !== null
    ? messageByError.get(error)
    : undefined;
}
