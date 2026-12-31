/**
 * Permission Domain - Role Permissions Matrix
 * Clean Architecture - Domain Layer
 *
 * Define los permisos de cada rol del sistema.
 * Esta es la "fuente de verdad" para los permisos.
 *
 * UPDATED: Now uses the 7 official English roles with Spanish labels
 *
 * Ubicación: src/shared/auth/domain/rolePermissions.ts
 */

import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLES,
  type UserRole,
} from "@shared/constants/roles";
import { type PermissionString, type RoleDefinition } from "./entities";

// ============================================================================
// ROLE DEFINITIONS
// ============================================================================

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  // ==========================================================================
  // ADMIN - Acceso total al sistema
  // ==========================================================================
  admin: {
    role: ROLES.ADMIN,
    name: ROLE_LABELS.admin,
    description: ROLE_DESCRIPTIONS.admin,
    permissions: [], // Admin tiene todos los permisos por defecto (manejado en rules)
  },

  // ==========================================================================
  // MANAGER - Gerente de operaciones
  // ==========================================================================
  manager: {
    role: ROLES.MANAGER,
    name: ROLE_LABELS.manager,
    description: ROLE_DESCRIPTIONS.manager,
    permissions: [
      // Dashboard
      "dashboard.read",

      // Viajes - Control total
      "trips.read",
      "trips.create",
      "trips.update",
      "trips.delete",
      "trips.updateStatus",
      "trips.execute", // ADR-0079: lockstep API tracking (false_trip_declared)
      "trips.approve",
      "trips.export",
      "trips_stops_fiscal.execute",
      "trips_fiscal_edit.execute",
      // Datos para Carta Porte del viaje — lockstep API trips_fleet_snapshot
      "trips_fleet_snapshot.read",
      "trips_fleet_snapshot.execute",
      // Orden de viaje operativa — lockstep API trips_trip_order
      "trips_trip_order.read",
      "trips_trip_order.execute",
      // Gobierno Sin factura — lockstep API trips_settlement / operational_cash / fiscal_policy
      "trips_settlement.request",
      "trips_settlement.update",
      "trips_settlement.approve",
      "operational_cash.create",
      "operational_cash.void",
      "fiscal_policy.read",

      // GPS monitoreo — lockstep API gps_tracking (admin = solo rol admin vía bypass)
      "gps_tracking.read",
      "gps_tracking.execute",

      // Vehículos - Control total
      "vehicles.read",
      "vehicles.create",
      "vehicles.update",
      "vehicles.delete",
      "vehicles.export",

      // Remolques - espejo vehicles (ADR-0077 D2)
      "trailers.read",
      "trailers.create",
      "trailers.update",
      "trailers.delete",
      "trailers.export",
      "trailers.execute",

      // Conductores - Control total
      "drivers.read",
      "drivers.create",
      "drivers.update",
      "drivers.delete",
      "drivers.assign",
      "drivers.updateStatus",
      "drivers.export",

      // Clientes - Control total
      "clients.read",
      "clients.create",
      "clients.update",
      "clients.delete",
      "clients.export",

      // Sucursales - Control total
      "branches.read",
      "branches.create",
      "branches.update",
      "branches.delete",
      "branches.export",

      // Empleados - Gestión
      "employees.read",
      "employees.create",
      "employees.update",
      "employees.export",

      // Mantenimiento - Control y aprobación
      "maintenance.read",
      "maintenance.create",
      "maintenance.update",
      "maintenance.delete",
      "maintenance.approve",
      "maintenance.export",

      // Combustible - Control y aprobación
      "fuel.read",
      "fuel.create",
      "fuel.update",
      "fuel.approve",
      "fuel.export",

      // Gastos - CRUD + aprobación (lockstep API expenses.*)
      "expenses.read",
      "expenses.create",
      "expenses.update",
      "expenses.delete",
      "expenses.approve",
      "expenses.export",

      // Aprobaciones centralizadas (hub /finance/approvals)
      "finance_approvals.read",
      "finance_approvals.update",

      // Finanzas — Cobros tab (lockstep API finance.read/create)
      "finance.read",
      "finance.create",

      // Facturas - Lectura
      "invoices.read",
      "invoices.create",
      "invoices.update",
      "invoices.delete",
      "invoices.execute",
      "invoices.export",

      // Nómina - Lectura
      "payroll.read",

      // Reportes - Todos
      "reports.read",
      "reports.create",
      "reports.export",
      "reports.execute",

      // Configuración - Lectura y actualización limitada
      "settings.read",
      "settings.update",

      // Servicios de cobro — lectura para precarga en facturas (write: admin/accountant)
      "billing_service_concepts.read",

      // Catalogs — consulta global + CRUD internos (import SAT solo plataforma)
      "catalogs.read",
      "catalogs.create",
      "catalogs.update",
      "catalogs.delete",

      // Import CSV maestros tenant (ADR-0074)
      "imports.read",
      "imports.execute",

      // Liquidaciones y compensación a operadores (ADR-0085 / F5 R1)
      // R1: Gerente autoriza; no arma (sin settlements.create).
      "settlements.read",
      "settlements.update",
      "settlements.delete",

      // Reglas de autorización (ADR-0099) — lockstep API; update solo admin
      "approval_policies.read",
    ],
  },

  // ==========================================================================
  // ACCOUNTANT - Contador (módulos financieros)
  // ==========================================================================
  accountant: {
    role: ROLES.ACCOUNTANT,
    name: ROLE_LABELS.accountant,
    description: ROLE_DESCRIPTIONS.accountant,
    permissions: [
      // Dashboard
      "dashboard.read",

      // Viajes - Solo lectura para contexto
      "trips.read",
      "trips.export",

      // Clientes - Lectura para facturación
      "clients.read",

      // Sucursales - Lectura para contexto administrativo
      "branches.read",

      // Empleados — lectura + update (F5 R4: CLABE/banco; field-guard en API)
      "employees.read",
      "employees.update",

      // Combustible - Control y aprobación
      "fuel.read",
      "fuel.update",
      "fuel.approve",
      "fuel.export",

      // Gastos - Control total
      "expenses.read",
      "expenses.create",
      "expenses.update",
      "expenses.delete",
      "expenses.approve",
      "expenses.export",

      // Aprobaciones centralizadas (hub /finance/approvals)
      "finance_approvals.read",
      "finance_approvals.update",

      // Finanzas — Cobros tab (lockstep API finance.read/create)
      "finance.read",
      "finance.create",

      // Facturas - Control total
      "invoices.read",
      "invoices.create",
      "invoices.update",
      "invoices.approve",
      "invoices.export",
      "invoices.execute", // Timbrado, envío

      // Edición fiscal post-cierre (RFC parada)
      "trips_stops_fiscal.execute",
      "trips_fiscal_edit.execute",
      // Datos para Carta Porte del viaje — lockstep API (refresco: admin/manager)
      "trips_fleet_snapshot.read",
      // Orden de viaje operativa — lockstep API (execute: no accountant)
      "trips_trip_order.read",
      // Gobierno Sin factura — regularizar y aprobar; no pedir
      "trips_settlement.update",
      "trips_settlement.approve",
      "operational_cash.create",
      "operational_cash.void",
      "fiscal_policy.read",

      // Configuración - Lectura (incluye settings/billing GET)
      "settings.read",

      // Servicios de cobro (ADR-0061) — lockstep API billing_service_concepts
      "billing_service_concepts.read",
      "billing_service_concepts.create",
      "billing_service_concepts.update",
      "billing_service_concepts.delete",

      // SaaS billing — read (accountant); update = admin only via isAdminRole bypass
      // Lockstep API PERMISSIONS.billing.update: ["admin"] (Stripe-A WS-A / ADR-0076 E6)
      "billing.read",

      // Avisos de transferencia de «Tu plan» — lockstep API billing_transfer_notices
      "billing_transfer_notices.read",
      "billing_transfer_notices.create",
      "billing_transfer_notices.update",

      // Nómina - Control total
      "payroll.read",
      "payroll.create",
      "payroll.update",
      "payroll.delete",
      "payroll.approve",
      "payroll.export",
      "payroll.execute", // Procesar nómina, generar recibos

      // Pagos - Control total
      "payments.read",
      "payments.create",
      "payments.update",
      "payments.delete",
      "payments.export",

      // Liquidaciones y compensación a operadores (ADR-0085)
      "settlements.read",
      "settlements.create",
      "settlements.update",
      "settlements.execute",

      // Reglas de autorización (ADR-0099) — lockstep API; update solo admin
      "approval_policies.read",

      // Reportes - Financieros
      "reports.read",
      "reports.create",
      "reports.export",
      "reports.execute",
    ],
  },

  // ==========================================================================
  // DISPATCHER - Despachador (coordinación de viajes)
  // ==========================================================================
  dispatcher: {
    role: ROLES.DISPATCHER,
    name: ROLE_LABELS.dispatcher,
    description: ROLE_DESCRIPTIONS.dispatcher,
    permissions: [
      // Dashboard
      "dashboard.read",

      // Viajes - Control total de coordinación
      "trips.read",
      "trips.create",
      "trips.update",
      "trips.updateStatus",
      "trips.execute", // ADR-0079: lockstep API tracking (false_trip_declared)
      "trips.assign",
      "trips.export",
      // Datos para Carta Porte del viaje — lockstep API (refresco: admin/manager)
      "trips_fleet_snapshot.read",
      // Orden de viaje operativa — lockstep API trips_trip_order
      "trips_trip_order.read",
      "trips_trip_order.execute",
      // Gobierno Sin factura — pedir y registrar abono; no anular ni aprobar
      "trips_settlement.request",
      "operational_cash.create",

      // GPS monitoreo — lockstep API gps_tracking (mapa; sin execute)
      "gps_tracking.read",

      // Vehículos - Lectura y disponibilidad
      "vehicles.read",

      // Remolques - Lectura (+ status vía execute en API)
      "trailers.read",
      "trailers.execute",

      // Conductores - Lectura, asignación y estado
      "drivers.read",
      "drivers.assign",
      "drivers.updateStatus",

      // Clientes - Lectura para contexto de viajes
      "clients.read",

      // Sucursales - Lectura para coordinación operativa
      "branches.read",

      // Facturas - Lectura para prefill y contexto
      "invoices.read",

      // Reportes - Reportes de viajes
      "reports.read",
    ],
  },

  // ==========================================================================
  // OPERATOR - Operador (operaciones administrativas diarias)
  // ==========================================================================
  operator: {
    role: ROLES.OPERATOR,
    name: ROLE_LABELS.operator,
    description: ROLE_DESCRIPTIONS.operator,
    permissions: [
      // Dashboard
      "dashboard.read",

      // Viajes - CRUD completo + actualización de estado
      "trips.read",
      "trips.create",
      "trips.update",
      "trips.updateStatus",
      "trips.execute", // ADR-0079: lockstep API tracking (false_trip_declared)
      "trips.export",
      // Orden de viaje operativa — lockstep API trips_trip_order
      "trips_trip_order.read",
      "trips_trip_order.execute",
      // Gobierno Sin factura — pedir y registrar abono; no anular ni aprobar
      "trips_settlement.request",
      "operational_cash.create",

      // Vehículos - Lectura
      "vehicles.read",

      // Remolques - Lectura (+ status)
      "trailers.read",
      "trailers.execute",

      // Conductores - Lectura + cambio de estado
      "drivers.read",
      "drivers.updateStatus",

      // Clientes - Lectura
      "clients.read",

      // Sucursales - Gestión operativa
      "branches.read",
      "branches.create",
      "branches.update",

      // Mantenimiento - CRUD
      "maintenance.read",
      "maintenance.create",
      "maintenance.update",
      "maintenance.export",

      // Combustible - CRUD
      "fuel.read",
      "fuel.create",
      "fuel.update",
      "fuel.export",

      // Gastos - CRUD
      "expenses.read",
      "expenses.create",
      "expenses.update",
      "expenses.export",

      // Reportes - Lectura limitada
      "reports.read",
    ],
  },

  // ==========================================================================
  // DRIVER - Conductor (app Android, solo sus viajes)
  // ==========================================================================
  driver: {
    role: ROLES.DRIVER,
    name: ROLE_LABELS.driver,
    description: ROLE_DESCRIPTIONS.driver,
    permissions: [
      // Dashboard - Vista básica
      "dashboard.read",

      // Viajes - Solo lectura y actualización de estado de sus viajes
      "trips.read",
      "trips.updateStatus", // Iniciar y completar su propio viaje
      "trips.execute", // ADR-0079: lockstep API tracking (false_trip_declared)

      // Vehículos - Lectura del vehículo asignado
      "vehicles.read",

      // Remolques - Lectura (pool de flota)
      "trailers.read",
    ],
  },

  // ==========================================================================
  // CLIENT - Cliente externo (acceso limitado)
  // ==========================================================================
  client: {
    role: ROLES.CLIENT,
    name: ROLE_LABELS.client,
    description: ROLE_DESCRIPTIONS.client,
    permissions: [
      // Dashboard - Vista limitada
      "dashboard.read",

      // Viajes - Solo lectura de sus propios viajes
      "trips.read",

      // Facturas - lectura alineada con PERMISSIONS.invoices.read en API
      "invoices.read",
    ],
  },
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Obtiene los permisos de un rol
 */
