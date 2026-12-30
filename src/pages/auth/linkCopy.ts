/** Textos comunes de los enlaces por correo: activar, verificar y cambiar. */
import { authFunnelCopy } from "./authFunnelCopy";
import type { LinkFailure } from "./authFunnelErrors";

export const linkCopy = {
  loading: "Revisando el enlace…",
  deadTitle: "Este enlace ya no sirve",
  incomplete: {
    title: "Este enlace está incompleto",
    body: "Ábrelo de nuevo desde el correo que te enviamos.",
  },
  unavailable: {
    title: "No pudimos revisar el enlace",
    body: "Puede ser tu conexión o una falla nuestra. Intenta de nuevo en un momento.",
    retry: "Intentar de nuevo",
    /** Para el lector, si al reintentar vuelve a fallar. */
    stillFailing: "Todavía no pudimos revisarlo.",
  },
  /** Límite sin plazo comprobado; el de activar es de 1 minuto. */
  rateLimit: "Demasiados intentos. Espera unos minutos e intenta de nuevo.",
  login: "Iniciar sesión",
  backToLogin: "Volver a iniciar sesión",
  goAccount: "Ir a Mi cuenta",
  contactSupport: authFunnelCopy.helpLink,
} as const;

/** Aviso sobre el botón, al confirmar. */
export function confirmFailureMessage(
  failure: Exclude<LinkFailure, "dead">,
  rateLimit: string = linkCopy.rateLimit,
): string {
  switch (failure) {
    case "offline":
      return "No hay conexión. Revisa tu internet e intenta de nuevo.";
    case "limit":
      return rateLimit;
    case "server":
      return "No pudimos terminar. Es una falla nuestra: intenta de nuevo en un momento.";
  }
}
