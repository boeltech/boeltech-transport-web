import { monitoringCopy } from "../copy/monitoringCopy";
import type { FleetUnit } from "./fleetUnits";
import { formatClockTime, isSameDay } from "./formatClockTime";

const INTEGER = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
/** Una detenida puede seguir en línea con un reporte de hasta 150 min. */
const RECENT_MS = 5 * 60_000;

export interface FleetUnitDetail {
  /** Dato viejo: se avisa que no es actual. */
  readonly isOld: boolean;
  /** Hora del dato; con dato viejo va en negrita y seguida de `warning`. */
  readonly time: string;
  readonly warning: string | null;
  readonly alerts: string | null;
  readonly location: {
    readonly latitude: number;
    readonly longitude: number;
    /** «latitud, longitud», igual a lo que se copia. */
    readonly coordinates: string;
    /** Texto de la API ya listo; `null` si hay que buscarlo. */
    readonly address: string | null;
    /** Geocerca donde está detenida o, con dato viejo, donde quedó. */
    readonly place: { readonly geofenceId: string; readonly label: string } | null;
  } | null;
  /** `null` en cada dato que falta: nunca se lee como 0. */
  readonly readings:
    | { readonly battery: string | null; readonly odometer: string | null }
    | "noSignal";
  readonly copiedMessage: string;
}

function isNumber(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value);
}

/** Dirección sin el país al final; `null` si viene vacía. */
export function cleanFleetAddress(
  address: string | null | undefined,
): string | null {
  return address?.trim().replace(/,\s*M[eé]xico\.?$/i, "").trim() || null;
}

function resolveTime(
  { signal, age, position }: FleetUnit,
  trackingDown: boolean,
  nowMs: number,
): string {
  const copy = monitoringCopy.fleet.detail;
  const clock = formatClockTime(position.recordedAt, nowMs);
  if (signal === "waiting") return monitoringCopy.fleet.signal.waiting;
  if (trackingDown) return copy.lastData(clock, age);
  if (signal === "stale" || signal === "offline") {
    return copy.lastSignal(clock, age);
  }
  if (signal === "stopped") return copy.lastReport(clock, age);
  return copy.currentData(formatWhen(position.recordedAt, nowMs), age);
}

/** «de las 13:38» o «del 10 ene, 18:05». */
function formatWhen(iso: string | null, nowMs: number): string {
  const copy = monitoringCopy.fleet.detail;
  const clock = formatClockTime(iso, nowMs);
  return isSameDay(iso, nowMs) ? copy.atTime(clock) : copy.onDate(clock);
}

export function buildFleetUnitDetail(params: {
  unit: FleetUnit;
  trackingDown: boolean;
  /** Dato viejo con la consulta en camino: aún no se afirma que el rastreo falla. */
  rechecking?: boolean;
  nowMs: number;
}): FleetUnitDetail {
  const { unit, trackingDown, rechecking = false, nowMs } = params;
  const { position, signal } = unit;
  const copy = monitoringCopy.fleet.detail;
  const isOld = signal === "stale" || signal === "offline";
  const isPastReport =
    isOld ||
    (signal === "stopped" &&
      position.recordedAt != null &&
      nowMs - Date.parse(position.recordedAt) > RECENT_MS);

  const { latitude, longitude, place } = position;
  const location =
    unit.hasLocation && isNumber(latitude) && isNumber(longitude)
      ? {
          latitude,
          longitude,
          coordinates: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
          address: cleanFleetAddress(position.address),
          place:
            place && (isOld || signal === "stopped")
              ? {
                  geofenceId: place.geofenceId,
                  label: isOld ? copy.lastPlace(place.name) : place.name,
                }
              : null,
        }
      : null;

  let warning: string | null = null;
  if (isOld) {
    warning =
      trackingDown && !rechecking ? copy.trackingDown : copy.notCurrent;
  }

  return {
    isOld,
    time: resolveTime(unit, trackingDown, nowMs),
    warning,
    alerts:
      unit.alertCount >= 2
        ? monitoringCopy.fleet.unreadAlerts(unit.alertCount)
        : null,
    location,
    // Se mira la señal de la unidad: con el rastreo caído aún vale lo último recibido.
    readings:
      position.status === "offline"
        ? "noSignal"
        : {
            battery: isNumber(position.batteryPct)
              ? `${Math.round(position.batteryPct)}%`
              : null,
            odometer: isNumber(position.odometerKm)
              ? `${INTEGER.format(position.odometerKm)} km`
              : null,
          },
    copiedMessage: isPastReport
      ? copy.copiedOld(formatWhen(position.recordedAt, nowMs), unit.age)
      : copy.copied,
  };
}
