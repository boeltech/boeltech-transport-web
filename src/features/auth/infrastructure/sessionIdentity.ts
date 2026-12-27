/**
 * Última persona con sesión en esta pestaña, como `tenantId:userId`. Va en
 * `sessionStorage` para durar lo mismo que los datos que la pestaña guarda ahí
 * («Cobros de hoy»): sobrevive a `/login`, a recargar y al cierre de sesión.
 */
import type { UserJSON } from "../domain";
import { tokenStorage } from "./storage/tokenStorage";

const LAST_IDENTITY_KEY = "erp_session_identity";

export function sessionIdentityOf(
  user: Pick<UserJSON, "id" | "tenant"> | null,
): string | null {
  return user?.tenant ? `${user.tenant.id}:${user.id}` : null;
}

/** La de la sesión guardada, que comparten todas las pestañas. */
export function getStoredSessionIdentity(): string | null {
  return sessionIdentityOf(tokenStorage.getUser());
}

export function getLastSessionIdentity(): string | null {
  return sessionStorage.getItem(LAST_IDENTITY_KEY);
}

export function rememberSessionIdentity(identity: string): void {
  sessionStorage.setItem(LAST_IDENTITY_KEY, identity);
}
