/**
 * GPS monitoring mappers — snake_case API → camelCase domain.
 */

import type {
  FleetHistory,
  FleetHistoryPoint,
  FleetPlace,
  FleetPlaceSince,
  FleetPositions,
  FleetVehiclePosition,
  Geofence,
  GeofencesList,
  GeofenceTypeCode,
  GeofenceVisit,
  GeofenceVisitCloseReason,
  GeofenceVisitFilterOptions,
  GeofenceVisitMoment,
  GeofenceVisitPlace,
  GeofenceVisitsEmptyReason,
  GeofenceVisitsList,
  GeofenceVisitStatus,
  GpsAddressStatusType,
  GpsAlert,
  GpsAlertEvaluation,
  GpsAlertMarkReadResult,
  GpsAlertSetting,
  GpsAlertSettings,
  GpsAlertSettingStatusType,
  GpsAlertsList,
  GpsAlertsSummary,
  GpsAlertTypeCode,
  GpsDeviceInfo,
  GpsDeviceLastPosition,
  GpsDeviceLinkResult,
  GpsDeviceUnlinkResult,
  GpsMovementStatusType,
  GpsPositionStatusType,
  ReverseGeocodeResult,
} from "../domain";
import { GPS_ALERT_TYPES } from "../domain";

export interface ApiParityFragment {
  movement_status?: string | null;
  satellites?: number | null;
  battery_pct?: number | null;
  phone?: string | null;
  odometer_km?: number | null;
  address?: string | null;
  address_status?: string | null;
}

export interface ApiGeofence {
  id: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  version: number;
  source_address: { id: string; label: string } | null;
  created_at: string;
  created_by_name: string | null;
  updated_at: string;
  updated_by_name: string | null;
}

export interface ApiGeofencesResponse {
  geofences: ApiGeofence[];
  limit: number;
}

export interface ApiFleetPlace {
  geofence_id: string;
  name: string;
  type: string;
  more_count: number;
  basis: "current" | "last_known";
  /** Ausente si el API todavía no lo envía. */
  since?: FleetPlaceSince | null;
}

export interface ApiGeofenceVisitMoment {
  at: string;
  approximate: boolean;
  not_before: string | null;
}

export interface ApiGeofenceVisitPlace {
  geofence_id: string;
  name: string;
  type: GeofenceTypeCode;
  deleted: boolean;
}

export interface ApiGeofenceVisit {
  id: string;
  vehicle: { id: string; economic_number: string };
  place: ApiGeofenceVisitPlace;
  status: GeofenceVisitStatus;
  entry: ApiGeofenceVisitMoment | null;
  exit: ApiGeofenceVisitMoment | null;
  last_inside_at: string;
  closed_at: string | null;
  close_reason: GeofenceVisitCloseReason | null;
  duration_min: number | null;
  duration_approximate: boolean;
  has_gap: boolean;
  is_corrected: boolean;
}

export interface ApiGeofenceVisitsEnvelope {
  data: ApiGeofenceVisit[];
  pagination: ApiGpsAlertsListEnvelope["pagination"];
  tracking: { available: boolean; data_until: string | null };
  /** Un API anterior no lo manda. */
  recording_enabled?: boolean;
  empty_reason: GeofenceVisitsEmptyReason | null;
}

export interface ApiGeofenceVisitFiltersResponse {
  vehicles: { id: string; economic_number: string }[];
  places: ApiGeofenceVisitPlace[];
}

export interface ApiFleetVehiclePosition extends ApiParityFragment {
  vehicle_id: string;
  vehicle_economic_number: string;
  vehicle_plate: string;
  vehicle_brand: string;
  vehicle_model: string;
  imei: string;
  latitude: number | null;
  longitude: number | null;
  altitude_m: number | null;
  speed_kmh: number | null;
  course_deg: number | null;
  recorded_at: string | null;
  source: "traccar";
  stale: boolean;
  status: string;
  unread_alert_count?: number;
  /** Ausentes si el API todavía no los envía. */
  place?: ApiFleetPlace | null;
  geofence_ids?: string[] | null;
}

export interface ApiFleetPositionsResponse {
  positions: ApiFleetVehiclePosition[];
  summary: {
    total_linked: number;
    online: number;
    stale: number;
    offline: number;
  };
  fetched_at: string;
}

export interface ApiGpsDeviceLastPosition extends ApiParityFragment {
  latitude: number;
  longitude: number;
  altitude_m?: number | null;
  speed_kmh: number | null;
  course_deg: number | null;
  recorded_at: string;
  stale: boolean;
  status: string;
}

