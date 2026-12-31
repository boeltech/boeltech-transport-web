/**
 * Trip Repository Implementation
 * Clean Architecture - Infrastructure Layer
 *
 * Implementa ITripRepository usando HTTP/REST.
 *
 * PATRÓN:
 * - Recibe Input en camelCase
 * - apiClient convierte automáticamente a snake_case
 * - Mappers convierten Response (snake_case) → Entity (camelCase)
 *
 * Ubicación: src/features/trips/infrastructure/repositories/TripRepository.ts
 */

import {
  apiClient,
  type ApiPaginatedResponse,
  type MappedSingleResult,
} from "@shared/api";
import type {
  CloneTripInput,
  CreateTripInput,
  ITripRepository,
  PaginatedResult,
  CreateTripWarning,
  UpdateTripInput,
  UpdateTripStatusInput,
} from "@features/trips/domain";
import type {
  Trip,
  TripListItem,
  TripInvoiceableSummary,
  TripOpsDaySummary,
  TripOpsDayTimeSource,
  TripQueryParams,
} from "@features/trips/domain";
import type { CreateTripResult } from "@features/trips/application/useCases/trip/CreateTripUseCase";
import type {
  ApiCreateTripResponse,
  ApiCreateTripWarning,
  ApiTripListItemResponse,
  ApiTripResponse,
} from "../api/api-types";
import {
  mapApiTripListItem,
  mapCreateTripResponse,
  mapTripResponse,
} from "../api/mappers";
import {
  formatTripApiValidationForUser,
  validateTripQueryApiPayload,
  validateUpdateTripStatusApiPayload,
} from "@features/trips/presentation/pages/create/validateTripApiPayload";

// ============================================================================
// CONSTANTS
// ============================================================================

const TRIPS_ENDPOINT = "/trips";

interface ApiInvoiceableSummaryResponse {
  data: {
    ready: number;
    proration_pending: number;
    blocked: number;
    total: number;
    ready_amount?: number;
  };
}

// ============================================================================
// REPOSITORY IMPLEMENTATION
// ============================================================================

export class TripRepository implements ITripRepository {
  /**
   * Lista viajes con filtros y paginación
   */
  async findAll(
    params?: TripQueryParams,
  ): Promise<PaginatedResult<TripListItem>> {
    const queryParams = this.buildQueryParams(params);
    const queryValidation = validateTripQueryApiPayload(queryParams);
    if (!queryValidation.ok) {
      throw new Error(
        formatTripApiValidationForUser(queryValidation.fieldErrors, 2),
      );
    }

    const response = await apiClient.get<
      ApiPaginatedResponse<ApiTripListItemResponse>
    >(TRIPS_ENDPOINT, { params: queryParams });

    return {
      data: response.data.map(mapApiTripListItem),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
    };
  }

