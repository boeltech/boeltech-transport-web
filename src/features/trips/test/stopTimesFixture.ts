/**
 * Respuestas de la API con `times`, para un viaje inventado de cuatro paradas.
 * México es UTC-6: 10:15 local = 16:15Z.
 */
import type {
  ApiStopTime,
  ApiStopTimeCorrection,
  ApiStopTimeReport,
  ApiStopTimes,
} from "../infrastructure/api/stop-times-mappers";
import type { ApiStopResponse } from "../infrastructure/api/api-types";
import type {
  ApiTrackingEventResponse,
  ApiTrackingTimelineResponse,
} from "../infrastructure/api/tracking-types";

export const TRIP_ID = "550e8400-e29b-41d4-a716-446655440100";
export const STOP_IDS = {
  origin: "550e8400-e29b-41d4-a716-446655440101",
  second: "550e8400-e29b-41d4-a716-446655440102",
  third: "550e8400-e29b-41d4-a716-446655440103",
  destination: "550e8400-e29b-41d4-a716-446655440104",
} as const;
export const REPORT_IDS = {
  pending: "550e8400-e29b-41d4-a716-446655440201",
  repeated: "550e8400-e29b-41d4-a716-446655440202",
} as const;

/** «10:15» del 12 de enero de 2027 en México. */
export function mx(clock: string, day = "2027-01-12"): string {
  return new Date(`${day}T${clock}:00-06:00`).toISOString();
}

export function apiCorrection(
  overrides: Partial<ApiStopTimeCorrection> = {},
): ApiStopTimeCorrection {
  return {
    allowed: true,
    blocked_reason: null,
    carta_porte_notice: false,
    min_at: null,
    min_from: null,
    max_at: null,
    max_from: null,
    ...overrides,
  };
}

export const EMPTY_TIME: ApiStopTime = {
  at: null,
  source: null,
  event_id: null,
  registered_by_name: null,
  correction: null,
  report: null,
};

export function registeredTime(
  clock: string,
  registeredBy: string,
  overrides: Partial<ApiStopTime> = {},
): ApiStopTime {
  return {
    at: mx(clock),
    source: "registered",
    event_id: `event-${clock}`,
    registered_by_name: registeredBy,
    correction: apiCorrection(),
    report: null,
    ...overrides,
  };
}

/** Llegada a la parada 3: 10:15, anterior a la salida de la 2 (10:30). */
export function pendingReport(
  overrides: Partial<ApiStopTimeReport> = {},
): ApiStopTimeReport {
  return {
    id: REPORT_IDS.pending,
    status: "pending",
    reported_at: mx("10:15"),
    reported_by_name: "Darío Montes",
    latitude: 19.4,
    longitude: -99.1,
    can_resolve: true,
    can_accept: false,
    conflict: {
      reason: "before_previous",
      stop_id: STOP_IDS.second,
      stop_name: "Bodega Lindero",
      kind: "departure",
      at: mx("10:30"),
    },
    correction: apiCorrection({
      min_at: mx("10:30"),
      min_from: {
        stop_id: STOP_IDS.second,
        stop_name: "Bodega Lindero",
        kind: "departure",
      },
    }),
    ...overrides,
  };
}

export function repeatedReport(): ApiStopTimeReport {
  return {
    ...pendingReport(),
    id: REPORT_IDS.repeated,
    status: "repeated",
    reported_at: mx("09:05"),
    conflict: null,
    correction: null,
  };
}

export function apiStop(
  overrides: Partial<ApiStopResponse> = {},
): ApiStopResponse {
  const times = overrides.times;
  return {
    id: STOP_IDS.origin,
    tenant_id: "tenant-1",
    trip_id: TRIP_ID,
    sequence_order: 1,
    stop_type: ["waypoint"],
    address: "Calle Inventada 100",
    city: "Ciudad Inventada",
    state: "Querétaro",
    postal_code: "76000",
    latitude: null,
    longitude: null,
    location_name: "Planta Cobre",
    contact_name: null,
    contact_phone: null,
    estimated_arrival: null,
    actual_arrival: times?.arrival.at ?? null,
    estimated_departure: null,
    actual_departure: times?.departure.at ?? null,
    status: "pending",
    notes: null,
    id_ubicacion: null,
    street: null,
    exterior_number: null,
    interior_number: null,
    colonia: null,
    reference: null,
    rfc_remitente_destinatario: null,
    nombre_remitente_destinatario: null,
    distance_from_previous_km: null,
    created_at: mx("05:00"),
    updated_at: mx("05:00"),
    ...overrides,
  };
}

type StopKey = keyof typeof STOP_IDS;

