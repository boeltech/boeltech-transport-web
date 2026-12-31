import type {
  StopTime,
  StopTimeConflict,
  StopTimeConflictReason,
  StopTimeCorrection,
  StopTimeKind,
  StopTimeRef,
  StopTimeReport,
  StopTimeReportStatus,
  StopTimeSource,
  StopTimes,
} from "@features/trips/domain";

export interface ApiStopTimeRef {
  stop_id?: string | null;
  stop_name?: string | null;
  kind: StopTimeKind;
}

export interface ApiStopTimeConflict {
  reason: StopTimeConflictReason | null;
  stop_id?: string | null;
  stop_name?: string | null;
  kind?: StopTimeKind | null;
  at?: string | null;
}

export interface ApiStopTimeCorrection {
  allowed: boolean;
  blocked_reason?: "stamping" | null;
  carta_porte_notice?: boolean;
  min_at?: string | null;
  min_from?: ApiStopTimeRef | null;
  max_at?: string | null;
  max_from?: ApiStopTimeRef | null;
}

/** Cada rol recibe un recorte distinto: solo `status` es seguro. */
export interface ApiStopTimeReport {
  id?: string | null;
  status: StopTimeReportStatus;
  reported_at?: string | null;
  reported_by_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  can_resolve?: boolean;
  can_accept?: boolean;
  conflict?: ApiStopTimeConflict | null;
  correction?: ApiStopTimeCorrection | null;
}

export interface ApiStopTime {
  at: string | null;
  source: StopTimeSource | null;
  event_id?: string | null;
  registered_by_name?: string | null;
  correction?: ApiStopTimeCorrection | null;
  report?: ApiStopTimeReport | null;
}

export interface ApiStopTimes {
  arrival: ApiStopTime;
  departure: ApiStopTime;
}

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function mapRef(api: ApiStopTimeRef | null | undefined): StopTimeRef | null {
  if (!api) return null;
  return {
    stopId: api.stop_id ?? null,
    stopName: api.stop_name ?? null,
    kind: api.kind,
  };
}

export function mapApiStopTimeConflict(
  api: ApiStopTimeConflict | null | undefined,
): StopTimeConflict | null {
  if (!api) return null;
  return {
    reason: api.reason,
    stopId: api.stop_id ?? null,
    stopName: api.stop_name ?? null,
    kind: api.kind ?? null,
    at: toDate(api.at),
  };
}

function mapCorrection(
  api: ApiStopTimeCorrection | null | undefined,
): StopTimeCorrection | null {
  if (!api) return null;
  return {
    allowed: api.allowed,
    blockedReason: api.blocked_reason ?? null,
    cartaPorteNotice: api.carta_porte_notice ?? false,
    minAt: toDate(api.min_at),
    minFrom: mapRef(api.min_from),
    maxAt: toDate(api.max_at),
    maxFrom: mapRef(api.max_from),
  };
}

function mapReport(
  api: ApiStopTimeReport | null | undefined,
): StopTimeReport | null {
  if (!api) return null;
  return {
    id: api.id ?? null,
    status: api.status,
    reportedAt: toDate(api.reported_at),
    reportedByName: api.reported_by_name ?? null,
    canResolve: api.can_resolve ?? false,
    canAccept: api.can_accept ?? false,
    conflict: mapApiStopTimeConflict(api.conflict),
    correction: mapCorrection(api.correction),
  };
}

function mapTime(api: ApiStopTime | null | undefined): StopTime {
  return {
    at: toDate(api?.at),
    source: api?.source ?? null,
    eventId: api?.event_id ?? null,
    registeredByName: api?.registered_by_name ?? null,
    correction: mapCorrection(api?.correction),
    report: mapReport(api?.report),
  };
}

export function mapApiStopTimes(
  api: ApiStopTimes | null | undefined,
): StopTimes | null {
  if (!api) return null;
  return { arrival: mapTime(api.arrival), departure: mapTime(api.departure) };
}
