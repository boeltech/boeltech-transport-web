/**
 * Trip Domain Rules
 * Clean Architecture - Domain Layer
 *
 * Reglas de negocio puras que definen el comportamiento del dominio.
 * Estas funciones NO tienen efectos secundarios y son fácilmente testeables.
 *
 * NOTA: El tripCode lo genera el BACKEND automáticamente.
 * No incluimos generateTripCode aquí.
 */

import type { DomainResult, ValidationResult } from "@shared/utils/errorMapper";
import {
  canTransitionTo as canTransitionToShared,
  canEditTrip as canEditTripShared,
  canAppendTripCargo as canAppendTripCargoShared,
  canAppendTripStops as canAppendTripStopsShared,
  canReplanPendingTripStops as canReplanPendingTripStopsShared,
  canReassignTripFleet as canReassignTripFleetShared,
  canMutateTripBaseRate as canMutateTripBaseRateShared,
  canManageTripExpenses as canManageTripExpensesShared,
  canCreateTripExpense as canCreateTripExpenseShared,
  canMutatePendingTripExpense as canMutatePendingTripExpenseShared,
  isTripExpensePostCloseWindowOpen as isTripExpensePostCloseWindowOpenShared,
  TRIP_EXPENSE_POST_CLOSE_WINDOW_DAYS,
  canDeleteTrip as canDeleteTripShared,
  canStartTrip as canStartTripShared,
  getAvailableTransitions as getAvailableTransitionsShared,
  isTerminalStatus as isTerminalStatusShared,
  calculateTotalCost as calculateTotalCostShared,
  shouldFlagFiscalAttentionAfterTripMutation as shouldFlagFiscalAttentionAfterTripMutationShared,
  type TripExpenseAccessInput,
  type TripExpenseMutateAccessInput,
  type ShouldFlagFiscalAttentionInput,
  type TripFiscalAttentionMutationKind,
} from "@boeltech/cfdi-domain";
import {
  StopStatus,
  TRIP_STATUS_LABELS,
  TripStatus,
  type TripStatusType,
} from "./enums";
import type { Trip, TripStop } from "./entities";
import type { UpdateTripInput } from "./inputs";

// ============================================================================
// STATUS TRANSITION VALIDATORS
// ============================================================================

/**
 * Valida si una transición de estado es válida
 */
export function validateStatusTransition(
  currentStatus: TripStatusType,
  newStatus: TripStatusType,
): ValidationResult {
  const allowedTransitions = getAvailableTransitionsShared(currentStatus);

  if (!allowedTransitions || allowedTransitions.length === 0) {
    return {
      success: false,
      error: {
        code: "STATUS_FINAL",
        message: `El estado "${getStatusLabel(currentStatus)}" es final y no puede cambiar`,
      },
    };
  }

  if (!canTransitionToShared(currentStatus, newStatus)) {
    return {
      success: false,
      error: {
        code: "INVALID_STATUS_TRANSITION",
        message: `No se puede cambiar de "${getStatusLabel(currentStatus)}" a "${getStatusLabel(newStatus)}"`,
      },
    };
  }

  return { success: true };
}

/**
 * Verifica si una transición de estado es válida (versión booleana)
 */
export function canTransitionTo(
  currentStatus: TripStatusType,
  newStatus: TripStatusType,
): boolean {
  return canTransitionToShared(currentStatus, newStatus);
}

/**
 * Verifica si un viaje puede ser editado
 * Solo viajes en draft o scheduled pueden editarse
 */
export function canEditTrip(status: TripStatusType): boolean {
  return canEditTripShared(status);
}

/** Acompañan al cambio, pero no son datos del viaje. */
const TRIP_UPDATE_META_KEYS: ReadonlySet<string> = new Set([
  "reason",
  "expectedUpdatedAt",
]);

/**
 * La clase de ruta se puede cambiar fuera de Reserva o Programado si es el único
 * dato del cambio (misma regla que el API; ahí se rechaza si ya hay liquidación
 * pagada). El API no revisa el viaje cancelado en este camino: se corta aquí.
 */