/** Viaje en ruta a las 11:40, como lo recibe la oficina. */
export function inRouteTimes(): Record<StopKey, ApiStopTimes> {
  return {
    origin: {
      arrival: registeredTime("06:20", "Darío Montes", {
        correction: apiCorrection({ max_at: mx("07:30") }),
      }),
      departure: registeredTime("07:30", "Tomás Vega", {
        correction: apiCorrection({
          min_at: mx("06:20"),
          max_at: mx("09:25"),
          carta_porte_notice: true,
        }),
      }),
    },
    second: {
      arrival: registeredTime("09:25", "Irene Salas", {
        correction: apiCorrection({ min_at: mx("07:30"), max_at: mx("10:30") }),
        report: repeatedReport(),
      }),
      departure: registeredTime("10:30", "Irene Salas", {
        correction: apiCorrection({ min_at: mx("09:25") }),
      }),
    },
    third: {
      arrival: { ...EMPTY_TIME, report: pendingReport() },
      departure: EMPTY_TIME,
    },
    destination: { arrival: EMPTY_TIME, departure: EMPTY_TIME },
  };
}

export function apiStops(
  times: Record<StopKey, ApiStopTimes>,
  tripStatus: "in_progress" | "completed" = "in_progress",
): ApiStopResponse[] {
  const done = tripStatus === "completed" ? "completed" : null;
  return [
    apiStop({
      id: STOP_IDS.origin,
      stop_type: ["origin", "pickup"],
      location_name: "Planta Cobre",
      status: "completed",
      times: times.origin,
    }),
    apiStop({
      id: STOP_IDS.second,
      sequence_order: 2,
      stop_type: ["waypoint", "delivery"],
      location_name: "Bodega Lindero",
      status: "completed",
      distance_from_previous_km: 110,
      times: times.second,
    }),
    apiStop({
      id: STOP_IDS.third,
      sequence_order: 3,
      stop_type: ["waypoint", "delivery"],
      location_name: "Almacén Sauce",
      status: done ?? "in_progress",
      distance_from_previous_km: 25,
      times: times.third,
    }),
    apiStop({
      id: STOP_IDS.destination,
      sequence_order: 4,
      stop_type: ["destination", "delivery"],
      location_name: "CEDIS Tres Palmas",
      status: done ?? "pending",
      estimated_arrival: mx("15:20"),
      distance_from_previous_km: 230,
      times: times.destination,
    }),
  ];
}

export function apiEvent(
  overrides: Partial<ApiTrackingEventResponse> = {},
): ApiTrackingEventResponse {
  return {
    id: "event-09:25",
    tenant_id: "tenant-1",
    trip_id: TRIP_ID,
    stop_id: STOP_IDS.second,
    event_type: "stop_arrived",
    event_category: "operational",
    occurred_at: mx("09:25"),
    recorded_at: mx("09:27"),
    captured_by: "user-1",
    captured_by_name: "Irene Salas",
    captured_via: "web",
    idempotency_key: null,
    correction: null,
    ...overrides,
  };
}

export function inRouteEvents(): ApiTrackingEventResponse[] {
  return [
    apiEvent({
      id: "event-10:30",
      event_type: "stop_departed",
      occurred_at: mx("10:30"),
    }),
    apiEvent(),
    apiEvent({
      id: "event-07:30",
      stop_id: STOP_IDS.origin,
      event_type: "trip_departed",
      occurred_at: mx("07:30"),
      captured_by_name: "Tomás Vega",
    }),
    apiEvent({
      id: "event-06:20",
      stop_id: STOP_IDS.origin,
      occurred_at: mx("06:20"),
      captured_by_name: "Darío Montes",
      captured_via: "mobile",
    }),
  ];
}

export function apiTimeline({
  times = inRouteTimes(),
  events = inRouteEvents(),
  status = "in_progress",
}: {
  times?: Record<StopKey, ApiStopTimes>;
  events?: ApiTrackingEventResponse[];
  status?: "in_progress" | "completed";
} = {}): ApiTrackingTimelineResponse {
  return {
    trip: {
      id: TRIP_ID,
      trip_code: "TRP-270112-0001",
      status,
      scheduled_departure: mx("07:00"),
      scheduled_arrival: mx("15:20"),
      actual_departure: times.origin.departure.at,
      actual_arrival: status === "completed" ? times.destination.arrival.at : null,
      start_mileage: 120000,
      end_mileage: null,
      has_open_incident: false,
      total_dist_rec: null,
    },
    progress: {
      stops_total: 4,
      stops_completed: status === "completed" ? 4 : 2,
      percent_complete: status === "completed" ? 100 : 50,
      distance_planned_km: 365,
      distance_actual_km: null,
      estimated_arrival: mx("15:20"),
    },
    stops: apiStops(times, status),
    events,
    status_history: [],
    map: { route_geojson: null, last_known_position: null },
  };
}
