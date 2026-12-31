import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MatrixSegmentInput } from "@shared/geolocation/contracts/geoPorts";

const post = vi.hoisted(() => vi.fn());
vi.mock("@shared/api", () => ({
  apiClient: { post },
  mapSingleResponse: (raw: unknown) => raw,
}));

vi.mock("@shared/geolocation/infrastructure/GeoProviderFactory", async () => {
  const { MapboxDistanceMatrixAdapter } = await import(
    "@shared/geolocation/infrastructure/mapbox/MapboxDistanceMatrixAdapter"
  );
  return {
    createGeoProviderBundle: () => ({
      distanceMatrixProvider: new MapboxDistanceMatrixAdapter(),
    }),
  };
});

import {
  lookupSegmentDistances,
  resetSegmentDistanceLookup,
  segmentPairKey,
} from "./segmentDistanceLookup";

const segment = (latitude: number): MatrixSegmentInput => ({
  origin: { latitude: 20.58, longitude: -100.38 },
  destination: { latitude, longitude: -101.68 },
});
const A = segment(21.12);
const B = segment(21.5);

const respond = (segments: MatrixSegmentInput[], extra = {}) => ({
  data: {
    segments: segments.map((_, index) => ({
      distanceKm: 176.94 + index,
      provider: "mapbox",
      source: "mapbox_matrix",
      confidence: "high",
      computedAt: "2027-01-12T18:00:00.000Z",
      outcome: "map",
      ...extra,
    })),
  },
});
const answerWith = (extra = {}) =>
  post.mockImplementation(async (_url, body: { segments: MatrixSegmentInput[] }) =>
    respond(body.segments, extra),
  );

beforeEach(() => {
  vi.useFakeTimers();
  resetSegmentDistanceLookup();
  post.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("lookupSegmentDistances", () => {
  it("consulta en un solo lote y entrega cada km con un decimal", async () => {
    answerWith();
    const results = await lookupSegmentDistances([A, B]);

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/geo/distance-segments", {
      segments: [A, B],
    });
    expect(results.get(segmentPairKey(A))?.distanceKm).toBe(176.9);
    expect(results.get(segmentPairKey(B))?.distanceKm).toBe(177.9);
  });

  it("recuerda 30 minutos lo que dijo el mapa", async () => {
    answerWith();
    await lookupSegmentDistances([A]);
    vi.advanceTimersByTime(29 * 60_000);
    await lookupSegmentDistances([A, B]);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]![1]).toEqual({ segments: [B] });

    vi.advanceTimersByTime(2 * 60_000);
    await lookupSegmentDistances([A]);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("no recuerda una distancia estimada", async () => {
    answerWith({ source: "haversine_fallback", outcome: "no_response" });
    await lookupSegmentDistances([A]);
    await lookupSegmentDistances([A]);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("comparte la consulta que ya está en curso", async () => {
    answerWith();
    await Promise.all([lookupSegmentDistances([A]), lookupSegmentDistances([A])]);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("si el mapa no contesta en 5 segundos usa la distancia estimada", async () => {
    post.mockReturnValue(new Promise(() => {}));
    const pending = lookupSegmentDistances([A]);
    await vi.advanceTimersByTimeAsync(4_000);
    const joined = lookupSegmentDistances([A]);
    await vi.advanceTimersByTimeAsync(1_000);

    const result = (await pending).get(segmentPairKey(A))!;
    expect(result).toMatchObject({
      source: "haversine_fallback",
      outcome: "no_response",
    });
    expect(result.distanceKm).toBeGreaterThan(0);
    // Quien se sumó a la mitad no vuelve a esperar otros 5 segundos.
    expect((await joined).get(segmentPairKey(A))).toBe(result);
  });

  it("si la consulta falla estima solo los tramos pedidos", async () => {
    post.mockRejectedValue({ response: { status: 429 } });
    const results = await lookupSegmentDistances([A]);
    expect([...results.keys()]).toEqual([segmentPairKey(A)]);
    expect(results.get(segmentPairKey(A))?.outcome).toBe("no_response");
  });

  it("un 0 del mapa no se muestra ni se recuerda: usa la estimada", async () => {
    answerWith({ distanceKm: 0 });
    const result = (await lookupSegmentDistances([A])).get(segmentPairKey(A))!;
    expect(result.outcome).toBe("no_route");
    expect(result.source).toBe("haversine_fallback");
    expect(result.distanceKm).toBeGreaterThan(0);

    await lookupSegmentDistances([A]);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("unos metros del mapa no se redondean a 0", async () => {
    answerWith({ distanceKm: 0.02 });
    expect(
      (await lookupSegmentDistances([A])).get(segmentPairKey(A)),
    ).toMatchObject({ distanceKm: 0.1, outcome: "map" });
  });

  it("deduce el resultado de la fuente cuando la API no lo manda", async () => {
    answerWith({ outcome: undefined });
    expect(
      (await lookupSegmentDistances([A])).get(segmentPairKey(A))?.outcome,
    ).toBe("map");
    answerWith({ outcome: undefined, source: "haversine_fallback" });
    expect(
      (await lookupSegmentDistances([B])).get(segmentPairKey(B))?.outcome,
    ).toBe("no_response");
  });
});