export function canUpdateOnlyTripRouteType(
  status: TripStatusType,
  data: UpdateTripInput,
): boolean {
  if (status === TripStatus.CANCELLED || data.routeType == null) return false;
  return Object.entries(data).every(
    ([key, value]) =>
      value === undefined ||
      key === "routeType" ||
      TRIP_UPDATE_META_KEYS.has(key),
  );
}

/** ADR-0093 — append carga (incluye in_progress). */
export function canAppendTripCargo(status: TripStatusType): boolean {
  return canAppendTripCargoShared(status);
}

/** ADR-0093 — append paradas (incluye in_progress).
 * @deprecated E1 — path de producto mid-trip = {@link canReplanPendingTripStops}.
 */
export function canAppendTripStops(status: TripStatusType): boolean {
  return canAppendTripStopsShared(status);
}

/** ADR-0093 E1 — replan de paradas pending (incluye in_progress). */
export function canReplanPendingTripStops(status: TripStatusType): boolean {
  return canReplanPendingTripStopsShared(status);
}

/** ADR-0093 — reasignar flota mid-trip / scheduled. */
export function canReassignTripFleet(status: TripStatusType): boolean {
  return canReassignTripFleetShared(status);
}

/** ADR-0093 — mutar base_rate mid-trip. */
export function canMutateTripBaseRate(status: TripStatusType): boolean {
  return canMutateTripBaseRateShared(status);
}

export type { ShouldFlagFiscalAttentionInput, TripFiscalAttentionMutationKind };

/** ADR-0093 — bandera fiscal tras mutación operativa. */
export function shouldFlagFiscalAttentionAfterTripMutation(
  input: ShouldFlagFiscalAttentionInput,
): boolean {
  return shouldFlagFiscalAttentionAfterTripMutationShared(input);
}

/**
 * Verifica si se pueden registrar o modificar gastos/costos del viaje en estados abiertos.
 * Incluye `in_progress` para captura operativa; excluye terminales.
 * Post-cierre: usar `canCreateTripExpense` / `canMutatePendingTripExpense`.
 */
export function canManageTripExpenses(status: TripStatusType): boolean {
  return canManageTripExpensesShared(status);
}

export { TRIP_EXPENSE_POST_CLOSE_WINDOW_DAYS };

export function isTripExpensePostCloseWindowOpen(
  closedAt: Date | string | null | undefined,
  now?: Date | string,
): boolean {
  return isTripExpensePostCloseWindowOpenShared(closedAt, now);
}

export function canCreateTripExpense(input: TripExpenseAccessInput): boolean {
  return canCreateTripExpenseShared(input);
}

export function canMutatePendingTripExpense(
  input: TripExpenseMutateAccessInput,
): boolean {
  return canMutatePendingTripExpenseShared(input);
}

/**
 * Verifica si un viaje puede ser eliminado
 * Solo viajes en draft pueden eliminarse
 */
export function canDeleteTrip(status: TripStatusType): boolean {
  return canDeleteTripShared(status);
}

/**
 * Verifica si un viaje puede iniciarse
 */
export function canStartTrip(status: TripStatusType): boolean {
  return canStartTripShared(status);
}

/**
 * Verifica si un viaje puede cancelarse
 */
export function canCancelTrip(status: TripStatusType): boolean {
  return (
    status === TripStatus.DRAFT ||
    status === TripStatus.SCHEDULED ||
    status === TripStatus.IN_PROGRESS
  );
}

/**
 * Verifica si un viaje está activo (puede ser modificado)
 */
export function isTripActive(status: TripStatusType): boolean {
  return status === TripStatus.SCHEDULED || status === TripStatus.IN_PROGRESS;
}

/**
 * Verifica si un viaje está en un estado terminal
 */
export function isTerminalStatus(status: TripStatusType): boolean {
  return isTerminalStatusShared(status);
}

