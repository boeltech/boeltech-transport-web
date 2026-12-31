/**
 * Lectores de las horas de una parada: presencia (real o por revisar) y origen.
 */
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import {
  applyTimelineToTripDetailCache,
  applyTripDetailTrackingPatch,
} from "@features/trips/application/hooks/tracking/syncTripDetailFromTimeline";
import {
  hasStopArrived,
  hasStopDeparted,
  listPendingStopTimes,
  TripStatus,
  tripQueryKeys,
  type Trip,
  type TripStop,
} from "@features/trips/domain";
import { mapApiStop } from "@features/trips/infrastructure/api/mappers";
import {
  mapApiTrackingEvent,
  mapApiTrackingTimeline,
} from "@features/trips/infrastructure/api/tracking-mappers";
import type { ApiStopTimes } from "@features/trips/infrastructure/api/stop-times-mappers";
import {
  apiCorrection,
  apiEvent,
  apiStop,
  apiTimeline,
  EMPTY_TIME,
  inRouteTimes,
  mx,
  pendingReport,
  registeredTime,
  STOP_IDS,
  TRIP_ID,
} from "@features/trips/test/stopTimesFixture";

import { stopTimesCopy } from "../copy/tripDetail/stopTimesCopy";
import { findOriginAwaitingArrival } from "../components/trackingStopEligibility";
import { isTripStopImmutableMidTrip } from "../components/trip-route/isStopImmutableMidTrip";
import {
  getStopOperationalVisitState,
  getStopTimeDisplayRows,
} from "../components/trip-route/tripRouteDetailHelpers";
import { canDeclareFalseTrip } from "../components/trip-tracking/canDeclareFalseTrip";
import { originStopAlreadyArrived } from "../components/trip-tracking/resolveDispatchLocationIntent";
import {
  buildStopPlanRealLines,
  isStopWaitingPhase,
} from "../components/trip-tracking/trackingItineraryRail";
import { buildEventMarkers } from "../components/trip-tracking/trackingMapHelpers";
import {
  findStopAtDock,
  resolveTrackingTrafficLight,
} from "../components/trip-tracking/trackingTrafficLight";
import { buildTripRouteDetailView } from "../pages/tripDetailRouteData";
import { canOperateCargoAtStop } from "../utils/trackingCargoGating";
import {
  describeStopTimeConflict,
  describeStopTimeLimit,
  formatStopTimeEventTitle,
  resolveStopTimeDisplay,
} from "./stopTimeDisplay";

function stopWith(
  times: Partial<ApiStopTimes>,
  overrides: Parameters<typeof apiStop>[0] = {},
): TripStop {
  return mapApiStop(
    apiStop({
      ...overrides,
      times: { arrival: EMPTY_TIME, departure: EMPTY_TIME, ...times },
    }),
  );
}

const pendingArrival = { ...EMPTY_TIME, report: pendingReport() };
const clientPending = {
  at: null,
  source: null,
  report: { status: "pending" as const },
};

describe("presencia", () => {
  it.each([
    ["por revisar", pendingArrival],
    ["por confirmar, sin hora (cliente)", clientPending],
  ])("una llegada %s hace avanzar la parada", (_name, arrival) => {
    const stop = stopWith({ arrival }, { status: "in_progress" });
    expect(hasStopArrived(stop)).toBe(true);
    expect(hasStopDeparted(stop)).toBe(false);
    expect(findStopAtDock([stop])).toBe(stop);
    expect(isStopWaitingPhase(stop)).toBe(true);
    expect(getStopOperationalVisitState(stop, "waypoint")).toBe("at_stop");
    expect(canOperateCargoAtStop(stop, TripStatus.IN_PROGRESS)).toBe(true);
    expect(
      canDeclareFalseTrip({ tripStatus: TripStatus.IN_PROGRESS, stops: [stop] }),
    ).toBe(true);
  });

  it("una repetida no cuenta como otra hora por revisar", () => {
    const { stops } = mapApiTrackingTimeline(apiTimeline());
    expect(
      listPendingStopTimes(stops).map(({ stop, kind }) => [stop.id, kind]),
    ).toEqual([[STOP_IDS.third, "arrival"]]);
  });

  it("el origen por revisar ya llegó y ya salió", () => {
    const origin = stopWith(
      { arrival: pendingArrival, departure: pendingArrival },
      { stop_type: ["origin"] },
    );
    expect(findOriginAwaitingArrival([origin])).toBeUndefined();
    expect(originStopAlreadyArrived(origin)).toBe(true);
    expect(isTripStopImmutableMidTrip(origin)).toBe(true);
    expect(getStopOperationalVisitState(origin, "origin")).toBe("visited");
  });

  it("el semáforo no mide el tiempo en andén con una hora por revisar", () => {
    const stop = stopWith({ arrival: pendingArrival });
    expect(
      resolveTrackingTrafficLight({
        tripStatus: TripStatus.IN_PROGRESS,
        hasOpenIncident: false,
        now: new Date(mx("23:00")),
        estimatedArrival: new Date(mx("23:30")),
        stops: [stop],
      }),
    ).not.toBe("stopped");
  });
});