export function getPermissionsForRole(role: UserRole): PermissionString[] {
  const definition = ROLE_DEFINITIONS[role];
  if (!definition) return [];
  return [...definition.permissions];
}

/**
 * Obtiene la definición de un rol
 */
export function getRoleDefinition(role: UserRole): RoleDefinition | undefined {
  return ROLE_DEFINITIONS[role];
}

/**
 * Obtiene el nombre legible de un rol (en español)
 */
export function getRoleName(role: UserRole): string {
  return ROLE_DEFINITIONS[role]?.name ?? role;
}

/**
 * Obtiene la descripción de un rol (en español)
 */
export function getRoleDescription(role: UserRole): string {
  return ROLE_DEFINITIONS[role]?.description ?? "";
}

/**
 * Obtiene todos los roles disponibles
 */
export function getAllRoles(): UserRole[] {
  return Object.keys(ROLE_DEFINITIONS) as UserRole[];
}

/**
 * Obtiene roles que pueden ser asignados (excluye admin por seguridad)
 */
export function getAssignableRoles(): UserRole[] {
  return getAllRoles().filter((role) => role !== ROLES.ADMIN);
}

/**
 * Verifica si un rol existe
 */
export function isValidRole(role: string): role is UserRole {
  return role in ROLE_DEFINITIONS;
}
