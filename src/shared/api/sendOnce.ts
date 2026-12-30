import { getErrorMessage, isApiError } from "./interceptors/error-handler";

/**
 * Mutaciones que timbran, cancelan o registran dinero: se envían una vez, al pedirlas.
 * Sin red, React Query las dejaría en pausa y las mandaría solo al reconectar, aunque la
 * persona ya no esté en la pantalla. Va después de `...options` para que nadie lo cambie.
 */
export const SEND_ONCE = { networkMode: "always", retry: false } as const;

/** Sin respuesta del servidor: no se sabe si la operación se completó. */
export function isUnconfirmedRequest(error: unknown): boolean {
  return isApiError(error) && (error.isNetworkError || error.isTimeout);
}

export const UNCONFIRMED_REQUEST_COPY = {
  title: "No se confirmó la operación",
  description:
    "Falló la conexión y no sabemos si se completó. Revisa su estado antes de repetirla.",
} as const;

/** Título y texto del aviso, sin afirmar el resultado cuando no se conoce. */
export function describeSendOnceError(
  error: unknown,
  title: string,
): { title: string; description: string } {
  return isUnconfirmedRequest(error)
    ? UNCONFIRMED_REQUEST_COPY
    : { title, description: getErrorMessage(error) };
}