describe("origen de la hora", () => {
  const closed = (source: "calculated_at_close" | "trip_close", clock: string) =>
    registeredTime(clock, "", { source, correction: null });

  it("solo la registrada se llama real en Ruta", () => {
    const row = (arrival: ApiStopTimes["arrival"]) =>
      getStopTimeDisplayRows(stopWith({ arrival }), "destination")[0]!;
    expect(row(registeredTime("09:25", "Irene")).label).toBe("Llegada real");
    expect(row(closed("calculated_at_close", "10:25")).label).toBe(
      "Calculada al cerrar",
    );
    expect(row(closed("trip_close", "18:30")).label).toBe("Hora del cierre");
    expect(stopTimesCopy.tripClose.departure).toBe("Salida con hora del cierre");
    expect(row(pendingArrival).label).toBe("Llegada por revisar");
    expect(row(clientPending)).toMatchObject({
      label: "Llegada por confirmar",
      value: "",
    });
  });

  it("solo la registrada se llama real junto al plan", () => {
    const line = (arrival: ApiStopTimes["arrival"]) =>
      buildStopPlanRealLines(stopWith({ arrival }), "destination")[0]!.summary;
    expect(line(registeredTime("09:25", "Irene"))).toBe(
      "Llegada plan — · real 09:25 a.m.",
    );
    expect(line(closed("calculated_at_close", "10:25"))).toBe(
      "Llegada plan — · calculada al cerrar 10:25 a.m.",
    );
    expect(line(pendingArrival)).toBe("Llegada plan — · por revisar: 10:15 a.m.");
    expect(line(clientPending)).toBe("Llegada plan — · por confirmar");
  });

  it("destino sin confirmar al cerrar: gana la del conductor, no la del cierre", () => {
    const stop = stopWith({
      arrival: {
        ...closed("trip_close", "18:30"),
        report: pendingReport({ status: "unconfirmed", reported_at: mx("08:05") }),
      },
    });
    expect(resolveStopTimeDisplay(stop, "arrival")).toEqual({
      state: "unconfirmed",
      at: new Date(mx("08:05")),
    });
  });
});

describe("Ruta, escala sin salida", () => {
  const kinds = (stop: ReturnType<typeof stopWith>) =>
    getStopTimeDisplayRows(stop, "waypoint").map((row) => row.kind);

  it("con times omite la salida sin hora; sin times queda como antes", () => {
    const stop = stopWith({ arrival: registeredTime("09:25", "Irene") });
    expect(kinds(stop)).toEqual(["arrival"]);
    expect(kinds({ ...stop, times: undefined })).toEqual(["arrival", "departure"]);
    expect(
      kinds({ ...stop, estimatedDeparture: new Date(mx("10:30")) }),
    ).toEqual(["arrival", "departure"]);
    expect(
      kinds(stopWith({ departure: registeredTime("10:30", "Irene") })),
    ).toEqual(["arrival", "departure"]);
  });
});