/**
 * Obtiene los estados a los que puede transicionar un viaje
 */
export function getAvailableTransitions(
  currentStatus: TripStatusType,
): TripStatusType[] {
  return getAvailableTransitionsShared(currentStatus);
}

// ============================================================================
// MILEAGE CALCULATIONS
// ============================================================================

/**
 * Calcula la distancia recorrida
 */
export function calculateDistance(mileage: {
  start: number | null;
  end: number | null;
}): number | null {
  if (mileage.start === null || mileage.end === null) return null;
  return mileage.end - mileage.start;
}

/**
 * Valida que el kilometraje final sea mayor al inicial
 */
export function validateMileageRange(
  startMileage: number | null,
  endMileage: number,
): DomainResult<true> {
  if (startMileage !== null && endMileage < startMileage) {
    return {
      success: false,
      error: {
        code: "INVALID_MILEAGE",
        message: "El kilometraje final debe ser mayor o igual al inicial",
        field: "endMileage",
      },
    };
  }
  return { success: true, data: true };
}

// ============================================================================
// DURATION CALCULATIONS
// ============================================================================

/**
 * Calcula la duración del viaje en horas
 */
export function calculateTripDuration(trip: Trip): number | null {
  const start = trip.actualDeparture || trip.scheduledDeparture;
  const end = trip.actualArrival || trip.scheduledArrival;

  if (!start || !end) return null;

  const startDate = typeof start === "string" ? new Date(start) : start;
  const endDate = typeof end === "string" ? new Date(end) : end;

  const diffMs = endDate.getTime() - startDate.getTime();
  return diffMs / (1000 * 60 * 60); // Convertir a horas
}

// ============================================================================
// COST CALCULATIONS
// ============================================================================

/**
 * Calcula el costo total de un viaje
 */
export function calculateTotalCost(
  baseRate: number,
  fuelCost: number,
  tollCost: number,
  otherCosts: number,
): number {
  return calculateTotalCostShared(baseRate, fuelCost, tollCost, otherCosts);
}

// ============================================================================
// STOP RULES
// ============================================================================

/**
 * Obtiene las paradas ordenadas por sequenceOrder
 */
export function getOrderedStops(stops: readonly TripStop[]): TripStop[] {
  return [...stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
}

/**
 * Paradas con status `completed` (misma métrica que timeline de Seguimiento).
 */
export function countCompletedStops(stops: readonly TripStop[]): number {
  return stops.filter((stop) => stop.status === StopStatus.COMPLETED).length;
}

/**
 * Porcentaje de paradas completadas respecto al total de la ruta.
 * Alineado a `progress.percent_complete` del timeline de tracking.
 */
export function calculateStopsProgress(stops: TripStop[]): number {
  if (stops.length === 0) return 0;
  return Math.round((countCompletedStops(stops) / stops.length) * 100);
}

/**
 * Verifica si se pueden modificar las paradas de un viaje
 */
export function canModifyStops(status: TripStatusType): boolean {
  return status === TripStatus.DRAFT || status === TripStatus.SCHEDULED;
}

// ============================================================================
// BUSINESS VALIDATIONS
// ============================================================================

/**
 * Valida que la fecha de llegada sea posterior a la salida
 */
export function validateDateRange(
  departureDate: Date,
  arrivalDate: Date,
): DomainResult<true> {
  if (arrivalDate < departureDate) {
    return {
      success: false,
      error: {
        code: "INVALID_DATE_RANGE",
        message: "La fecha de llegada debe ser posterior a la salida",
        field: "arrivalDate",
      },
    };
  }
  return { success: true, data: true };
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Obtiene la etiqueta en español de un estado
 */
export function getStatusLabel(status: TripStatusType): string {
  return TRIP_STATUS_LABELS[status] || status;
}

/**
 * Verifica si un viaje está en un estado activo (no terminal)
 */
export function isActiveTrip(status: TripStatusType): boolean {
  return !isTerminalStatus(status);
}
