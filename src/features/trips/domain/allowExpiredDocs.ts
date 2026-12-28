/**
 * Permiso «Permitir documentación vencida» (ADR-0066): los mismos roles que acepta el API.
 * `operator` no lo tiene, aunque pueda crear o clonar viajes.
 */
import { ROLES, type UserRole } from "@shared/constants/roles";

const ALLOW_EXPIRED_DOCS_ROLES: ReadonlySet<UserRole> = new Set([
  ROLES.ADMIN,
  ROLES.MANAGER,
  ROLES.DISPATCHER,
]);

export function canAllowExpiredDocs(role: string | null | undefined): boolean {
  return role != null && ALLOW_EXPIRED_DOCS_ROLES.has(role as UserRole);
}
