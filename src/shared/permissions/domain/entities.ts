/**
 * Permission Domain - Entities & Types
 * Clean Architecture - Domain Layer
 *
 * Define las entidades y tipos del sistema RBAC.
 * Esta capa NO tiene dependencias externas.
 *
 * Ubicación: src/shared/auth/domain/entities.ts
 */

import type { UserRole } from "@shared/constants/roles";

// ============================================================================
// MODULES - Módulos del sistema ERP
// ============================================================================

export const MODULES = [
  "dashboard",
  "trips",
  "trips_stops_fiscal",
  "trips_fiscal_edit",
  "trips_fleet_snapshot",
  "trips_trip_order",
  "trips_settlement",
  "operational_cash",
  "fiscal_policy",
  "vehicles",
  "trailers",
  "drivers",
  "clients",
  "branches",
  "employees",
  "maintenance",
  "fuel",
  "expenses",
  "finance_approvals",
  "finance",
  "invoices",
  "payroll",
  "payments",
  "reports",
  "users",
  "settings",
  "billing",
  "billing_service_concepts",
  "billing_transfer_notices",
  "audit_logs",
  "catalogs",
  "imports",
  "settlements",
  "approval_policies",
  "gps_tracking",
] as const;

export type Module = (typeof MODULES)[number];

// ============================================================================
// ACTIONS - Acciones disponibles
// ============================================================================

export const ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "updateStatus",
  "approve",
  "reject",
  "request",
  "void",
  "export",
  "import",
  "assign",
  "execute", // For special actions like "process payroll", "generate report"
  "admin", // Module admin config (e.g. GPS alert settings) — typically admin-only
] as const;

export type Action = (typeof ACTIONS)[number];

// ============================================================================
// PERMISSION - Permiso individual
// ============================================================================

/**
 * Permiso en formato string: "module.action"
 * @example "trips.create", "vehicles.delete"
 */
export type PermissionString = `${Module}.${Action}`;

/**
 * Permiso como objeto
 */
export interface Permission {
  readonly module: Module;
  readonly action: Action;
}

// ============================================================================
// USER PERMISSIONS - Permisos de un usuario
// ============================================================================

/**
 * Información de permisos de un usuario
 */
export interface UserPermissions {
  readonly userId: string;
  readonly role: UserRole;
  readonly permissions: PermissionString[];
  readonly customPermissions?: PermissionString[];
  readonly deniedPermissions?: PermissionString[];
}

// ============================================================================
// ROLE DEFINITION - Definición de un rol
// ============================================================================

/**
 * Definición completa de un rol
 */
export interface RoleDefinition {
  readonly role: UserRole;
  readonly name: string;
  readonly description: string;
  readonly permissions: PermissionString[];
  readonly inheritsFrom?: UserRole[];
}

// ============================================================================
// PERMISSION CHECK RESULT
// ============================================================================

/**
 * Resultado de verificación de permiso
 */
export interface PermissionCheckResult {
  readonly allowed: boolean;
  readonly reason?: "granted" | "denied" | "no_role" | "not_found";
  readonly source?: "role" | "custom" | "admin";
}

// ============================================================================
// PERMISSION CONTEXT STATE
// ============================================================================

/**
 * Estado del contexto de permisos
 */
export interface PermissionState {
  readonly role: UserRole | null;
  readonly permissions: PermissionString[];
  readonly isLoading: boolean;
  readonly isAuthenticated: boolean;
}
