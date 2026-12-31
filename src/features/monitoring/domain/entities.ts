/**
 * Monitoring / GPS fleet — domain entities (camelCase).
 * Contrato API: TEC F2 gps-tracking corte 2 (§4.0–4.4).
 */

export const GpsPositionStatus = {
  ONLINE: "online",
  STALE: "stale",
  OFFLINE: "offline",
} as const;

export type GpsPositionStatusType =
  (typeof GpsPositionStatus)[keyof typeof GpsPositionStatus];

export const GpsMovementStatus = {
  MOVING: "moving",
  STOPPED: "stopped",
} as const;

export type GpsMovementStatusType =
  (typeof GpsMovementStatus)[keyof typeof GpsMovementStatus];

export const GpsAddressStatus = {
  OK: "ok",
  UNAVAILABLE: "unavailable",
  SKIPPED: "skipped",
} as const;

export type GpsAddressStatusType =
  (typeof GpsAddressStatus)[keyof typeof GpsAddressStatus];

/** Fragmento de paridad §4.0 (enrich live). */
export interface GpsParityFields {
  movementStatus: GpsMovementStatusType | null;
  satellites: number | null;
  batteryPct: number | null;
  phone: string | null;
  odometerKm: number | null;
  address: string | null;
  addressStatus: GpsAddressStatusType;
}

export const GeofenceType = {
  YARD: "yard",
  CLIENT: "client",
} as const;

export type GeofenceTypeCode = (typeof GeofenceType)[keyof typeof GeofenceType];

export interface Geofence {
  id: string;
  name: string;
  type: GeofenceTypeCode;
  latitude: number;
  longitude: number;
  radiusM: number;
  /** Se devuelve al guardar para no pisar el cambio de otra persona. */
  version: number;
  sourceAddress: { id: string; label: string } | null;
  createdAt: string;
  createdByName: string | null;
  updatedAt: string;
  updatedByName: string | null;
}

export interface GeofencesList {
  geofences: Geofence[];
  limit: number;
}

export interface GeofencePayload {
  name: string;
  type: GeofenceTypeCode;
  latitude: number;
  longitude: number;
  radiusM: number;
  sourceAddressId?: string | null;
}

export interface GeofenceUpdatePayload extends GeofencePayload {
  expectedVersion: number;
}

/** Hora de entrada de una visita abierta y confirmada. */
export interface FleetPlaceSince {
  at: string;
  approximate: boolean;
}

/** Lugar que el servidor asigna a una unidad detenida o sin señal actual. */
export interface FleetPlace {
  geofenceId: string;
  name: string;
  type: GeofenceTypeCode;
  /** Otras geocercas que también la contienen. */
  moreCount: number;
  basis: "current" | "last_known";
  /** `null`: no se conoce la entrada o aún no se confirma. */
  since?: FleetPlaceSince | null;
}

/**
 * `no_recent_data`: abierta, sin dato reciente. `exit_unconfirmed`: abierta, con el último
 * dato fuera y la salida sin confirmar. `exited`: salida firme.
 * `closed`: terminó por otro motivo, sin salida.
 */
export type GeofenceVisitStatus =
  | "inside"
  | "no_recent_data"
  | "exit_unconfirmed"
  | "exited"
  | "closed";

export type GeofenceVisitCloseReason =
  | "unlinked"
  | "geofence_changed"
  | "geofence_deleted"
  | "service_ended";

export interface GeofenceVisitMoment {
  at: string;
  approximate: boolean;
  /** Solo si es aproximada: la otra orilla del rango. */
  notBefore: string | null;
}

export interface GeofenceVisitPlace {
  geofenceId: string;
  name: string;
  type: GeofenceTypeCode;
  deleted: boolean;
}

export interface GeofenceVisitVehicle {
  id: string;
  economicNumber: string;
}

export interface GeofenceVisit {
  id: string;
  vehicle: GeofenceVisitVehicle;
  place: GeofenceVisitPlace;
  status: GeofenceVisitStatus;
  /** `null`: ya estaba dentro cuando empezó el registro. */
  entry: GeofenceVisitMoment | null;
  /** Solo con `exited`. */
  exit: GeofenceVisitMoment | null;
  lastInsideAt: string;
  /** Hora de la nota, no de una salida. */
  closedAt: string | null;
  closeReason: GeofenceVisitCloseReason | null;
  durationMin: number | null;
  durationApproximate: boolean;
  hasGap: boolean;
  isCorrected: boolean;
}

export type GeofenceVisitsEmptyReason =
  | "no_geofences"
  | "no_visits_yet"
  | "no_results";

export interface GeofenceVisitsList {
  items: GeofenceVisit[];
  pagination: GpsAlertsPagination;
  tracking: { available: boolean; dataUntil: string | null };
  /** `false`: hoy no se registran entradas ni salidas. */
  recordingEnabled: boolean;
  /** Solo con `total` en 0. */
  emptyReason: GeofenceVisitsEmptyReason | null;
}

