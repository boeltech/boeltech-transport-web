import { z } from "zod";
import {
  addCalendarDays,
  parseIsoDateParts,
} from "@shared/ui/form/dateFieldUtils";
import { toMexicoDayKey } from "@shared/utils/dateUtils";
import type { GeofenceTypeCode } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";

const copy = monitoringCopy.visits.filters;
/** Contando ambos extremos. */
export const VISITS_MAX_DAYS = 31;

/** Días de la hora del Centro, `YYYY-MM-DD`, ambos incluidos. */
export interface VisitDateRange {
  readonly from: string;
  readonly to: string;
}

export type VisitPeriod =
  | { readonly kind: "last7" | "last30" }
  | ({ readonly kind: "custom" } & VisitDateRange);

export interface VisitFilters {
  readonly vehicleId: string | null;
  readonly geofenceId: string | null;
  readonly type: GeofenceTypeCode | null;
  readonly period: VisitPeriod;
}

export const DEFAULT_VISIT_FILTERS: VisitFilters = {
  vehicleId: null,
  geofenceId: null,
  type: null,
  period: { kind: "last7" },
};

/** Hoy en hora del Centro. */
export function centralToday(nowMs: number): string {
  return toMexicoDayKey(new Date(nowMs).toISOString())!;
}

/** Los últimos `days` días, contando hoy. */
export function lastDays(days: number, today: string): VisitDateRange {
  return { from: addCalendarDays(today, 1 - days), to: today };
}

export function resolveVisitRange(
  period: VisitPeriod,
  today: string,
): VisitDateRange {
  if (period.kind === "custom") return { from: period.from, to: period.to };
  return lastDays(period.kind === "last7" ? 7 : 30, today);
}

export type VisitRangeErrors = Partial<Record<keyof VisitDateRange, string>>;

/** Un error a la vez, en el orden que también revisa el API. `null`: se puede consultar. */
export function visitRangeErrors(
  { from, to }: VisitDateRange,
  today: string,
): VisitRangeErrors | null {
  if (!from || !to) {
    return {
      ...(from ? null : { from: copy.errors.missing }),
      ...(to ? null : { to: copy.errors.missing }),
    };
  }
  if (to > today) return { to: copy.errors.future };
  if (to < from) return { to: copy.errors.order };
  if (to > addCalendarDays(from, VISITS_MAX_DAYS - 1)) {
    return { to: copy.errors.max };
  }
  return null;
}

/** El API rechaza un id que no sea UUID. */
const readId = (value: string | null): string | null =>
  z.uuid().safeParse(value).data ?? null;

/**
 * Filtros de la dirección. Un periodo que no se puede consultar se abre en «7 días» y un
 * id mal escrito se ignora.
 */
export function readVisitFilters(
  params: URLSearchParams,
  today: string,
): VisitFilters {
  const type = params.get("type");
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  let period: VisitPeriod = DEFAULT_VISIT_FILTERS.period;
  if (params.get("period") === "30") period = { kind: "last30" };
  else if (
    parseIsoDateParts(from) &&
    parseIsoDateParts(to) &&
    !visitRangeErrors({ from, to }, today)
  ) {
    period = { kind: "custom", from, to };
  }
  return {
    vehicleId: readId(params.get("vehicle_id")),
    geofenceId: readId(params.get("geofence_id")),
    type: type === "yard" || type === "client" ? type : null,
    period,
  };
}

/** La mayor que acepta el API. */
const MAX_PAGE = 100_000;

/** Página de la dirección; fuera de rango, la primera. */
export function readVisitPage(params: URLSearchParams): number {
  const page = Math.trunc(Number(params.get("page")));
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}

export function writeVisitFilters(
  { vehicleId, geofenceId, type, period }: VisitFilters,
  page = 1,
): URLSearchParams {
  const params = new URLSearchParams();
  if (vehicleId) params.set("vehicle_id", vehicleId);
  if (geofenceId) params.set("geofence_id", geofenceId);
  if (type) params.set("type", type);
  if (period.kind === "last30") params.set("period", "30");
  if (period.kind === "custom") {
    params.set("from", period.from);
    params.set("to", period.to);
  }
  if (page > 1) params.set("page", String(page));
  return params;
}

export function hasVisitFilters(filters: VisitFilters): boolean {
  return (
    filters.vehicleId != null ||
    filters.geofenceId != null ||
    filters.type != null ||
    filters.period.kind !== "last7"
  );
}

const DAY = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** «13 dic 2026 a 12 ene 2027». */
export function formatVisitRange({ from, to }: VisitDateRange): string {
  const day = (date: string) => DAY.format(new Date(`${date}T00:00:00Z`));
  return copy.customRange(day(from), day(to));
}

/** Renglón de filtros puestos: «30 días · V-14 · Planta Sur · Tipo: Cliente». */
export function visitFiltersSummary(
  { vehicleId, geofenceId, type, period }: VisitFilters,
  names: { readonly unit: string | null; readonly place: string | null },
): string {
  const active = [
    vehicleId ? names.unit : null,
    geofenceId ? names.place : null,
    type ? copy.typeActive(monitoringCopy.geofences.type[type]) : null,
  ].filter(Boolean);
  return [
    period.kind === "custom" ? formatVisitRange(period) : copy[period.kind],
    ...(active.length > 0 ? active : [copy.noneActive]),
    // El punto se queda al final del renglón cuando no cabe en uno.
  ].join("\u00a0· ");
}
