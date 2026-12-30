import { z } from "zod";
import type { Geofence, GeofenceTypeCode } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";

const copy = monitoringCopy.geofences.form;

export const GEOFENCE_RADIUS = { min: 100, max: 1000, step: 50, initial: 200 };
export const GEOFENCE_NAME = { min: 2, max: 40 };

export interface GeofenceFormPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** Domicilio de origen; `owner` es de quién es. */
export interface GeofenceFormSource {
  readonly id: string;
  readonly owner: string;
}

export interface GeofenceFormValues {
  coordinates: string;
  name: string;
  type: GeofenceTypeCode | null;
  radius: string;
  /** Lo que se guarda. `coordinates` es solo el texto que se ve y se escribe. */
  point: GeofenceFormPoint | null;
  source: GeofenceFormSource | null;
}

/** 5 decimales, como «Copiar» en la ficha de la unidad. */
export function formatCoordinates({
  latitude,
  longitude,
}: GeofenceFormPoint): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

/** 0,0 es un GPS sin ubicación, no un lugar. */
export function isUsablePoint(latitude: number, longitude: number): boolean {
  return (
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    (latitude !== 0 || longitude !== 0)
  );
}

export function parseCoordinates(text: string): GeofenceFormPoint | null {
  const match = /^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:,\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*\)?$/.exec(
    text.trim(),
  );
  if (!match) return null;
  // Los 7 decimales que guarda el servidor.
  const latitude = Number(Number(match[1]).toFixed(7));
  const longitude = Number(Number(match[2]).toFixed(7));
  return isUsablePoint(latitude, longitude) ? { latitude, longitude } : null;
}

/** Metros enteros dentro del rango, o `null`. Acepta «1,000». */
export function parseRadius(text: string): number | null {
  const clean = text.trim();
  if (!/^(\d+|\d{1,3}(,\d{3})+)$/.test(clean)) return null;
  const meters = Number(clean.replaceAll(",", ""));
  return meters >= GEOFENCE_RADIUS.min && meters <= GEOFENCE_RADIUS.max
    ? meters
    : null;
}

/** Sube o baja 50 m sin salirse del rango, aunque lo escrito esté fuera. */
export function stepRadius(text: string, direction: 1 | -1): string {
  const current = Number(text.trim().replaceAll(",", ""));
  const from =
    text.trim() && Number.isFinite(current) ? current : GEOFENCE_RADIUS.initial;
  const next = Math.round(from) + direction * GEOFENCE_RADIUS.step;
  return String(
    Math.min(GEOFENCE_RADIUS.max, Math.max(GEOFENCE_RADIUS.min, next)),
  );
}

/** Como los cuenta el servidor, no como `String.length`. */
const characters = (text: string) => [...text];

export function toGeofenceName(text: string): string {
  return characters(text.trim()).slice(0, GEOFENCE_NAME.max).join("").trim();
}

export const geofenceFormSchema = z.object({
  coordinates: z
    .string()
    .min(1, copy.errors.pointMissing)
    .refine(
      (text) => !text || parseCoordinates(text) !== null,
      copy.errors.coordinates,
    ),
  name: z
    .string()
    .trim()
    .min(1, copy.errors.nameRequired)
    .refine((name) => {
      const { length } = characters(name);
      return (
        length === 0 ||
        (length >= GEOFENCE_NAME.min && length <= GEOFENCE_NAME.max)
      );
    }, copy.errors.nameLength),
  type: z.custom<GeofenceTypeCode | null>().transform((type, ctx) => {
    if (type) return type;
    ctx.addIssue({ code: "custom", message: copy.errors.type });
    return z.NEVER;
  }),
  radius: z.string().transform((text, ctx) => {
    const radius = parseRadius(text);
    if (radius != null) return radius;
    ctx.addIssue({ code: "custom", message: copy.errors.radius });
    return z.NEVER;
  }),
  // «Guardar» se apaga sin punto: aquí ya no puede faltar.
  point: z
    .custom<GeofenceFormPoint | null>((value) => value != null)
    .transform((point) => point!),
  source: z.custom<GeofenceFormSource | null>(),
});

export type GeofenceFormResult = z.output<typeof geofenceFormSchema>;

export function toFormValues(geofence: Geofence | null): GeofenceFormValues {
  if (!geofence) {
    return {
      coordinates: "",
      name: "",
      type: null,
      radius: String(GEOFENCE_RADIUS.initial),
      point: null,
      source: null,
    };
  }
  const point = {
    latitude: geofence.latitude,
    longitude: geofence.longitude,
  };
  return {
    coordinates: formatCoordinates(point),
    name: geofence.name,
    type: geofence.type,
    radius: String(geofence.radiusM),
    point,
    source: geofence.sourceAddress && {
      id: geofence.sourceAddress.id,
      owner: geofence.sourceAddress.label,
    },
  };
}

/** T12. Entre tipos distintos manda Patio; entre iguales, la más cercana. */
export function crossingText(type: GeofenceTypeCode, other: Geofence): string {
  return copy.crossing(
    other.name,
    type === other.type
      ? copy.crossingNearest
      : copy.crossingByType(monitoringCopy.geofences.type.yard),
  );
}
