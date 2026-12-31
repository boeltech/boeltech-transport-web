/**
 * Fetchers de canvas intake (ADR-0078 F2/F3).
 * GET /trips/corridors, GET /trips/route-estimate y PUT /trips/:id/stops.
 * Query params en snake_case (apiClient.get no convierte params).
 */
import { apiClient } from "@shared/api";
import type {
  ClientCorridor,
  CreateStopInput,
  OperationalCashReceipt,
  RouteEstimate,
  RouteEstimateParams,
  SetStopAppointmentInput,
  Trip,
  TripChangeMutationMeta,
  TripChangePreview,
  TripChangePolicyTypeKey,
} from "@features/trips/domain";
import type {
  ApiCreateTripWarning,
  ApiOperationalCashReceiptResponse,
  ApiTripResponse,
} from "./api-types";
import {
  mapApiCorridor,
  mapApiRouteEstimate,
  type ApiCorridorResponse,
  type ApiRouteEstimateResponse,
} from "./canvas-mappers";
import {
  mapApiOperationalCashReceipt,
  mapApiTrip,
  mapApiTripChangePreview,
  mapSettlementException,
} from "./mappers";

function withChangeMeta<T extends Record<string, unknown>>(
  body: T,
  meta?: TripChangeMutationMeta,
): T & Record<string, unknown> {
  if (!meta) return body;
  return {
    ...body,
    ...(meta.reason !== undefined ? { reason: meta.reason } : {}),
    ...(meta.expectedUpdatedAt !== undefined
      ? { expectedUpdatedAt: meta.expectedUpdatedAt }
      : {}),
    ...(meta.confirmLostAppointments ? { confirmLostAppointments: true } : {}),
  };
}

const CORRIDORS_ENDPOINT = "/trips/corridors";
const ROUTE_ESTIMATE_ENDPOINT = "/trips/route-estimate";

const DEFAULT_CORRIDORS_LIMIT = 10;

