/**
 * Guarda de sesión del cliente HTTP (H-4). Cada petición de empresa anota de
 * quién es la sesión al salir; si al volver, o al reenviarse, ya es de otra
 * persona, no se entrega ni se reenvía: queda pendiente. Rechazarla mostraría
 * los avisos de error de la cuenta anterior sobre la pantalla de la nueva.
 */
import type {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import { getStoredSessionIdentity } from "../sessionIdentity";

export type AuthScope = "platform" | "tenant";

export function resolveAuthScope(
  requestConfig: InternalAxiosRequestConfig,
): AuthScope {
  if (requestConfig.authScope === "platform") return "platform";
  if (requestConfig.authScope === "tenant") return "tenant";
  const url = requestConfig.url ?? "";
  if (url.includes("/platform/")) return "platform";
  return "tenant";
}

export function isPublicAuthPath(
  requestConfig: InternalAxiosRequestConfig,
): boolean {
  const url = requestConfig.url ?? "";
  return (
    url.includes("/auth/login") ||
    url.includes("/auth/register") ||
    url.includes("/auth/logout") ||
    url.includes("/auth/refresh") ||
    url.includes("/auth/forgot-password") ||
    url.includes("/auth/company-reminder") ||
    url.includes("/auth/reset-password") ||
    url.includes("/auth/verify-reset-token") ||
    url.includes("/auth/verify-email") ||
    url.includes("/auth/email-change/confirm") ||
    url.includes("/auth/mfa/verify") ||
    url.includes("/onboarding/") ||
    url.includes("/platform/auth/login") ||
    url.includes("/platform/auth/refresh") ||
    url.includes("/platform/auth/logout") ||
    url.includes("/platform/auth/mfa/verify")
  );
}

/**
 * Páginas públicas que no son de auth. Están fuera de `AuthProvider`: no se
 * desmontan al cambiar de cuenta, y su botón se quedaría cargando.
 */
const PUBLIC_PAGE_PATHS = [
  "/public/",
  "/invitations/verify",
  "/invitations/accept",
  "/tenant-activations/",
];

function isGuarded(config: InternalAxiosRequestConfig): boolean {
  const url = config.url ?? "";
  return (
    resolveAuthScope(config) === "tenant" &&
    !isPublicAuthPath(config) &&
    !PUBLIC_PAGE_PATHS.some((path) => url.includes(path))
  );
}

function isRead(config: InternalAxiosRequestConfig): boolean {
  const method = (config.method ?? "get").toLowerCase();
  return method === "get" || method === "head";
}

function currentIdentity(): string | null {
  // Vitest en Node no tiene Web Storage.
  if (typeof localStorage === "undefined") return null;
  return getStoredSessionIdentity();
}

/** Salió con una sesión y la guardada ya es de otra persona. */
export function isFromOtherSession(
  config: InternalAxiosRequestConfig | undefined,
): boolean {
  if (!config?.sessionIdentity) return false;
  const current = currentIdentity();
  return current !== null && current !== config.sessionIdentity;
}

/** Promesa que no se resuelve ni se rechaza: descarta la petición. */
export function discard(): Promise<never> {
  return new Promise<never>(() => {});
}

/** Va antes que el interceptor de errores, que quita `config` a los errores. */
export function setupSessionGuard(instance: AxiosInstance): () => void {
  const requestId = instance.interceptors.request.use((config) => {
    if (!isGuarded(config)) return config;
    if (isFromOtherSession(config)) return discard();
    config.sessionIdentity ??= currentIdentity() ?? undefined;
    // La api rechaza la escritura si la cookie es de otra persona (R-1). En
    // lecturas obligaría a una consulta previa de CORS por cada dirección.
    if (config.sessionIdentity && !isRead(config)) {
      config.headers.set("X-Session-Identity", config.sessionIdentity);
    }
    return config;
  });

  const responseId = instance.interceptors.response.use(
    (response) =>
      isFromOtherSession(response.config) ? discard() : response,
    (error: AxiosError) =>
      isFromOtherSession(error.config) ? discard() : Promise.reject(error),
  );

  return () => {
    instance.interceptors.request.eject(requestId);
    instance.interceptors.response.eject(responseId);
  };
}
