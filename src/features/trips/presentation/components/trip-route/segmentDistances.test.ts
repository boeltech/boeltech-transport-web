import { describe, expect, it } from "vitest";

import { StopType, type CreateStopInput } from "@features/trips/domain";
import { segmentPairKey, type SegmentDistanceResult } from "@shared/geolocation";

import { insertWaypointStop, resequenceStops } from "./buildReplaceStopsPayload";
import {
  applySegmentDistances,
  askedSegments,
  estimateSegments,
  planSegmentDistances,
  questionKey,
  segmentsToQuery,
} from "./segmentDistances";

const PLACES = {
  "Patio Norte": { latitude: 20.58, longitude: -100.38 },
  "Bodega Centro": { latitude: 20.52, longitude: -100.81 },
  "Planta Sur": { latitude: 21.12, longitude: -101.68 },
  "Planta Oriente": { latitude: 21.02, longitude: -101.25 },
} as const;
type Place = keyof typeof PLACES;

function stop(
  place: Place,
  extra: Partial<CreateStopInput> = {},
): CreateStopInput {
  return {
    sourceStopId: `id-${place}`,
    sequenceOrder: 1,
    stopType: [StopType.WAYPOINT],
    address: "Calle Uno 1",
    city: "Ciudad",
    locationName: place,
    ...PLACES[place],
    ...extra,
  };
}

const withKm = (
  km: number | undefined,
  source?: CreateStopInput["distanceSource"],
): Partial<CreateStopInput> => ({
  distanceFromPreviousKm: km,
  distanceSource: source,
});

const fromMap = (distanceKm: number): SegmentDistanceResult => ({
  distanceKm,
  provider: "mapbox",
  source: "mapbox_matrix",
  confidence: "high",
  computedAt: "2027-01-12T18:00:00.000Z",
  outcome: "map",
});

const kinds = (previous: CreateStopInput[], next: CreateStopInput[]) =>
  planSegmentDistances(previous, next).map((item) => item.kind);

const route = (km: number | undefined, source?: CreateStopInput["distanceSource"]) => [
  stop("Patio Norte", { stopType: [StopType.ORIGIN] }),
  stop("Planta Sur", {
    stopType: [StopType.DESTINATION],
    ...withKm(km, source),
  }),
];

