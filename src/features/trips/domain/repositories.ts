/**
 * Trip Domain Repositories
 * Clean Architecture - Domain Layer (Ports)
 *
 * Interfaces que definen los contratos de los repositorios.
 * Las implementaciones están en Infrastructure.
 *
 * Ubicación: src/features/trips/domain/repositories.ts
 */

import type { MappedActionResult, MappedSingleResult } from "@shared/api";
import type { ApprovalGuards, ApprovalReturnReasonCode } from "@features/approvals";
import type {
  Trip,
  TripListItem,
  // TripStop,
  TripCargo,
  TripExpense,
  CargoMovement,
  ExpensesSummary,
  TripInvoiceableSummary,
  TripOpsDaySummary,
} from "./entities";
import type {
  CreateTripInput,
  CreateTripWarning,
  CloneTripInput,
  UpdateTripInput,
  UpdateTripStatusInput,
  // CreateStopInput,
  // UpdateStopInput,
  CreateCargoInput,
  UpdateCargoInput,
  CreateCargoMovementInput,
  CompleteCargoMovementInput,
  UpdateCargoMovementStopInput,
  CreateExpenseInput,
  UpdateExpenseInput,
  PaginatedResult,
} from "./inputs";
import type { TripQueryParams } from "./queries";

// ============================================================================
// TRIP REPOSITORY
// ============================================================================

/**
 * Interfaz del repositorio de viajes
 */
export interface ITripRepository {
  /**
   * Lista viajes con filtros y paginación
   */
  findAll(params?: TripQueryParams): Promise<PaginatedResult<TripListItem>>;

  /**
   * Obtiene un viaje por ID con todas sus relaciones
   */
  findById(id: string): Promise<MappedSingleResult<Trip> | null>;

  /**
   * Crea un viaje completo con paradas, cargas y gastos
   * (Endpoint transaccional POST /trips/with-details)
   */
  create(input: CreateTripInput): Promise<{
    trip: Trip;
    summary: {
      tripId: string;
      tripCode: string;
      stopsCreated: number;
      cargosCreated: number;
      expensesCreated: number;
      finalStatus: string;
    };
    warnings?: Array<{
      code: string;
      message: string;
      vehicleId?: string;
      driverId?: string;
      conflictingTripId?: string;
      conflictingTripCode?: string;
    }>;
  }>;

  /**
   * Clona un viaje (whitelist ops/comercial en API).
   * `POST /trips/:tripId/clone` — misma forma de respuesta que create.
   */
  clone(
    sourceTripId: string,
    input: CloneTripInput,
  ): Promise<{
    trip: Trip;
    summary: {
      tripId: string;
      tripCode: string;
      stopsCreated: number;
      cargosCreated: number;
      expensesCreated: number;
      finalStatus: string;
    };
    warnings?: Array<{
      code: string;
      message: string;
      vehicleId?: string;
      driverId?: string;
      conflictingTripId?: string;
      conflictingTripCode?: string;
    }>;
  }>;

  /**
   * Actualiza un viaje existente
   */
  update(id: string, input: UpdateTripInput): Promise<MappedSingleResult<Trip>>;

  /**
   * Actualiza el estado de un viaje.
   * Confirm draft→scheduled (0071 E2) puede incluir warnings soft vs otros draft.
   */
  updateStatus(
    id: string,
    input: UpdateTripStatusInput,
  ): Promise<MappedSingleResult<Trip> & { warnings?: CreateTripWarning[] }>;

  /**
   * Elimina un viaje (solo drafts)
   */
  delete(id: string): Promise<void>;

  /**
   * Verifica si existe un viaje con el código dado
   */
  existsByCode(code: string): Promise<boolean>;

  /**
   * Totales del workbench Por facturar (ADR-0090).
   */
  getInvoiceableSummary(search?: string): Promise<TripInvoiceableSummary>;

  /** Resumen operativo del día CDMX (Inicio). */
  getOpsDaySummary(): Promise<TripOpsDaySummary>;
}

