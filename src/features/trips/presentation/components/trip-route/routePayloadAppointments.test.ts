import { describe, expect, it } from "vitest";

import {
  StopType,
  TripStatus,
  type CreateStopInput,
  type Trip,
  type TripStop,
} from "@features/trips/domain";
import type { AddressSearchListItem } from "@shared/ui/address-picker/types";

import { buildScheduleDestinationEtaReplaceStops } from "../trip-detail-patch/tripSchedulePatch";
import {
  buildReplaceStopsPayload,
  mapTripStopToStopFormData,
  mergeComposerEndpointDraft,
  removeWaypointFromReplaceStopsPayload,
  upsertComposerStop,
} from "./buildReplaceStopsPayload";
import {
  buildReplanAfterRemoveWaypoint,
  buildReplanAfterReorderWaypoint,
  toReplanPendingStops,
} from "./buildReplanStopsPayload";

/** Hora de México explícita. */
const mx = (clock: string) => new Date(`2027-01-12T${clock}:00-06:00`);

const stop = (id: string, sequenceOrder: number, extra: Partial<TripStop>) =>
  ({
    id,
    sequenceOrder,
    status: "pending",
    address: "Calle Uno 1",
    street: "Calle Uno",
    exteriorNumber: "1",
    city: "Monterrey",
    postalCode: "64000",
    satCountryCode: "MEX",
    satEstadoCode: "NLE",
    satMunicipioCode: "039",
    locationName: "Almacén Sauce",
    latitude: 25.67,
    longitude: -100.32,
    actualDeparture: null,
    appointmentFrom: null,
    appointmentTo: null,
    ...extra,
  }) as unknown as TripStop;

/** Las dos escalas comparten domicilio y tipo; la cita cargada pudo quedar vieja. */
const stops = [
  stop("origen", 1, { stopType: [StopType.ORIGIN, StopType.PICKUP] }),
  stop("escala-1", 2, {
    stopType: [StopType.WAYPOINT, StopType.DELIVERY],
    appointmentFrom: mx("11:00"),
    appointmentTo: mx("12:00"),
  }),
  stop("escala-2", 3, {
    stopType: [StopType.WAYPOINT, StopType.DELIVERY],
    appointmentFrom: mx("16:00"),
  }),
  stop("destino", 4, {
    stopType: [StopType.DESTINATION, StopType.DELIVERY],
    appointmentFrom: mx("18:00"),
  }),
];

const picked = {
  id: "11111111-1111-4111-8111-111111111111",
  ownerType: "client",
  locationName: "Bodega Nueva",
  street: "Calle Dos",
  exteriorNumber: "2",
  postalCode: "64000",
  satStateCode: "NLE",
  satMunicipalityCode: "039",
  latitude: 25.7,
  longitude: -100.3,
} as unknown as AddressSearchListItem;

const sources = (sent: CreateStopInput[]) => sent.map((s) => s.sourceStopId);
const withAppointmentKeys = (sent: CreateStopInput[]) =>
  sent.filter((s) => "appointmentFrom" in s || "appointmentTo" in s);

const edit = (id: string, patch: object) =>
  buildReplaceStopsPayload({
    existingStops: stops,
    editingStopId: id,
    submitted: {
      ...mapTripStopToStopFormData(stops.find((s) => s.id === id)!),
      ...patch,
    },
  });