export interface GeofenceVisitsQuery {
  vehicleId?: string;
  geofenceId?: string;
  type?: GeofenceTypeCode;
  /** `YYYY-MM-DD`, días de la hora del Centro, ambos incluidos. */
  from: string;
  to: string;
  page?: number;
  pageSize?: number;
}

export interface GeofenceVisitFilterOptions {
  vehicles: GeofenceVisitVehicle[];
  places: GeofenceVisitPlace[];
}

export interface FleetVehiclePosition extends GpsParityFields {
  vehicleId: string;
  vehicleEconomicNumber: string;
  vehiclePlate: string;
  vehicleBrand: string;
  vehicleModel: string;
  imei: string;
  latitude: number | null;
  longitude: number | null;
  altitudeM: number | null;
  speedKmh: number | null;
  courseDeg: number | null;
  recordedAt: string | null;
  source: "traccar";
  stale: boolean;
  status: GpsPositionStatusType;
  /** Unread alerts 7 d (F4); UI F6. */
  unreadAlertCount?: number;
  place?: FleetPlace | null;
  /** Geocercas que contienen su última posición. `null`: no se pudieron leer; no es `[]`. */
  geofenceIds?: string[] | null;
}

export interface FleetPositionsSummary {
  totalLinked: number;
  online: number;
  stale: number;
  offline: number;
}

export interface FleetPositions {
  positions: FleetVehiclePosition[];
  summary: FleetPositionsSummary;
  fetchedAt: string;
}

export interface GpsDeviceLastPosition extends GpsParityFields {
  latitude: number;
  longitude: number;
  altitudeM: number | null;
  speedKmh: number | null;
  courseDeg: number | null;
  recordedAt: string;
  stale: boolean;
  status: GpsPositionStatusType;
}

export interface GpsDeviceLinked {
  linked: true;
  imei: string;
  traccarDeviceId: string | null;
  linkedAt: string;
  linkedByName: string | null;
  lastPosition: GpsDeviceLastPosition | null;
}

export interface GpsDeviceUnlinked {
  linked: false;
}

export type GpsDeviceInfo = GpsDeviceLinked | GpsDeviceUnlinked;

export interface GpsDeviceLinkResult {
  id: string;
  vehicleId: string;
  imei: string;
  traccarDeviceId: string;
  linkedAt: string;
  linkedByName: string | null;
}

export interface GpsDeviceUnlinkResult {
  vehicleId: string;
  imei: string;
  unlinkedAt: string;
}

/** Catálogo cerrado del alta (B0); `other` = otro modelo o no lo sabe. */
export const GPS_DEVICE_MODELS = ["FMC130", "other"] as const;

export type GpsDeviceModel = (typeof GPS_DEVICE_MODELS)[number];

export interface LinkGpsDevicePayload {
  imei: string;
  deviceModel: GpsDeviceModel;
}

/** Punto de historial (§4.3) — sin address masivo. */
export interface FleetHistoryPoint {
  seq: number;
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  courseDeg: number | null;
  recordedAt: string;
  movementStatus: GpsMovementStatusType | null;
  satellites: number | null;
  batteryPct: number | null;
  odometerKm: number | null;
}

export interface FleetHistory {
  vehicleId: string;
  imei: string;
  from: string;
  to: string;
  rawPointCount: number;
  pointCount: number;
  sampled: boolean;
  points: FleetHistoryPoint[];
  fetchedAt: string;
}

export interface FleetHistoryQuery {
  from: string;
  to: string;
}

export interface ReverseGeocodeResult {
  latitude: number;
  longitude: number;
  address: string | null;
  addressStatus: GpsAddressStatusType;
  cacheHit: boolean;
}

export const FLEET_MAP_PATH = "/monitoring/fleet";
export const ALERTS_LIST_PATH = "/monitoring/alerts";
export const ALERT_SETTINGS_PATH = "/monitoring/settings";
export const GEOFENCES_PATH = "/monitoring/geofences";
export const GEOFENCE_NEW_PATH = `${GEOFENCES_PATH}/new`;

export const GEOFENCE_VISITS_PATH = `${GEOFENCES_PATH}/visits`;

/** «Entradas y salidas», ya filtrada por lugar o por unidad. */
export function geofenceVisitsPath(filter?: {
  geofenceId?: string;
  vehicleId?: string;
}): string {
  const params = new URLSearchParams();
  if (filter?.vehicleId) params.set("vehicle_id", filter.vehicleId);
  if (filter?.geofenceId) params.set("geofence_id", filter.geofenceId);
  const search = params.toString();
  return search ? `${GEOFENCE_VISITS_PATH}?${search}` : GEOFENCE_VISITS_PATH;
}

export function geofencePath(geofenceId: string): string {
  return `${GEOFENCES_PATH}/${encodeURIComponent(geofenceId)}`;
}

export function geofenceEditPath(geofenceId: string): string {
  return `${geofencePath(geofenceId)}/edit`;
}

export function fleetHistoryPath(vehicleId: string): string {
  return `/monitoring/fleet/history/${encodeURIComponent(vehicleId)}`;
}

export function fleetMapFocusPath(vehicleId: string): string {
  return `${FLEET_MAP_PATH}?vehicleId=${encodeURIComponent(vehicleId)}`;
}