export const tripsApi = {
  async getCorridors(
    clientId: string,
    limit: number = DEFAULT_CORRIDORS_LIMIT,
  ): Promise<ClientCorridor[]> {
    const raw = await apiClient.get<{ data: ApiCorridorResponse[] }>(
      CORRIDORS_ENDPOINT,
      {
        params: {
          client_id: clientId,
          limit,
        },
      },
    );
    return (raw.data ?? []).map(mapApiCorridor);
  },

  async getRouteEstimate(
    params: RouteEstimateParams,
  ): Promise<RouteEstimate | null> {
    const query: Record<string, string> = {
      client_id: params.clientId,
    };
    if (params.corridorKey) {
      query.corridor_key = params.corridorKey;
    } else {
      if (params.originCity) query.origin_city = params.originCity;
      if (params.destinationCity) query.destination_city = params.destinationCity;
    }
    if (params.vehicleId) {
      query.vehicle_id = params.vehicleId;
    }

    const raw = await apiClient.get<{
      data: ApiRouteEstimateResponse | null;
      message?: string;
    }>(ROUTE_ESTIMATE_ENDPOINT, { params: query });

    if (raw.data == null) {
      return null;
    }
    return mapApiRouteEstimate(raw.data);
  },

  async replaceStops(
    tripId: string,
    stops: CreateStopInput[],
    meta?: TripChangeMutationMeta,
  ): Promise<Trip> {
    const raw = await apiClient.put<{
      data: { trip: ApiTripResponse };
      message?: string;
    }>(`/trips/${tripId}/stops`, withChangeMeta({ stops }, meta));
    return mapApiTrip(raw.data.trip);
  },

  /** Cambia solo la cita de una parada: no pasa por el motor de edición. */
  async setStopAppointment(
    tripId: string,
    stopId: string,
    input: SetStopAppointmentInput,
  ): Promise<void> {
    await apiClient.put(`/trips/${tripId}/stops/${stopId}/appointment`, input);
  },

  /** ADR-0093 — append-only mid-trip.
   * @deprecated E1 — path de producto = {@link replanStops}.
   */
  async appendStops(
    tripId: string,
    stops: CreateStopInput[],
    meta?: TripChangeMutationMeta,
  ): Promise<Trip> {
    const raw = await apiClient.post<{
      data: { trip: ApiTripResponse };
      message?: string;
    }>(`/trips/${tripId}/stops:append`, withChangeMeta({ stops }, meta));
    return mapApiTrip(raw.data.trip);
  },

  /** ADR-0093 E1 — replan de paradas pending (insert/modify/delete/reorder). */
  async replanStops(
    tripId: string,
    pendingStops: Array<CreateStopInput & { id?: string }>,
    meta?: TripChangeMutationMeta,
  ): Promise<Trip> {
    const raw = await apiClient.put<{
      data: { trip: ApiTripResponse };
      message?: string;
    }>(
      `/trips/${tripId}/stops:replan`,
      withChangeMeta({ pendingStops }, meta),
    );
    return mapApiTrip(raw.data.trip);
  },

  /** ADR-0093 — reasignación de flota (warnings soft vs draft: OC-D1 / F2). */
  async patchFleet(
    tripId: string,
    data: {
      vehicleId?: string;
      driverId?: string;
      trailers?: Array<{ trailerId: string; position: 1 | 2 }>;
      internalStaff?: Array<{
        employeeId: string;
        internalRole: "secondary_driver" | "helper";
        isPaymentResponsible?: boolean;
        paymentNotes?: string | null;
      }>;
      allowExpiredDocs?: boolean;
      /** Política B — odómetro unidad entrante → `start_mileage` (deepToSnake). */
      startMileage?: number;
    },
    meta?: TripChangeMutationMeta,
  ): Promise<{
    trip: Trip;
    warnings?: Array<{
      code: string;
      message: string;
      vehicleId?: string;
      driverId?: string;
      trailerId?: string;
      conflictingTripId?: string;
      conflictingTripCode?: string;
    }>;
  }> {
    const raw = await apiClient.patch<{
      data: { trip: ApiTripResponse };
      message?: string;
      warnings?: ApiCreateTripWarning[];
    }>(`/trips/${tripId}/fleet`, withChangeMeta(data, meta));

    const warnings = raw.warnings?.map((warning) => ({
      code: warning.code,
      message: warning.message,
      vehicleId: warning.vehicle_id,
      driverId: warning.driver_id,
      trailerId: warning.trailer_id,
      conflictingTripId: warning.conflicting_trip_id,
      conflictingTripCode: warning.conflicting_trip_code,
    }));

    return {
      trip: mapApiTrip(raw.data.trip),
      ...(warnings && warnings.length > 0 ? { warnings } : {}),
    };
  },

  /** ADR-0093 — mutar tarifa base. */
  async patchBaseRate(
    tripId: string,
    baseRate: number,
    meta?: TripChangeMutationMeta,
  ): Promise<Trip> {
    const raw = await apiClient.patch<{
      data: { trip: ApiTripResponse };
      message?: string;
    }>(`/trips/${tripId}/base-rate`, withChangeMeta({ baseRate }, meta));
    return mapApiTrip(raw.data.trip);
  },

  /**
   * M2 — vista previa del cambio (`POST …/changes:preview`).
   * Solo con motor encendido; con motor apagado la API responde 404.
   */
  async previewTripChange(
    tripId: string,
    input: {
      type: TripChangePolicyTypeKey | string;
      op?: "append" | "correct" | "delete";
      reason?: string;
      cargoId?: string;
    },
  ): Promise<TripChangePreview> {
    const raw = await apiClient.post<{
      data: {
        outcome: string;
        requires_reason: boolean;
        reason_code?: string;
        action?: string;
        effects?: Array<{ kind: string; target?: string; guidance?: string }>;
        stamping_state?: "in_progress" | "unresponsive" | null;
      };
      message?: string;
    }>(`/trips/${tripId}/changes:preview`, {
      change: {
        type: input.type,
        ...(input.op !== undefined ? { op: input.op } : {}),
        ...(input.reason !== undefined ? { reason: input.reason } : {}),
      },
      ...(input.cargoId !== undefined ? { cargoId: input.cargoId } : {}),
    });
    return mapApiTripChangePreview(raw.data);
  },

  /**
   * @deprecated ADR-0096 addendum — PATCH → 410. Usar createOperationalCashReceipt.
   */
  async patchOperationalCash(
    tripId: string,
    body: { amount: number; collectedAt?: string; note?: string },
  ): Promise<Trip> {
    const raw = await apiClient.patch<{
      data: { trip: ApiTripResponse };
      message?: string;
    }>(`/trips/${tripId}/operational-cash`, body);
    return mapApiTrip(raw.data.trip);
  },

  /**
   * ADR-0096 addendum — lista abonos del ledger.
   * `includeVoided` → `include_voided=true` (params no pasan por deepToSnake).
   */
  async listOperationalCashReceipts(
    tripId: string,
    options?: { includeVoided?: boolean },
  ): Promise<OperationalCashReceipt[]> {
    const raw = await apiClient.get<{
      data: ApiOperationalCashReceiptResponse[];
    }>(`/trips/${tripId}/operational-cash-receipts`, {
      params: {
        ...(options?.includeVoided ? { include_voided: true } : {}),
      },
    });
    return (raw.data ?? []).map(mapApiOperationalCashReceipt);
  },

  /** ADR-0096 addendum — registrar abono (delta). */
  async createOperationalCashReceipt(
    tripId: string,
    body: {
      amount: number;
      collectedAt?: string;
      note?: string;
      paymentInstrument?: "cash" | "transfer" | "check" | "other";
      reference?: string | null;
    },
  ): Promise<OperationalCashReceipt> {
    const raw = await apiClient.post<{
      data: ApiOperationalCashReceiptResponse;
      message?: string;
    }>(`/trips/${tripId}/operational-cash-receipts`, body);
    return mapApiOperationalCashReceipt(raw.data);
  },

  /** Excepción Sin factura (Con→Sin con paso, o fallback si el PUT exige solicitud). */
  async requestSinCfdiException(
    tripId: string,
    body: { reason: string },
  ): Promise<Trip["settlementException"]> {
    const raw = await apiClient.post<{
      data: NonNullable<ApiTripResponse["settlement_exception"]>;
    }>(`/trips/${tripId}/settlement-exception`, body);
    return mapSettlementException(raw.data);
  },

  async cancelSinCfdiException(
    tripId: string,
    requestId: string,
    body: { reason: string },
  ): Promise<Trip["settlementException"]> {
    const raw = await apiClient.post<{
      data: NonNullable<ApiTripResponse["settlement_exception"]>;
    }>(`/trips/${tripId}/settlement-exception/${requestId}/cancel`, body);
    return mapSettlementException(raw.data);
  },

  /** Sin factura → Con factura. */
  async regularizeSinCfdi(
    tripId: string,
    body: { reason: string },
  ): Promise<Trip> {
    const raw = await apiClient.post<{ data: ApiTripResponse }>(
      `/trips/${tripId}/settlement:regularize`,
      body,
    );
    return mapApiTrip(raw.data);
  },

  /** ADR-0096 addendum — anular abono. */
  async voidOperationalCashReceipt(
    tripId: string,
    receiptId: string,
    body: { reason: string },
  ): Promise<OperationalCashReceipt> {
    const raw = await apiClient.post<{
      data: ApiOperationalCashReceiptResponse;
      message?: string;
    }>(`/trips/${tripId}/operational-cash-receipts/${receiptId}/void`, body);
    return mapApiOperationalCashReceipt(raw.data);
  },
};