describe("salida del origen: la hora del despacho no se toma como real", () => {
  const times = inRouteTimes();
  times.origin = {
    arrival: times.origin.arrival,
    departure: {
      ...EMPTY_TIME,
      report: pendingReport({ reported_at: mx("06:05") }),
    },
  };
  const timeline = mapApiTrackingTimeline(apiTimeline({ times }));
  const dispatchedAt = new Date(mx("05:50"));
  const cachedTrip = {
    id: TRIP_ID,
    status: TripStatus.IN_PROGRESS,
    actualDeparture: dispatchedAt,
    actualArrival: null,
    mileage: { start: 1, end: null },
    stops: timeline.stops,
  } as unknown as Trip;

  it("el riel y Ruta no usan la hora del viaje", () => {
    const origin = timeline.stops[0]!;
    const tripTimes = { actualDeparture: dispatchedAt };
    expect(buildStopPlanRealLines(origin, "origin", tripTimes)[0]).toMatchObject(
      { realValue: "06:05 a.m.", summary: "Salida plan — · por revisar: 06:05 a.m." },
    );
    expect(getStopTimeDisplayRows(origin, "origin", tripTimes)[0]?.label).toBe(
      "Salida por revisar",
    );
    const notDeparted = stopWith({}, { stop_type: ["origin"] });
    expect(
      getStopOperationalVisitState(notDeparted, "origin", tripTimes),
    ).toBe("pending");
    expect(
      buildStopPlanRealLines(notDeparted, "origin", tripTimes)[0]?.realValue,
    ).toBe("—");
  });

  it("la caché acepta el vacío del servidor y no la vuelve a llenar", () => {
    const queryClient = new QueryClient();
    const key = tripQueryKeys.detail(TRIP_ID);
    queryClient.setQueryData(key, cachedTrip);
    applyTimelineToTripDetailCache(queryClient, TRIP_ID, timeline);
    expect(queryClient.getQueryData<Trip>(key)?.actualDeparture).toBeNull();

    applyTripDetailTrackingPatch(queryClient, TRIP_ID, {
      status: TripStatus.IN_PROGRESS,
      actualDeparture: dispatchedAt,
    });
    expect(queryClient.getQueryData<Trip>(key)?.actualDeparture).toBeNull();
  });

  it("sin times, la caché conserva y adelanta la salida como antes", () => {
    const queryClient = new QueryClient();
    const key = tripQueryKeys.detail(TRIP_ID);
    const oldStops = timeline.stops.map((stop) => ({ ...stop, times: undefined }));
    queryClient.setQueryData(key, { ...cachedTrip, stops: oldStops });
    applyTimelineToTripDetailCache(queryClient, TRIP_ID, {
      ...timeline,
      stops: oldStops,
    });
    expect(queryClient.getQueryData<Trip>(key)?.actualDeparture).toEqual(
      dispatchedAt,
    );
    const patched = new Date(mx("06:00"));
    applyTripDetailTrackingPatch(queryClient, TRIP_ID, {
      actualDeparture: patched,
    });
    expect(queryClient.getQueryData<Trip>(key)?.actualDeparture).toEqual(patched);
  });

  it("la vista de Ruta tampoco recurre al detalle", () => {
    expect(
      buildTripRouteDetailView(cachedTrip, timeline).trip.actualDeparture,
    ).toBeNull();
  });
});

