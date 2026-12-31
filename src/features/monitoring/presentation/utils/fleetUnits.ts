import type { FleetVehiclePosition, GpsAlert } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { formatRelativeTime } from "./formatRelativeTime";
import { formatClockTime, formatShortDateTime } from "./formatClockTime";
import { formatSince } from "./formatSince";

const MINUTE_MS = 60_000;

/** Lo que se dibuja: combina señal y movimiento sin presentar un dato viejo como actual. */
export type FleetUnitSignal =
  | "moving"
  | "stopped"
  | "online"
  | "stale"
  | "offline"
  | "waiting";

export interface FleetUnit {
  readonly id: string;
  readonly name: string;
  readonly position: FleetVehiclePosition;
  readonly signal: FleetUnitSignal;
  /** Solo con la unidad en movimiento; en cualquier otro caso `null`. */
  readonly courseDeg: number | null;
  readonly alertCount: number;
  readonly needsAttention: boolean;
  /** Tercera línea de la fila. */
  readonly detail: string;
  /** Final de esa línea, que nunca se corta: «desde las 10:05». */
  readonly detailSince: string | null;
  readonly age: string;
  readonly hasLocation: boolean;
}

export type FleetFilter = "all" | "offline";

export interface FleetGroups {
  readonly attention: FleetUnit[];
  readonly rest: FleetUnit[];
  readonly waiting: FleetUnit[];
}

export function fleetSignalLabel(signal: FleetUnitSignal): string {
  return monitoringCopy.fleet.signal[signal];
}

function resolveSignal(
  position: FleetVehiclePosition,
  trackingDown: boolean,
): FleetUnitSignal {
  if (!position.recordedAt) return "waiting";
  if (trackingDown || position.status === "offline") return "offline";
  if (position.status === "stale") return "stale";
  return position.movementStatus ?? "online";
}

/** Alerta más reciente por unidad. */
export function latestAlertByVehicle(
  alerts: readonly GpsAlert[],
): Map<string, GpsAlert> {
  const latest = new Map<string, GpsAlert>();
  for (const alert of alerts) {
    const current = latest.get(alert.vehicleId);
    if (
      !current ||
      Date.parse(alert.occurredAt) > Date.parse(current.occurredAt)
    ) {
      latest.set(alert.vehicleId, alert);
    }
  }
  return latest;
}

/**
 * Motivo de la alerta. La cifra solo acompaña a un episodio abierto con la unidad en
 * línea: si ya cerró o no hay señal, no describe lo que pasa ahora. La duración llega al
 * último reporte: una detenida en línea puede llevar hasta 150 min sin reportar.
 */
function alertReason(
  alert: GpsAlert | undefined,
  count: number,
  isOnline: boolean,
  recordedAt: string | null,
): string {
  const copy = monitoringCopy.fleet;
  if (!alert) return copy.unreadAlerts(count);
  const type = monitoringCopy.alerts.types[alert.alertType];
  if (!isOnline || alert.episodeStatus !== "open") return type;

  if (alert.alertType === "long_stop") {
    const minutes = Math.floor(
      (Date.parse(recordedAt ?? "") - Date.parse(alert.occurredAt)) / MINUTE_MS,
    );
    return minutes > 0 ? `${type} · ${copy.duration(minutes)}` : type;
  }
  if (alert.alertType === "overspeed") {
    const max = alert.payload.speed_kmh;
    return typeof max === "number" ? `${type} · ${copy.maxSpeed(max)}` : type;
  }
  return type;
}

interface DetailParams {
  position: FleetVehiclePosition;
  signal: FleetUnitSignal;
  trackingDown: boolean;
  alert: GpsAlert | undefined;
  alertCount: number;
  nowMs: number;
}

function resolveDetail(params: DetailParams): string {
  const { position, signal, trackingDown, alert, alertCount, nowMs } = params;
  const copy = monitoringCopy.fleet;

  if (trackingDown && position.recordedAt) {
    return copy.lastPosition(formatClockTime(position.recordedAt, nowMs));
  }
  if (signal === "stale") {
    return copy.staleDetail(formatClockTime(position.recordedAt, nowMs));
  }
  if (alertCount > 0) {
    const isOnline = signal !== "offline" && signal !== "waiting";
    return alertReason(alert, alertCount, isOnline, position.recordedAt);
  }
  if (signal === "offline") {
    return copy.lastReport(formatShortDateTime(position.recordedAt));
  }
  if (signal === "moving" && position.speedKmh != null) {
    return `${fleetSignalLabel(signal)} · ${copy.speed(position.speedKmh)}`;
  }
  if (signal === "stopped") {
    if (position.place) return copy.stoppedAt(position.place.name);
    return copy.stoppedDetail(formatClockTime(position.recordedAt, nowMs));
  }
  return fleetSignalLabel(signal);
}

