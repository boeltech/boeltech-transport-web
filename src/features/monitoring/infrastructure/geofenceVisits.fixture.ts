/**
 * Las 13 filas del contrato B2b (§4) como las manda el API, más la de otra empresa.
 * Datos ficticios. Ahora: 12 ene 2027, 14:20 del Centro.
 */
import type { GeofenceTypeCode } from "../domain";
import type {
  ApiGeofenceVisit,
  ApiGeofenceVisitFiltersResponse,
  ApiGeofenceVisitMoment,
  ApiGeofenceVisitPlace,
  ApiGeofenceVisitsEnvelope,
} from "./mappers";

export const VISITS_NOW = "2027-01-12T20:20:00.000Z";

/** Día de enero de 2027 y hora del Centro → UTC. */
export function central(day: number, time: string): string {
  return new Date(
    `2027-01-${String(day).padStart(2, "0")}T${time}:00-06:00`,
  ).toISOString();
}

const exact = (day: number, time: string): ApiGeofenceVisitMoment => ({
  at: central(day, time),
  approximate: false,
  not_before: null,
});
const approx = (
  day: number,
  time: string,
  notBefore: string,
): ApiGeofenceVisitMoment => ({
  at: central(day, time),
  approximate: true,
  not_before: central(day, notBefore),
});
/** Los ids son UUID, como en el API: la página ignora los que no lo son. */
export const fixtureId = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** «V-14» → id que termina en 14. */
export const unitId = (unit: string): string =>
  fixtureId(Number(unit.slice(2)));

const place = (
  id: string,
  name: string,
  type: GeofenceTypeCode,
  deleted = false,
): ApiGeofenceVisitPlace => ({ geofence_id: id, name, type, deleted });

export const PLACES = {
  vallarin: place(fixtureId(101), "CEDIS Vallarín", "client"),
  plantaSur: place(fixtureId(102), "Planta Sur", "client"),
  patioNorte: place(fixtureId(103), "Patio Norte", "yard"),
  taller: place(fixtureId(104), "Taller Central", "yard"),
  olmo: place(fixtureId(105), "Pensión Olmo", "yard", true),
  dosArcos: place(fixtureId(106), "CEDIS Dos Arcos", "client"),
  arroyo: place(fixtureId(107), "Bodega Arroyo", "client"),
  mezquital: place(fixtureId(108), "Planta Mezquital", "client"),
  quelite: place(fixtureId(109), "Terminal Quelite", "client"),
  saltillo: place(fixtureId(110), "Patio Saltillo", "yard"),
  tresCerros: place(fixtureId(111), "Planta Tres Cerros", "client"),
  laurel: place(fixtureId(112), "Patio Laurel", "yard"),
};

function visit(
  id: string,
  unit: string,
  visitPlace: ApiGeofenceVisitPlace,
  overrides: Partial<ApiGeofenceVisit>,
): ApiGeofenceVisit {
  return {
    id,
    vehicle: { id: unitId(unit), economic_number: unit },
    place: visitPlace,
    status: "exited",
    entry: null,
    exit: null,
    last_inside_at: central(12, "14:15"),
    closed_at: null,
    close_reason: null,
    duration_min: null,
    duration_approximate: false,
    has_gap: false,
    is_corrected: false,
    ...overrides,
  };
}