describe("textos", () => {
  const at = new Date(mx("10:15"));
  const conflict = (overrides: object) => ({
    reason: "before_previous" as const,
    stopId: STOP_IDS.second,
    stopName: "Bodega Lindero",
    kind: "departure" as const,
    at: new Date(mx("10:30")),
    ...overrides,
  });

  it.each([
    [
      conflict({}),
      "La mandó el conductor, pero es anterior a la salida de Bodega Lindero (10:30).",
    ],
    [
      conflict({ reason: "future", at: null }),
      "La mandó el conductor, pero es una hora futura.",
    ],
    [
      conflict({ reason: "before_own_arrival", kind: "arrival" }),
      "La mandó el conductor, pero es anterior a la llegada a esta parada (10:30).",
    ],
    [
      conflict({ reason: "after_next", kind: "arrival" }),
      "La mandó el conductor, pero es posterior a la llegada a Bodega Lindero (10:30).",
    ],
    [
      conflict({ at: new Date(mx("10:30", "2027-01-13")) }),
      "La mandó el conductor, pero es anterior a la salida de Bodega Lindero (13 ene, 10:30).",
    ],
  ])("explica el choque %#", (value, expected) => {
    expect(describeStopTimeConflict(value, at)).toBe(expected);
  });

  it.each([
    [apiCorrection({ min_at: mx("07:30"), max_at: mx("10:30") }), "Debe quedar entre 07:30 y 10:30."],
    [apiCorrection({ min_at: mx("09:25") }), "No puede ser anterior a las 09:25 ni futura."],
    [apiCorrection({ max_at: mx("07:30") }), "No puede ser posterior a las 07:30."],
    [apiCorrection(), "No puede ser futura."],
  ])("muestra el límite que manda la API %#", (api, expected) => {
    const toDate = (value?: string | null) => (value ? new Date(value) : null);
    expect(
      describeStopTimeLimit(
        { minAt: toDate(api.min_at), maxAt: toDate(api.max_at) },
        at,
      ),
    ).toBe(expected);
  });

  it("cuenta las horas por revisar al cerrar", () => {
    expect(stopTimesCopy.pendingAtClose(1)).toBe(
      "Queda 1 hora por revisar. Después del cierre no podrás corregirla.",
    );
    expect(stopTimesCopy.pendingAtClose(2)).toBe(
      "Quedan 2 horas por revisar. Después del cierre no podrás corregirlas.",
    );
  });

  it("con el límite de otro día, la frase lleva la fecha", () => {
    const limit = (minAt: Date | null, maxAt: Date | null) =>
      describeStopTimeLimit({ minAt, maxAt }, new Date(mx("00:40", "2027-01-13")));
    const other = new Date(mx("09:25"));
    expect(limit(other, null)).toBe(
      "No puede ser anterior al 12 ene, 09:25, ni futura.",
    );
    expect(limit(null, other)).toBe("No puede ser posterior al 12 ene, 09:25.");
    expect(limit(other, new Date(mx("01:10", "2027-01-13")))).toBe(
      "Debe quedar entre 12 ene, 09:25 y 01:10.",
    );
  });

  it("sin choque dice que ya se puede usar", () => {
    expect(describeStopTimeConflict(null, at)).toBe(
      "La mandó el conductor. Ya no choca con otra hora.",
    );
  });

  it("titula llegadas y salidas con el nombre de la parada", () => {
    const { stops, events } = mapApiTrackingTimeline(apiTimeline());
    expect(events.map((event) => formatStopTimeEventTitle(event, stops))).toEqual([
      "Salida de Bodega Lindero",
      "Llegada a Bodega Lindero",
      "Salida de Planta Cobre",
      "Llegada a Planta Cobre",
    ]);
    const withoutTimes = stops.map((stop) => ({ ...stop, times: undefined }));
    expect(formatStopTimeEventTitle(events[0]!, withoutTimes)).toBeNull();
  });

  it("titula la corrección en la bitácora, salvo que la hora no cambie", () => {
    const { stops } = mapApiTrackingTimeline(apiTimeline());
    const corrected = (previous: string) =>
      formatStopTimeEventTitle(
        mapApiTrackingEvent(
          apiEvent({
            occurred_at: mx("09:05"),
            correction: { previous_occurred_at: mx(previous), from: "event" },
          }),
        ),
        stops,
      );
    expect(corrected("09:25")).toBe(
      "Llegada a Bodega Lindero corregida: 09:25 → 09:05",
    );
    expect(corrected("09:05")).toBe("Llegada a Bodega Lindero");
  });

  it("el mapa no marca un evento reemplazado", () => {
    const event = (id: string, replaced: boolean) =>
      mapApiTrackingEvent(apiEvent({ id, replaced, latitude: 19, longitude: -99 }));
    expect(
      buildEventMarkers([event("a", true), event("b", false)]).map((m) => m.id),
    ).toEqual(["b"]);
  });
});
