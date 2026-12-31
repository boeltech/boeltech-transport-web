import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { CENTRAL_TIME_ZONE } from "./formatClockTime";

const copy = monitoringCopy.geofences;
const METERS = new Intl.NumberFormat("es-MX");
const DATE = new Intl.DateTimeFormat("es-MX", {
  timeZone: CENTRAL_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function sortGeofences(geofences: readonly Geofence[]): Geofence[] {
  return [...geofences].sort((a, b) =>
    a.name.localeCompare(b.name, "es", { numeric: true }),
  );
}

/** Por nombre, sin distinguir acentos ni mayúsculas. */
export function searchGeofences(
  geofences: readonly Geofence[],
  search: string,
): Geofence[] {
  const query = normalize(search);
  return geofences.filter((geofence) =>
    normalize(geofence.name).includes(query),
  );
}

/** «12 geocercas · 8 clientes, 4 patios». */
export function geofencesContext(geofences: readonly Geofence[]): string {
  const clients = geofences.filter((g) => g.type === "client").length;
  return copy.context(geofences.length, clients, geofences.length - clients);
}

/** «Cliente · 200 m». */
export function geofenceSummary({ type, radiusM }: Geofence): string {
  return copy.summary(copy.type[type], METERS.format(radiusM));
}

export function geofenceMarkerLabel(geofence: Geofence): string {
  return copy.markerLabel(
    geofence.name,
    copy.type[geofence.type],
    METERS.format(geofence.radiusM),
  );
}

/** «Creada por Rosa Arce el 11 ene 2027». */
export function geofenceCreated(geofence: Geofence): string {
  return copy.detail.createdBy(
    geofence.createdByName,
    DATE.format(new Date(geofence.createdAt)),
  );
}