export const VISIT_ROWS: ApiGeofenceVisit[] = [
  visit("1", "V-15", PLACES.vallarin, {
    status: "inside",
    entry: approx(12, "11:30", "11:05"),
    duration_min: 165,
    duration_approximate: true,
  }),
  visit("2", "V-14", PLACES.plantaSur, {
    status: "inside",
    entry: exact(12, "10:05"),
    duration_min: 250,
  }),
  visit("3", "V-03", PLACES.patioNorte, {
    status: "no_recent_data",
    entry: exact(12, "09:20"),
    last_inside_at: central(12, "11:20"),
    duration_min: 120,
  }),
  visit("4", "V-11", PLACES.taller, {
    status: "inside",
    entry: exact(3, "08:15"),
    duration_min: 13320,
  }),
  visit("5", "V-08", PLACES.plantaSur, {
    entry: exact(12, "07:40"),
    exit: exact(12, "09:15"),
    last_inside_at: central(12, "09:10"),
    duration_min: 95,
  }),
  visit("6", "V-09", PLACES.olmo, {
    status: "closed",
    entry: exact(11, "10:10"),
    last_inside_at: central(11, "16:10"),
    closed_at: central(11, "16:20"),
    close_reason: "geofence_deleted",
    duration_min: 360,
  }),
  visit("7", "V-05", PLACES.dosArcos, {
    entry: exact(11, "10:05"),
    exit: approx(11, "14:20", "13:50"),
    last_inside_at: central(11, "13:50"),
    duration_min: 255,
    duration_approximate: true,
  }),
  visit("8", "V-12", PLACES.arroyo, {
    status: "closed",
    entry: exact(10, "10:15"),
    last_inside_at: central(10, "16:15"),
    closed_at: central(10, "16:20"),
    close_reason: "unlinked",
    duration_min: 360,
  }),
  visit("9", "V-06", PLACES.plantaSur, {
    entry: exact(10, "08:30"),
    exit: exact(10, "15:00"),
    last_inside_at: central(10, "14:55"),
    duration_min: 390,
    duration_approximate: true,
    has_gap: true,
  }),
  visit("10", "V-04", PLACES.mezquital, {
    status: "closed",
    entry: exact(9, "10:18"),
    last_inside_at: central(9, "16:18"),
    closed_at: central(9, "16:20"),
    close_reason: "geofence_changed",
    duration_min: 360,
  }),
  visit("11", "V-10", PLACES.quelite, {
    entry: exact(9, "09:05"),
    exit: exact(9, "12:40"),
    last_inside_at: central(9, "12:35"),
    duration_min: 215,
    is_corrected: true,
  }),
  visit("12", "V-02", PLACES.saltillo, {
    exit: exact(8, "14:20"),
    last_inside_at: central(8, "14:15"),
  }),
  visit("13", "V-08", PLACES.plantaSur, {
    entry: exact(7, "22:30"),
    exit: exact(8, "01:10"),
    last_inside_at: central(8, "01:05"),
    duration_min: 160,
  }),
];

/** V-03, cuando el último dato fue fuera y la salida no está confirmada. */
export const EXIT_UNCONFIRMED_ROW: ApiGeofenceVisit = {
  ...VISIT_ROWS[2]!,
  status: "exit_unconfirmed",
};

/** 1C: otra empresa, fuera de «7 días». */
export const SERVICE_ENDED_ROW = visit("14", "V-01", PLACES.laurel, {
  status: "closed",
  entry: exact(5, "10:12"),
  last_inside_at: central(5, "16:12"),
  closed_at: central(5, "16:20"),
  close_reason: "service_ended",
  duration_min: 360,
});

export function visitsEnvelope(
  data: ApiGeofenceVisit[],
  overrides: Partial<ApiGeofenceVisitsEnvelope> = {},
): ApiGeofenceVisitsEnvelope {
  return {
    data,
    pagination: {
      page: 1,
      page_size: 50,
      total: data.length,
      total_pages: data.length > 0 ? 1 : 0,
    },
    tracking: { available: true, data_until: VISITS_NOW },
    recording_enabled: true,
    empty_reason: data.length > 0 ? null : "no_results",
    ...overrides,
  };
}

export const VISIT_FILTERS: ApiGeofenceVisitFiltersResponse = {
  vehicles: [
    "V-02", "V-03", "V-04", "V-05", "V-06", "V-08", "V-09",
    "V-10", "V-11", "V-12", "V-14", "V-15", "V-16",
  ].map((unit) => ({ id: unitId(unit), economic_number: unit })),
  places: Object.values(PLACES)
    .filter((p) => p !== PLACES.laurel)
    .sort((a, b) => a.name.localeCompare(b.name, "es")),
};