export interface ApiGpsDeviceLinkedResponse {
  linked: true;
  imei: string;
  traccar_device_id: string | null;
  linked_at: string;
  linked_by_name: string | null;
  last_position: ApiGpsDeviceLastPosition | null;
}

export interface ApiGpsDeviceUnlinkedResponse {
  linked: false;
}

export type ApiGpsDeviceInfoResponse =
  | ApiGpsDeviceLinkedResponse
  | ApiGpsDeviceUnlinkedResponse;

export interface ApiGpsDeviceLinkCreatedResponse {
  id: string;
  vehicle_id: string;
  imei: string;
  traccar_device_id: string;
  linked_at: string;
  linked_by_name: string | null;
}

export interface ApiGpsDeviceUnlinkResponse {
  vehicle_id: string;
  imei: string;
  unlinked_at: string;
}

export interface ApiFleetHistoryPoint {
  seq: number;
  latitude: number;
  longitude: number;
  speed_kmh: number | null;
  course_deg: number | null;
  recorded_at: string;
  movement_status: string | null;
  satellites: number | null;
  battery_pct: number | null;
  odometer_km: number | null;
}

export interface ApiFleetHistoryResponse {
  vehicle_id: string;
  imei: string;
  from: string;
  to: string;
  raw_point_count: number;
  point_count: number;
  sampled: boolean;
  points: ApiFleetHistoryPoint[];
  fetched_at: string;
}

export interface ApiReverseGeocodeResponse {
  latitude: number;
  longitude: number;
  address: string | null;
  address_status: string;
  cache_hit: boolean;
}

function asStatus(value: string): GpsPositionStatusType {
  if (value === "online" || value === "stale" || value === "offline") {
    return value;
  }
  return "offline";
}

function asMovement(
  value: string | null | undefined,
): GpsMovementStatusType | null {
  if (value === "moving" || value === "stopped") return value;
  return null;
}

function asAddressStatus(
  value: string | null | undefined,
): GpsAddressStatusType {
  if (value === "ok" || value === "unavailable" || value === "skipped") {
    return value;
  }
  return "skipped";
}

function mapParity(raw: ApiParityFragment) {
  return {
    movementStatus: asMovement(raw.movement_status),
    satellites: raw.satellites ?? null,
    batteryPct: raw.battery_pct ?? null,
    phone: raw.phone ?? null,
    odometerKm: raw.odometer_km ?? null,
    address: raw.address ?? null,
    addressStatus: asAddressStatus(raw.address_status),
  };
}

function isGeofenceType(value: string): value is GeofenceTypeCode {
  return value === "yard" || value === "client";
}

export function mapGeofence(raw: ApiGeofence): Geofence | null {
  // Un tipo que esta versión no conoce no se presenta como otro.
  if (!isGeofenceType(raw.type)) return null;
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type,
    latitude: raw.latitude,
    longitude: raw.longitude,
    radiusM: raw.radius_m,
    version: raw.version,
    sourceAddress: raw.source_address,
    createdAt: raw.created_at,
    createdByName: raw.created_by_name,
    updatedAt: raw.updated_at,
    updatedByName: raw.updated_by_name,
  };
}

export function mapGeofencesList(raw: ApiGeofencesResponse): GeofencesList {
  return {
    geofences: raw.geofences
      .map(mapGeofence)
      .filter((geofence) => geofence !== null),
    limit: raw.limit,
  };
}

function mapFleetPlace(
  raw: ApiFleetPlace | null | undefined,
): FleetPlace | null {
  if (!raw || !isGeofenceType(raw.type)) return null;
  return {
    geofenceId: raw.geofence_id,
    name: raw.name,
    type: raw.type,
    moreCount: raw.more_count,
    basis: raw.basis,
    since: raw.since ?? null,
  };
}

function mapVisitMoment(
  raw: ApiGeofenceVisitMoment | null,
): GeofenceVisitMoment | null {
  return (
    raw && {
      at: raw.at,
      approximate: raw.approximate,
      notBefore: raw.not_before,
    }
  );
}

function mapVisitPlace(raw: ApiGeofenceVisitPlace): GeofenceVisitPlace {
  return {
    geofenceId: raw.geofence_id,
    name: raw.name,
    type: raw.type,
    deleted: raw.deleted,
  };
}

function mapGeofenceVisit(raw: ApiGeofenceVisit): GeofenceVisit {
  return {
    id: raw.id,
    vehicle: {
      id: raw.vehicle.id,
      economicNumber: raw.vehicle.economic_number,
    },
    place: mapVisitPlace(raw.place),
    status: raw.status,
    entry: mapVisitMoment(raw.entry),
    exit: mapVisitMoment(raw.exit),
    lastInsideAt: raw.last_inside_at,
    closedAt: raw.closed_at,
    closeReason: raw.close_reason,
    durationMin: raw.duration_min,
    durationApproximate: raw.duration_approximate,
    hasGap: raw.has_gap,
    isCorrected: raw.is_corrected,
  };
}