/** Max rango historial UI (D14 / TEC §4.3). */
export const HISTORY_MAX_RANGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Default periodo al abrir historial (D15). */
export const HISTORY_DEFAULT_HOURS = 4;

/** Retención UI alertas (D26 / TEC §4.7). */
export const ALERTS_WINDOW_DAYS = 7;

export const GpsAlertType = {
  OVERSPEED: "overspeed",
  LONG_STOP: "long_stop",
  SIGNAL_LOST: "signal_lost",
  LOW_BATTERY: "low_battery",
  GEOFENCE_EXIT: "geofence_exit",
} as const;

export type GpsAlertTypeCode =
  (typeof GpsAlertType)[keyof typeof GpsAlertType];

export const GPS_ALERT_TYPES: readonly GpsAlertTypeCode[] = [
  GpsAlertType.OVERSPEED,
  GpsAlertType.LONG_STOP,
  GpsAlertType.SIGNAL_LOST,
  GpsAlertType.LOW_BATTERY,
  GpsAlertType.GEOFENCE_EXIT,
];

/** Tipos que se ofrecen hoy: «Salida de geocerca» existe en el API, pero aún no ocurre. */
export const AVAILABLE_GPS_ALERT_TYPES: readonly GpsAlertTypeCode[] =
  GPS_ALERT_TYPES.filter((type) => type !== GpsAlertType.GEOFENCE_EXIT);

export const GpsAlertSettingStatus = {
  ACTIVE: "active",
  DISABLED: "disabled",
  UNCONFIGURED: "unconfigured",
} as const;

export type GpsAlertSettingStatusType =
  (typeof GpsAlertSettingStatus)[keyof typeof GpsAlertSettingStatus];

export interface GpsAlertSetting {
  alertType: GpsAlertTypeCode;
  enabled: boolean;
  thresholdValue: number | null;
  thresholdUnit: string | null;
  configurable: boolean;
  status: GpsAlertSettingStatusType;
  unconfiguredReason?: "no_geofences";
}

export interface GpsAlertSettings {
  settings: GpsAlertSetting[];
  geofenceCount: number;
}

export interface GpsAlertSettingsUpdateItem {
  alertType: GpsAlertTypeCode;
  enabled: boolean;
  thresholdValue: number | null;
}

export interface GpsAlert {
  id: string;
  /** `unknown`: un tipo que esta versión no conoce. */
  alertType: GpsAlertTypeCode | "unknown";
  vehicleId: string;
  vehicleEconomicNumber: string;
  vehiclePlate: string;
  title: string;
  description: string;
  occurredAt: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  addressStatus: GpsAddressStatusType;
  readAt: string | null;
  payload: Record<string, unknown>;
  /** `null` = alerta anterior a los episodios; ausente si el API no lo envía. */
  episodeStatus?: "open" | "closed" | null;
}

export interface GpsAlertsPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface GpsAlertsList {
  items: GpsAlert[];
  pagination: GpsAlertsPagination;
}

export interface GpsAlertsQuery {
  from?: string;
  to?: string;
  alertType?: GpsAlertTypeCode;
  vehicleId?: string;
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number;
}

/** ¿Se están evaluando alertas? `since` solo acompaña a `source_unavailable`. */
export interface GpsAlertEvaluation {
  status: "ok" | "source_unavailable" | "off";
  since: string | null;
}

export interface GpsAlertsSummary {
  unreadCount: number;
  windowDays: number;
  /** Ausente si el API todavía no lo envía. */
  evaluation?: GpsAlertEvaluation;
}

export interface GpsAlertMarkReadResult {
  id: string;
  readAt: string;
}

export const monitoringQueryKeys = {
  all: ["monitoring"] as const,
  fleetPositions: () => [...monitoringQueryKeys.all, "fleet-positions"] as const,
  geofences: () => [...monitoringQueryKeys.all, "geofences"] as const,
  geofenceVisits: () =>
    [...monitoringQueryKeys.all, "geofence-visits"] as const,
  geofenceVisitsList: (query: GeofenceVisitsQuery) =>
    [...monitoringQueryKeys.geofenceVisits(), "list", query] as const,
  geofenceVisitFilters: () =>
    [...monitoringQueryKeys.geofenceVisits(), "filters"] as const,
  gpsDevice: (vehicleId: string) =>
    [...monitoringQueryKeys.all, "gps-device", vehicleId] as const,
  fleetHistory: (vehicleId: string, from: string, to: string) =>
    [...monitoringQueryKeys.all, "fleet-history", vehicleId, from, to] as const,
  reverseGeocode: (lat: number, lon: number) =>
    [...monitoringQueryKeys.all, "reverse-geocode", lat, lon] as const,
  alertSettings: () => [...monitoringQueryKeys.all, "alert-settings"] as const,
  alerts: (queryKey: string) =>
    [...monitoringQueryKeys.all, "alerts", queryKey] as const,
  alertsSummary: () => [...monitoringQueryKeys.all, "alerts-summary"] as const,
} as const;