  /**
   * Obtiene un viaje por ID
   */
  async findById(id: string): Promise<MappedSingleResult<Trip> | null> {
    try {
      const response = await apiClient.get<{ data: ApiTripResponse }>(
        `${TRIPS_ENDPOINT}/${id}`,
      );
      return mapTripResponse(response);
    } catch (error: unknown) {
      if (this.isNotFoundError(error)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Crea un viaje completo con paradas, cargas y gastos
   *
   * El Input va en camelCase, apiClient.post() convierte automáticamente
   * a snake_case con deepToSnake()
   */
  async create(input: CreateTripInput): Promise<CreateTripResult> {
    const response = await apiClient.post<ApiCreateTripResponse>(
      TRIPS_ENDPOINT,
      input, // ← camelCase, se convierte automáticamente a snake_case
    );

    return mapCreateTripResponse(response);
  }

  /**
   * Clona un viaje (`POST /trips/:id/clone`). Body camelCase → snake vía apiClient.
   */
  async clone(
    sourceTripId: string,
    input: CloneTripInput,
  ): Promise<CreateTripResult> {
    const response = await apiClient.post<ApiCreateTripResponse>(
      `${TRIPS_ENDPOINT}/${sourceTripId}/clone`,
      input,
    );

    return mapCreateTripResponse(response);
  }

  /**
   * Actualiza un viaje existente
   */
  async update(
    id: string,
    input: UpdateTripInput,
  ): Promise<MappedSingleResult<Trip>> {
    const response = await apiClient.put<{ data: ApiTripResponse }>(
      `${TRIPS_ENDPOINT}/${id}`,
      input, // ← camelCase, se convierte automáticamente
    );

    return mapTripResponse(response);
  }

  /**
   * Actualiza el estado de un viaje.
   * Confirm draft→scheduled (0071 E2) puede devolver warnings soft vs draft holds.
   */
  async updateStatus(
    id: string,
    input: UpdateTripStatusInput,
  ): Promise<MappedSingleResult<Trip> & { warnings?: CreateTripWarning[] }> {
    const statusValidation = validateUpdateTripStatusApiPayload(input);
    if (!statusValidation.ok) {
      throw new Error(
        formatTripApiValidationForUser(statusValidation.fieldErrors, 2),
      );
    }

    const response = await apiClient.patch<{
      data: ApiTripResponse;
      message?: string;
      warnings?: ApiCreateTripWarning[];
    }>(`${TRIPS_ENDPOINT}/${id}/status`, input);

    const mapped = mapTripResponse(response);
    const warnings = response.warnings?.map((warning) => ({
      code: warning.code,
      message: warning.message,
      vehicleId: warning.vehicle_id,
      driverId: warning.driver_id,
      trailerId: warning.trailer_id,
      conflictingTripId: warning.conflicting_trip_id,
      conflictingTripCode: warning.conflicting_trip_code,
    }));

    return {
      ...mapped,
      ...(warnings && warnings.length > 0 ? { warnings } : {}),
    };
  }

  /**
   * Elimina un viaje
   */
  async delete(id: string): Promise<void> {
    await apiClient.delete(`${TRIPS_ENDPOINT}/${id}`);
  }

  /**
   * Verifica si existe un viaje con el código dado
   */
  async existsByCode(code: string): Promise<boolean> {
    try {
      const response = await apiClient.get<{ exists: boolean }>(
        `${TRIPS_ENDPOINT}/check-code/${code}`,
      );
      return response.exists ?? false;
    } catch {
      return false;
    }
  }

  /**
   * Totales del workbench Por facturar (`GET /trips/invoiceable-summary`).
   */
  async getInvoiceableSummary(
    search?: string,
  ): Promise<TripInvoiceableSummary> {
    const response = await apiClient.get<ApiInvoiceableSummaryResponse>(
      `${TRIPS_ENDPOINT}/invoiceable-summary`,
      {
        params: search ? { search } : undefined,
      },
    );
    const data = response.data;
    return {
      ready: data.ready,
      prorationPending: data.proration_pending,
      blocked: data.blocked,
      total: data.total,
      readyAmount:
        typeof data.ready_amount === "number" && Number.isFinite(data.ready_amount)
          ? data.ready_amount
          : undefined,
    };
  }

  async getOpsDaySummary(): Promise<TripOpsDaySummary> {
    const response = await apiClient.get<{
      data: {
        counts: {
          departing: number;
          in_progress: number;
          overdue: number;
          arrived: number;
        };
        overdue_breakdown: {
          departure_late: number;
          arrival_late: number;
        };
        items?: Array<{
          id: string;
          trip_code: string;
          origin_city: string;
          destination_city: string;
          status: string;
          scheduled_departure: string | null;
          scheduled_arrival: string | null;
          actual_departure: string | null;
          actual_arrival: string | null;
          actual_departure_source?: TripOpsDayTimeSource | null;
          actual_arrival_source?: TripOpsDayTimeSource | null;
          delay_kind: "departure" | "arrival" | null;
          delay_ms: number | null;
          driver_full_name: string | null;
          vehicle_unit_number: string | null;
        }>;
        next_trip?: {
          id: string;
          trip_code: string;
          origin_city: string;
          destination_city: string;
          status: string;
          scheduled_departure: string | null;
          scheduled_arrival: string | null;
          actual_departure: string | null;
          actual_arrival: string | null;
          actual_departure_source?: TripOpsDayTimeSource | null;
          actual_arrival_source?: TripOpsDayTimeSource | null;
          delay_kind: "departure" | "arrival" | null;
          delay_ms: number | null;
          driver_full_name: string | null;
          vehicle_unit_number: string | null;
        };
        overdue_appointments?: {
          count: number;
          oldest_due_at: string | null;
          oldest_trip_id: string | null;
        };
      };
    }>(`${TRIPS_ENDPOINT}/ops-day-summary`);
    const data = response.data;
    const mapItem = (
      row: NonNullable<typeof data.items>[number],
    ): TripOpsDaySummary["items"][number] => ({
      id: row.id,
      tripCode: row.trip_code,
      originCity: row.origin_city ?? "",
      destinationCity: row.destination_city ?? "",
      status: row.status,
      scheduledDeparture: row.scheduled_departure,
      scheduledArrival: row.scheduled_arrival,
      actualDeparture: row.actual_departure,
      actualArrival: row.actual_arrival,
      actualDepartureSource: row.actual_departure_source,
      actualArrivalSource: row.actual_arrival_source,
      delayKind:
        row.delay_kind === "departure" || row.delay_kind === "arrival"
          ? row.delay_kind
          : null,
      delayMs:
        typeof row.delay_ms === "number" && Number.isFinite(row.delay_ms)
          ? Math.max(0, row.delay_ms)
          : null,
      driverFullName: row.driver_full_name,
      vehicleUnitNumber: row.vehicle_unit_number,
    });
    return {
      counts: {
        departing: data.counts.departing,
        inProgress: data.counts.in_progress,
        overdue: data.counts.overdue,
        arrived: data.counts.arrived,
      },
      overdueBreakdown: {
        departureLate: data.overdue_breakdown.departure_late,
        arrivalLate: data.overdue_breakdown.arrival_late,
      },
      items: (data.items ?? []).map(mapItem),
      ...(data.next_trip ? { nextTrip: mapItem(data.next_trip) } : {}),
      ...(data.overdue_appointments
        ? {
            overdueAppointments: {
              count: data.overdue_appointments.count,
              oldestDueAt: data.overdue_appointments.oldest_due_at,
              oldestTripId: data.overdue_appointments.oldest_trip_id,
            },
          }
        : {}),
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PRIVATE HELPERS
  // ══════════════════════════════════════════════════════════════════════════

  private buildQueryParams(params?: TripQueryParams): Record<string, unknown> {
    if (!params) return {};

    const query: Record<string, unknown> = {
      page: params.page ?? 1,
      limit: params.limit ?? 10,
    };

    if (params.sort?.field) {
      query.sort_by = params.sort.field;
      query.sort_order = params.sort.direction ?? "desc";
    }

    if (params.filters) {
      const {
        status,
        clientId,
        driverId,
        vehicleId,
        dateFrom,
        dateTo,
        search,
        opsDay,
      } = params.filters;

      // ops_day anula status / date_from / date_to en el API — no enviarlos.
      if (opsDay) {
        query.ops_day = opsDay;
      } else {
        if (status) query.status = Array.isArray(status) ? status : [status];
        if (dateFrom) query.date_from = dateFrom;
        if (dateTo) query.date_to = dateTo;
      }
      if (clientId) query.client_id = clientId;
      if (driverId) query.driver_id = driverId;
      if (vehicleId) query.vehicle_id = vehicleId;
      if (search) query.search = search;
      if (params.filters.requiresFiscalAttention === true) {
        query.requires_fiscal_attention = true;
      }
      if (params.filters.invoiceStatus) {
        query.invoice_status = params.filters.invoiceStatus;
      }
      if (params.filters.overdueOnly === true) {
        query.overdue_only = true;
      }
      if (params.filters.invoiceableOnly === true) {
        query.invoiceable = true;
      }
      if (params.filters.invoiceableBucket) {
        query.invoiceable_bucket = params.filters.invoiceableBucket;
      }
      if (params.filters.originBranchId) {
        query.origin_branch_id = params.filters.originBranchId;
      }
    }

    return query;
  }

  private isNotFoundError(error: unknown): boolean {
    if (error && typeof error === "object") {
      const axiosError = error as { response?: { status?: number } };
      return axiosError.response?.status === 404;
    }
    return false;
  }
}

// ============================================================================
// FACTORY & SINGLETON
// ============================================================================

export function createTripRepository(): ITripRepository {
  return new TripRepository();
}

export const tripRepository = new TripRepository();