describe("la ruta no reenvía citas que la persona no tocó", () => {
  it.each<[string, () => CreateStopInput[], (string | undefined)[]]>([
    [
      "nota en otra parada",
      () => edit("origen", { notes: "Tocar el timbre" }),
      ["origen", "escala-1", "escala-2", "destino"],
    ],
    [
      "domicilio de una parada con cita",
      () => edit("escala-1", { street: "Otra calle", postalCode: "64010" }),
      ["origen", "escala-1", "escala-2", "destino"],
    ],
    [
      "agregar escala",
      () =>
        upsertComposerStop({
          existingStops: stops,
          category: "waypoint",
          item: picked,
          waypointOperations: { pickup: false, delivery: true },
        }),
      ["origen", "escala-1", "escala-2", undefined, "destino"],
    ],
    [
      "cambiar destino",
      () =>
        mergeComposerEndpointDraft({
          existingStops: stops,
          draft: { destination: picked },
        }),
      ["origen", "escala-1", "escala-2", undefined],
    ],
    [
      "quitar escala",
      () => removeWaypointFromReplaceStopsPayload(stops, "escala-1"),
      ["origen", "escala-2", "destino"],
    ],
    [
      "programación",
      () =>
        buildScheduleDestinationEtaReplaceStops(
          { stops, status: TripStatus.SCHEDULED } as unknown as Trip,
          {
            scheduledDeparture: "2027-01-12T06:00",
            scheduledArrival: "2027-01-12T17:00",
          },
        )!,
      ["origen", "escala-1", "escala-2", "destino"],
    ],
  ])("%s", (_, build, expected) => {
    const sent = build();
    expect(sources(sent)).toEqual(expected);
    expect(withAppointmentKeys(sent)).toEqual([]);
  });

  it("la cita que la persona cambió o quitó sí va, y solo esa", () => {
    const changed = edit("escala-1", { appointmentFrom: "2027-01-12T13:00:00" });
    expect(withAppointmentKeys(changed)).toEqual([
      expect.objectContaining({
        sourceStopId: "escala-1",
        appointmentFrom: mx("13:00").toISOString(),
        appointmentTo: mx("12:00").toISOString(),
      }),
    ]);

    const removed = edit("escala-2", {
      appointmentFrom: undefined,
      appointmentTo: undefined,
    });
    expect(withAppointmentKeys(removed)).toEqual([
      expect.objectContaining({
        sourceStopId: "escala-2",
        appointmentFrom: null,
        appointmentTo: null,
      }),
    ]);
  });

  it("una parada nueva manda su cita", () => {
    const sent = buildReplaceStopsPayload({
      existingStops: stops,
      submitted: {
        ...mapTripStopToStopFormData(stops[1]!),
        id: undefined,
        stopCategory: "waypoint",
        appointmentFrom: "2027-01-12T17:00:00",
        appointmentTo: undefined,
      },
    });
    expect(withAppointmentKeys(sent)).toEqual([
      expect.objectContaining({
        appointmentFrom: mx("17:00").toISOString(),
        appointmentTo: null,
      }),
    ]);
    expect(withAppointmentKeys(sent)[0]!.sourceStopId).toBeUndefined();
  });
});

describe("al replanear basta el id", () => {
  const replan = (next: CreateStopInput[]) =>
    toReplanPendingStops({ next, existing: stops });

  it.each([
    [
      "nota en otra parada",
      () => replan(edit("escala-2", { notes: "x" })),
      ["origen", "escala-1", "escala-2", "destino"],
    ],
    [
      "agregar una escala con el mismo domicilio que otras",
      () =>
        replan(
          buildReplaceStopsPayload({
            existingStops: stops,
            submitted: {
              ...mapTripStopToStopFormData(stops[1]!),
              stopCategory: "waypoint",
              appointmentFrom: undefined,
              appointmentTo: undefined,
            },
          }),
        ),
      ["origen", "escala-1", "escala-2", undefined, "destino"],
    ],
    [
      "quitar una de dos escalas iguales",
      () => replan(buildReplanAfterRemoveWaypoint(stops, "escala-1")),
      ["origen", "escala-2", "destino"],
    ],
    [
      "reordenar dos escalas iguales",
      () =>
        replan(buildReplanAfterReorderWaypoint(stops, "escala-1", "down")!),
      ["origen", "escala-2", "escala-1", "destino"],
    ],
  ])("%s", (_, build, ids) => {
    const sent = build();
    expect(sent.map((s) => s.id)).toEqual(ids);
    expect(withAppointmentKeys(sent)).toEqual([]);
    for (const s of sent) expect(s).not.toHaveProperty("sourceStopId");
  });
});