describe("planSegmentDistances", () => {
  it.each([
    ["del mapa", 176.93, "mapbox_matrix"],
    ["estimado", 182.44, "haversine_fallback"],
    ["a mano", 205.3, "manual"],
    ["sin origen", 190, undefined],
  ] as const)(
    "conserva tal cual un km %s si la pareja no cambió",
    (_, km, source) => {
      const previous = route(km, source);
      const next = previous.map((item) => ({ ...item, notes: "Nota nueva" }));
      const plan = planSegmentDistances(previous, next);

      expect(plan.map((item) => item.kind)).toEqual(["keep"]);
      expect(segmentsToQuery(plan)).toEqual([]);
      expect(applySegmentDistances(next, plan, new Map())[1]).toEqual(next[1]);
    },
  );

  it("agregar una escala consulta dos tramos", () => {
    const previous = route(176.9, "mapbox_matrix");
    const next = insertWaypointStop(
      previous,
      stop("Bodega Centro", { sourceStopId: undefined }),
    );
    const plan = planSegmentDistances(previous, next);

    expect(plan.map((item) => [item.kind, item.fromLabel, item.toLabel])).toEqual([
      ["query", "Patio Norte", "Bodega Centro"],
      ["query", "Bodega Centro", "Planta Sur"],
    ]);
  });

  it("al cambiar el destino solo consulta el último tramo", () => {
    const previous = [
      stop("Patio Norte"),
      stop("Bodega Centro", withKm(62.4, "haversine_fallback")),
      stop("Planta Sur", withKm(118.3, "mapbox_matrix")),
    ];
    const next = [
      previous[0]!,
      previous[1]!,
      { ...previous[2]!, ...PLACES["Planta Oriente"] },
    ];
    expect(kinds(previous, next)).toEqual(["keep", "query"]);
  });

  it("ida y vuelta son tramos distintos", () => {
    const previous = route(176.9, "mapbox_matrix");
    expect(kinds(previous, [previous[1]!, previous[0]!])).toEqual(["query"]);
  });

  it("pregunta por el km a mano cuando cambia la parada de llegada", () => {
    const previous = route(205.3, "manual");
    const next = [
      previous[0]!,
      { ...previous[1]!, locationName: "Planta Oriente", ...PLACES["Planta Oriente"] },
    ];
    expect(askedSegments(planSegmentDistances(previous, next))).toMatchObject([
      {
        toLabel: "Planta Oriente",
        manual: [{ fromLabel: "Patio Norte", toLabel: "Planta Sur", km: 205.3 }],
      },
    ]);
  });

  it("pregunta por el km a mano cuando el destino se reemplaza por otro lugar", () => {
    const previous = route(205.3, "manual");
    const next = [
      previous[0]!,
      stop("Planta Oriente", { sourceStopId: undefined }),
    ];
    expect(kinds(previous, next)).toEqual(["ask"]);
  });

  it("al insertar una escala pregunta una sola vez, en el tramo que llega a la misma parada", () => {
    const previous = route(205.3, "manual");
    const next = insertWaypointStop(
      previous,
      stop("Bodega Centro", { sourceStopId: undefined }),
    );
    expect(kinds(previous, next)).toEqual(["query", "ask"]);
  });

  it("sin ubicación no consulta: conserva el km a mano o queda sin km", () => {
    const sinPunto = { latitude: undefined, longitude: undefined };
    const manual = route(205.3, "manual");
    const manualPlan = planSegmentDistances(manual, [
      manual[0]!,
      { ...manual[1]!, ...sinPunto },
    ]);
    expect(manualPlan).toMatchObject([
      { kind: "unlocated", missing: ["Planta Sur"] },
    ]);
    expect(
      applySegmentDistances(manual, manualPlan, new Map())[1],
    ).toMatchObject({ distanceFromPreviousKm: 205.3, distanceSource: "manual" });

    const map = route(176.9, "mapbox_matrix");
    const mapPlan = planSegmentDistances(map, [
      map[0]!,
      { ...map[1]!, ...sinPunto },
    ]);
    expect(
      applySegmentDistances(map, mapPlan, new Map())[1],
    ).not.toHaveProperty("distanceFromPreviousKm");
  });

  it("una parada sin ubicar que no cambió conserva sus km", () => {
    const previous = route(190, "manual").map((item) => ({
      ...item,
      latitude: undefined,
      longitude: undefined,
    }));
    const plan = planSegmentDistances(previous, previous);
    expect(applySegmentDistances(previous, plan, new Map())[1]).toMatchObject(
      withKm(190, "manual"),
    );
  });

  it("solo «Calcular distancias» consulta una pareja igual sin km", () => {
    const previous = route(undefined);
    expect(kinds(previous, previous)).toEqual(["keep"]);
    expect(
      planSegmentDistances(previous, previous, { fillMissing: true }).map(
        (item) => item.kind,
      ),
    ).toEqual(["query"]);
    const estimated = route(182.4, "haversine_fallback");
    expect(
      planSegmentDistances(estimated, estimated, { fillMissing: true }).map(
        (item) => item.kind,
      ),
    ).toEqual(["keep"]);
  });

  it("dos escalas con el mismo domicilio conservan cada una sus km", () => {
    const visita = (id: string, km: number) =>
      stop("Bodega Centro", { sourceStopId: id, ...withKm(km, "manual") });
    const previous = [
      stop("Patio Norte"),
      visita("v1", 60),
      stop("Patio Norte", { sourceStopId: "p2", ...withKm(61, "manual") }),
      visita("v2", 62),
    ];
    const plan = planSegmentDistances(previous, previous);
    expect(
      applySegmentDistances(previous, plan, new Map()).map(
        (item) => item.distanceFromPreviousKm,
      ),
    ).toEqual([undefined, 60, 61, 62]);
  });
});