/** La hora de entrada solo acompaña a «Detenida en…»; en lo demás la línea no cambia. */
function resolveDetailLine(
  params: DetailParams,
): Pick<FleetUnit, "detail" | "detailSince"> {
  const { position, signal, trackingDown, alertCount, nowMs } = params;
  const { place } = position;
  if (
    signal === "stopped" &&
    !trackingDown &&
    alertCount === 0 &&
    place?.basis === "current" &&
    place.since
  ) {
    return {
      detail: monitoringCopy.fleet.insidePlace(place.name),
      detailSince: formatSince(place.since, nowMs),
    };
  }
  return { detail: resolveDetail(params), detailSince: null };
}

/** Unidades listas para mapa y lista, ordenadas por número. */
export function buildFleetUnits(params: {
  positions: readonly FleetVehiclePosition[];
  alerts: readonly GpsAlert[];
  /** El servicio de rastreo no responde: todo lo que hay es la última posición conocida. */
  trackingDown: boolean;
  nowMs: number;
}): FleetUnit[] {
  const { positions, alerts, trackingDown, nowMs } = params;
  const latest = latestAlertByVehicle(alerts);

  return positions
    .map((position): FleetUnit => {
      const signal = resolveSignal(position, trackingDown);
      // Con el rastreo caído solo se afirma la última posición conocida.
      const alertCount = trackingDown ? 0 : (position.unreadAlertCount ?? 0);
      return {
        id: position.vehicleId,
        name: position.vehicleEconomicNumber,
        position,
        signal,
        courseDeg: signal === "moving" ? position.courseDeg : null,
        alertCount,
        needsAttention: !trackingDown && (alertCount > 0 || signal === "stale"),
        ...resolveDetailLine({
          position,
          signal,
          trackingDown,
          alert: latest.get(position.vehicleId),
          alertCount,
          nowMs,
        }),
        age: position.recordedAt
          ? formatRelativeTime(position.recordedAt, nowMs).toLowerCase()
          : monitoringCopy.fleet.noData,
        hasLocation:
          signal !== "waiting" &&
          position.latitude != null &&
          position.longitude != null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
}

export function searchFleetUnits(
  units: readonly FleetUnit[],
  search: string,
): FleetUnit[] {
  const query = search.trim().toLowerCase();
  if (!query) return [...units];
  return units.filter(({ position: p }) =>
    [
      p.vehicleEconomicNumber,
      p.vehiclePlate,
      p.imei,
      p.vehicleBrand,
      p.vehicleModel,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
}

export function filterFleetUnits(
  units: readonly FleetUnit[],
  filter: FleetFilter,
): FleetUnit[] {
  return filter === "offline"
    ? units.filter((unit) => unit.signal === "offline")
    : [...units];
}

export function groupFleetUnits(units: readonly FleetUnit[]): FleetGroups {
  return {
    attention: units.filter((u) => u.needsAttention),
    rest: units.filter((u) => !u.needsAttention && u.signal !== "waiting"),
    waiting: units.filter((u) => !u.needsAttention && u.signal === "waiting"),
  };
}

export function countFleetSignals(units: readonly FleetUnit[]) {
  const count = (...signals: FleetUnitSignal[]) =>
    units.filter((u) => signals.includes(u.signal)).length;
  return {
    online: count("moving", "stopped", "online"),
    stale: count("stale"),
    offline: count("offline"),
    waiting: count("waiting"),
  };
}

/** Nombre accesible del marcador; no menciona velocidad ni rumbo si el dato es viejo. */
export function fleetMarkerLabel(unit: FleetUnit): string {
  const copy = monitoringCopy.fleet;
  const speed =
    unit.signal === "moving" && unit.position.speedKmh != null
      ? copy.speed(unit.position.speedKmh)
      : null;
  return [
    unit.name,
    fleetSignalLabel(unit.signal),
    speed,
    unit.age,
    unit.alertCount > 0 ? copy.unreadAlerts(unit.alertCount) : null,
  ]
    .filter(Boolean)
    .join(", ");
}