export function mapGeofenceVisitsList(
  raw: ApiGeofenceVisitsEnvelope,
): GeofenceVisitsList {
  return {
    items: raw.data.map(mapGeofenceVisit),
    pagination: {
      page: raw.pagination.page,
      pageSize: raw.pagination.page_size,
      total: raw.pagination.total,
      totalPages: raw.pagination.total_pages,
    },
    tracking: {
      available: raw.tracking.available,
      dataUntil: raw.tracking.data_until,
    },
    recordingEnabled: raw.recording_enabled ?? true,
    emptyReason: raw.empty_reason,
  };
}

export function mapGeofenceVisitFilters(
  raw: ApiGeofenceVisitFiltersResponse,
): GeofenceVisitFilterOptions {
  return {
    vehicles: raw.vehicles.map((vehicle) => ({
      id: vehicle.id,
      economicNumber: vehicle.economic_number,
    })),
    places: raw.places.map(mapVisitPlace),
  };
}

export function mapFleetVehiclePosition(
  raw: ApiFleetVehiclePosition,
): FleetVehiclePosition {
  return {
    vehicleId: raw.vehicle_id,
    vehicleEconomicNumber: raw.vehicle_economic_number,
    vehiclePlate: raw.vehicle_plate,
    vehicleBrand: raw.vehicle_brand,
    vehicleModel: raw.vehicle_model,
    imei: raw.imei,
    latitude: raw.latitude,
    longitude: raw.longitude,
    altitudeM: raw.altitude_m,
    speedKmh: raw.speed_kmh,
    courseDeg: raw.course_deg,
    recordedAt: raw.recorded_at,
    source: "traccar",
    stale: raw.stale,
    status: asStatus(raw.status),
    unreadAlertCount: raw.unread_alert_count ?? 0,
    place: mapFleetPlace(raw.place),
    geofenceIds: raw.geofence_ids ?? null,
    ...mapParity(raw),
  };
}

export function mapFleetPositions(
  raw: ApiFleetPositionsResponse,
): FleetPositions {
  return {
    positions: raw.positions.map(mapFleetVehiclePosition),
    summary: {
      totalLinked: raw.summary.total_linked,
      online: raw.summary.online,
      stale: raw.summary.stale,
      offline: raw.summary.offline,
    },
    fetchedAt: raw.fetched_at,
  };
}

function mapLastPosition(
  raw: ApiGpsDeviceLastPosition,
): GpsDeviceLastPosition {
  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    altitudeM: raw.altitude_m ?? null,
    speedKmh: raw.speed_kmh,
    courseDeg: raw.course_deg,
    recordedAt: raw.recorded_at,
    stale: raw.stale,
    status: asStatus(raw.status),
    ...mapParity(raw),
  };
}

export function mapGpsDeviceInfo(
  raw: ApiGpsDeviceInfoResponse,
): GpsDeviceInfo {
  if (!raw.linked) {
    return { linked: false };
  }
  return {
    linked: true,
    imei: raw.imei,
    traccarDeviceId: raw.traccar_device_id,
    linkedAt: raw.linked_at,
    linkedByName: raw.linked_by_name,
    lastPosition: raw.last_position
      ? mapLastPosition(raw.last_position)
      : null,
  };
}

export function mapGpsDeviceLinkResult(
  raw: ApiGpsDeviceLinkCreatedResponse,
): GpsDeviceLinkResult {
  return {
    id: raw.id,
    vehicleId: raw.vehicle_id,
    imei: raw.imei,
    traccarDeviceId: raw.traccar_device_id,
    linkedAt: raw.linked_at,
    linkedByName: raw.linked_by_name,
  };
}

export function mapGpsDeviceUnlinkResult(
  raw: ApiGpsDeviceUnlinkResponse,
): GpsDeviceUnlinkResult {
  return {
    vehicleId: raw.vehicle_id,
    imei: raw.imei,
    unlinkedAt: raw.unlinked_at,
  };
}

export function mapFleetHistoryPoint(
  raw: ApiFleetHistoryPoint,
): FleetHistoryPoint {
  return {
    seq: raw.seq,
    latitude: raw.latitude,
    longitude: raw.longitude,
    speedKmh: raw.speed_kmh,
    courseDeg: raw.course_deg,
    recordedAt: raw.recorded_at,
    movementStatus: asMovement(raw.movement_status),
    satellites: raw.satellites,
    batteryPct: raw.battery_pct,
    odometerKm: raw.odometer_km,
  };
}

