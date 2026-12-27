/**
 * Sesión abierta en otra empresa al querer entrar a `target`. Se compara con la
 * empresa de la sesión, no con la recordada en el dispositivo: aceptar una
 * invitación cambia la recordada sin cambiar de sesión.
 */
import { tokenStorage } from "@features/auth";
import { sessionIdentityOf } from "@features/auth/infrastructure/sessionIdentity";

export type OpenSession = {
  /** De quién es la sesión que se muestra. */
  identity: string;
  /** Empresa de la sesión: su nombre o, si no tiene, su identificador. */
  currentName: string;
  /** Identificador de la empresa a la que se quiere entrar. */
  target: string;
};

const LINK_COMPANY = /^[a-z0-9-]{3,50}$/;

const normalize = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase();

/** Identificador del enlace; `null` si no tiene ese formato. */
export function companyFromLink(raw: string | null): string | null {
  const company = normalize(raw);
  return LINK_COMPANY.test(company) ? company : null;
}

/** Identificador de la empresa de la sesión; `null` si no se puede leer. */
export function storedSessionCompany(): string | null {
  return normalize(tokenStorage.getUser()?.tenant?.subdomain) || null;
}

export function findOpenSession(target: string): OpenSession | null {
  if (!tokenStorage.hasSession()) return null;
  const user = tokenStorage.getUser();
  const identity = sessionIdentityOf(user);
  const company = storedSessionCompany();
  if (!user || !identity || !company || company === target) return null;
  return {
    identity,
    currentName: user.tenant.name?.trim() ? user.tenant.name : company,
    target,
  };
}