describe("applySegmentDistances", () => {
  const previous = route(205.3, "manual");
  const next = resequenceStops([
    previous[0]!,
    { ...previous[1]!, ...PLACES["Planta Oriente"] },
  ]);
  const plan = planSegmentDistances(previous, next);
  const key = segmentPairKey(segmentsToQuery(plan)[0]!);
  const results = new Map([[key, fromMap(142.6)]]);

  it("usa el km nuevo por omisión", () => {
    expect(applySegmentDistances(next, plan, results)[1]).toMatchObject({
      distanceFromPreviousKm: 142.6,
      distanceSource: "mapbox_matrix",
      distanceConfidence: "high",
    });
  });

  it("conserva el km a mano si la persona lo eligió", () => {
    expect(
      applySegmentDistances(
        next,
        plan,
        results,
        new Set([questionKey(askedSegments(plan)[0]!)]),
      )[1],
    ).toMatchObject(withKm(205.3, "manual"));
  });

  describe("dos tramos a mano que se vuelven uno", () => {
    const joined = (first: number, second: number, located = true) => {
      const saved = [
        stop("Patio Norte"),
        stop("Bodega Centro", withKm(first, "manual")),
        stop("Planta Sur", {
          ...withKm(second, "manual"),
          ...(located ? {} : { latitude: undefined, longitude: undefined }),
        }),
      ];
      const after = [saved[0]!, saved[2]!];
      return { after, plan: planSegmentDistances(saved, after) };
    };

    it("informa los dos km en orden de ruta y usa el nuevo, sin conservar", () => {
      const { after, plan: joinedPlan } = joined(62.4, 118.3);
      const [item, ...rest] = askedSegments(joinedPlan);
      expect(rest).toEqual([]);
      expect(item!.manual.map((manual) => manual.km)).toEqual([62.4, 118.3]);
      expect(item!.canKeep).toBe(false);
      expect(
        applySegmentDistances(
          after,
          joinedPlan,
          new Map([[item!.key, fromMap(176.9)]]),
          new Set([questionKey(item!)]),
        )[1],
      ).toMatchObject(withKm(176.9, "mapbox_matrix"));
    });

    it("al quitar varias escalas seguidas informa todos los km a mano", () => {
      const saved = [
        stop("Patio Norte"),
        stop("Bodega Centro", withKm(62.4, "manual")),
        stop("Planta Oriente", withKm(80.1, "manual")),
        stop("Planta Sur", withKm(45.2, "mapbox_matrix")),
      ];
      const [item] = askedSegments(
        planSegmentDistances(saved, [saved[0]!, saved[3]!]),
      );
      expect(item!.manual.map((manual) => manual.km)).toEqual([62.4, 80.1]);
      expect(item!.canKeep).toBe(false);
    });

    it("sin ubicación conserva el que llega a la parada", () => {
      const { after, plan: joinedPlan } = joined(62.4, 118.3, false);
      expect(joinedPlan).toMatchObject([
        { kind: "unlocated", manual: [{ km: 62.4 }, { km: 118.3 }] },
      ]);
      expect(applySegmentDistances(after, joinedPlan, new Map())[1]).toMatchObject(
        withKm(118.3, "manual"),
      );
    });
  });

  it("la vista previa estima solo los tramos nuevos, con un decimal", () => {
    const [estimated] = [...estimateSegments(plan).values()];
    expect(estimated?.source).toBe("haversine_fallback");
    expect(estimated!.distanceKm * 10).toBeCloseTo(
      Math.round(estimated!.distanceKm * 10),
      6,
    );
  });
});