// ============================================================================
// CARGO REPOSITORY
// ============================================================================

/**
 * Interfaz del repositorio de cargas
 */
export interface ICargoRepository {
  /**
   * Obtiene todas las cargas de un viaje
   */
  findByTripId(tripId: string): Promise<MappedSingleResult<TripCargo[]>>;

  /**
   * Obtiene una carga por ID
   */
  findById(
    tripId: string,
    cargoId: string,
  ): Promise<MappedSingleResult<TripCargo | null>>;

  /**
   * Agrega una carga a un viaje
   */
  create(
    tripId: string,
    input: CreateCargoInput,
  ): Promise<MappedSingleResult<TripCargo>>;

  /**
   * Actualiza una carga
   */
  update(
    tripId: string,
    cargoId: string,
    input: UpdateCargoInput,
  ): Promise<MappedSingleResult<TripCargo>>;

  /**
   * Elimina una carga.
   * Meta M2 (`reason` / `expectedUpdatedAt`) va en el body del DELETE.
   */
  delete(
    tripId: string,
    cargoId: string,
    meta?: { reason?: string; expectedUpdatedAt?: string },
  ): Promise<MappedActionResult>;

  /**
   * Agrega un movimiento a una carga
   */
  addMovement(
    tripId: string,
    cargoId: string,
    input: CreateCargoMovementInput,
  ): Promise<MappedSingleResult<CargoMovement>>;

  /**
   * Marca un movimiento como completado
   */
  completeMovement(
    tripId: string,
    cargoId: string,
    movementId: string,
    input?: CompleteCargoMovementInput,
  ): Promise<MappedSingleResult<CargoMovement>>;

  /**
   * Reasigna la parada de un movimiento existente
   */
  reassignMovementStop(
    tripId: string,
    cargoId: string,
    movementId: string,
    input: UpdateCargoMovementStopInput,
  ): Promise<MappedSingleResult<CargoMovement>>;
}

// ============================================================================
// EXPENSE REPOSITORY
// ============================================================================

/**
 * Interfaz del repositorio de gastos
 */
export interface IExpenseRepository {
  /**
   * Obtiene todos los gastos de un viaje
   */
  findByTripId(tripId: string): Promise<MappedSingleResult<TripExpense[]>>;

  /**
   * Obtiene el resumen de gastos de un viaje
   */
  getSummary(tripId: string): Promise<MappedSingleResult<ExpensesSummary>>;

  /**
   * Obtiene un gasto por ID
   */
  findById(
    tripId: string,
    expenseId: string,
  ): Promise<MappedSingleResult<TripExpense | null>>;

  /**
   * Agrega un gasto a un viaje
   */
  create(
    tripId: string,
    input: CreateExpenseInput,
  ): Promise<MappedSingleResult<TripExpense>>;

  /**
   * Actualiza un gasto
   */
  update(
    tripId: string,
    expenseId: string,
    input: UpdateExpenseInput,
  ): Promise<MappedSingleResult<TripExpense>>;

  /**
   * Elimina un gasto
   */
  delete(tripId: string, expenseId: string): Promise<MappedActionResult>;

  /**
   * Aprueba un gasto
   */
  approve(
    tripId: string,
    expenseId: string,
    guards?: ApprovalGuards,
  ): Promise<MappedSingleResult<TripExpense>>;

  /**
   * Rechaza un gasto
   */
  reject(
    tripId: string,
    expenseId: string,
    reason: string,
    guards?: ApprovalGuards,
  ): Promise<MappedSingleResult<TripExpense>>;

  /**
   * Devuelve un gasto para corregir (ADR-0099); quien lo capturó lo reenvía al guardar.
   */
  returnForCorrection(
    tripId: string,
    expenseId: string,
    input: ReturnExpenseInput,
  ): Promise<MappedSingleResult<TripExpense>>;
}

export interface ReturnExpenseInput {
  reason: string;
  reasonCode: ApprovalReturnReasonCode;
  guards?: ApprovalGuards;
}