export function mapFleetHistory(raw: ApiFleetHistoryResponse): FleetHistory {
  return {
    vehicleId: raw.vehicle_id,
    imei: raw.imei,
    from: raw.from,
    to: raw.to,
    rawPointCount: raw.raw_point_count,
    pointCount: raw.point_count,
    sampled: raw.sampled,
    points: raw.points.map(mapFleetHistoryPoint),
    fetchedAt: raw.fetched_at,
  };
}

export function mapReverseGeocode(
  raw: ApiReverseGeocodeResponse,
): ReverseGeocodeResult {
  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    address: raw.address,
    addressStatus: asAddressStatus(raw.address_status),
    cacheHit: raw.cache_hit,
  };
}

export interface ApiGpsAlertSettingItem {
  alert_type: string;
  enabled: boolean;
  threshold_value: number | null;
  threshold_unit: string | null;
  configurable: boolean;
  status: string;
  unconfigured_reason?: "no_geofences";
}

export interface ApiGpsAlertSettingsResponse {
  settings: ApiGpsAlertSettingItem[];
  geofence_count: number;
}

export interface ApiGpsAlertListItem {
  id: string;
  alert_type: string;
  vehicle_id: string;
  vehicle_economic_number: string;
  vehicle_plate: string;
  title: string;
  description: string;
  occurred_at: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  address_status: string;
  read_at: string | null;
  payload: Record<string, unknown>;
  episode_status?: "open" | "closed" | null;
}

export interface ApiGpsAlertsListEnvelope {
  data: ApiGpsAlertListItem[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
}

export interface ApiGpsAlertsSummaryResponse {
  unread_count: number;
  window_days: number;
  evaluation?: GpsAlertEvaluation;
}

export interface ApiGpsAlertMarkReadResponse {
  id: string;
  read_at: string;
}

function isAlertType(value: string): value is GpsAlertTypeCode {
  return (GPS_ALERT_TYPES as readonly string[]).includes(value);
}

function asSettingStatus(value: string): GpsAlertSettingStatusType {
  if (value === "active" || value === "disabled" || value === "unconfigured") {
    return value;
  }
  return "disabled";
}

export function mapGpsAlertSetting(
  raw: ApiGpsAlertSettingItem,
): GpsAlertSetting | null {
  // Un tipo que esta versión no conoce no se puede explicar ni ajustar.
  if (!isAlertType(raw.alert_type)) return null;
  return {
    alertType: raw.alert_type,
    enabled: raw.enabled,
    thresholdValue: raw.threshold_value,
    thresholdUnit: raw.threshold_unit,
    configurable: raw.configurable,
    status: asSettingStatus(raw.status),
    unconfiguredReason: raw.unconfigured_reason,
  };
}

export function mapGpsAlertSettings(
  raw: ApiGpsAlertSettingsResponse,
): GpsAlertSettings {
  return {
    settings: raw.settings
      .map(mapGpsAlertSetting)
      .filter((setting) => setting !== null),
    geofenceCount: raw.geofence_count,
  };
}

export function mapGpsAlert(raw: ApiGpsAlertListItem): GpsAlert {
  return {
    id: raw.id,
    alertType: isAlertType(raw.alert_type) ? raw.alert_type : "unknown",
    vehicleId: raw.vehicle_id,
    vehicleEconomicNumber: raw.vehicle_economic_number,
    vehiclePlate: raw.vehicle_plate,
    title: raw.title,
    description: raw.description,
    occurredAt: raw.occurred_at,
    latitude: raw.latitude,
    longitude: raw.longitude,
    address: raw.address,
    addressStatus: asAddressStatus(raw.address_status),
    readAt: raw.read_at,
    payload: raw.payload ?? {},
    episodeStatus: raw.episode_status,
  };
}

export function mapGpsAlertsList(
  items: ApiGpsAlertListItem[],
  pagination: ApiGpsAlertsListEnvelope["pagination"],
): GpsAlertsList {
  return {
    items: items.map(mapGpsAlert),
    pagination: {
      page: pagination.page,
      pageSize: pagination.page_size,
      total: pagination.total,
      totalPages: pagination.total_pages,
    },
  };
}

export function mapGpsAlertsSummary(
  raw: ApiGpsAlertsSummaryResponse,
): GpsAlertsSummary {
  return {
    unreadCount: raw.unread_count,
    windowDays: raw.window_days,
    evaluation: raw.evaluation,
  };
}

export function mapGpsAlertMarkRead(
  raw: ApiGpsAlertMarkReadResponse,
): GpsAlertMarkReadResult {
  return {
    id: raw.id,
    readAt: raw.read_at,
  };
}
