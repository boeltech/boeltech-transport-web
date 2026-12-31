import type {
  MatrixSegmentInput,
  SegmentDistanceResult,
} from "@shared/geolocation/contracts/geoPorts";
import { createGeoProviderBundle } from "@shared/geolocation/infrastructure/GeoProviderFactory";

import {
  CalculateSegmentsDistanceUseCase,
  estimateSegmentDistance,
} from "./useCases/CalculateSegmentsDistanceUseCase";

/** Lo más que se espera al mapa; después se usa la distancia estimada. */
export const SEGMENT_DISTANCE_TIMEOUT_MS = 5_000;
const MEMORY_MS = 30 * 60_000;

export type SegmentDistanceResults = ReadonlyMap<string, SegmentDistanceResult>;

const remembered = new Map<
  string,
  { result: SegmentDistanceResult; expiresAt: number }
>();
const inFlight = new Map<string, Promise<SegmentDistanceResult>>();

/** Identidad de un tramo: origen y destino a 6 decimales, en ese orden. */
export function segmentPairKey({
  origin,
  destination,
}: MatrixSegmentInput): string {
  return [origin, destination]
    .map((point) => `${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`)
    .join(">");
}

/** Un decimal. Un 0 del mapa no es una distancia: se usa la estimada. */
function normalizeResult(
  segment: MatrixSegmentInput,
  result: SegmentDistanceResult,
): SegmentDistanceResult {
  if (!(result.distanceKm > 0)) {
    return { ...estimateSegmentDistance(segment), outcome: "no_route" };
  }
  return {
    ...result,
    distanceKm: Math.max(Math.round(result.distanceKm * 10) / 10, 0.1),
  };
}

function requestSegments(
  segments: MatrixSegmentInput[],
): Promise<SegmentDistanceResult[]> {
  const { distanceMatrixProvider } = createGeoProviderBundle();
  const estimated = () => segments.map(estimateSegmentDistance);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<SegmentDistanceResult[]>((resolve) => {
    timer = setTimeout(() => resolve(estimated()), SEGMENT_DISTANCE_TIMEOUT_MS);
  });
  return Promise.race([
    new CalculateSegmentsDistanceUseCase(distanceMatrixProvider)
      .execute(segments)
      .catch(estimated),
    deadline,
  ]).finally(() => clearTimeout(timer));
}

/**
 * Distancia por tramo. Consulta una sola vez cada pareja: reutiliza lo que el mapa
 * respondió en los últimos 30 minutos y lo que ya está en curso. Nunca rechaza.
 */
export async function lookupSegmentDistances(
  segments: readonly MatrixSegmentInput[],
): Promise<SegmentDistanceResults> {
  const wanted = new Map(
    segments.map((segment) => [segmentPairKey(segment), segment] as const),
  );
  const now = Date.now();
  const pending = [...wanted].filter(([key]) => {
    const known = remembered.get(key);
    if (known && known.expiresAt <= now) remembered.delete(key);
    return !remembered.has(key) && !inFlight.has(key);
  });

  if (pending.length > 0) {
    const batch = requestSegments(pending.map(([, segment]) => segment));
    pending.forEach(([key, segment], index) => {
      inFlight.set(
        key,
        batch.then((results) => {
          const result = normalizeResult(
            segment,
            results[index] ?? estimateSegmentDistance(segment),
          );
          if (result.outcome === "map") {
            remembered.set(key, { result, expiresAt: Date.now() + MEMORY_MS });
          }
          inFlight.delete(key);
          return result;
        }),
      );
    });
  }

  return new Map(
    await Promise.all(
      [...wanted.keys()].map(
        async (key) =>
          [key, remembered.get(key)?.result ?? (await inFlight.get(key))!] as const,
      ),
    ),
  );
}

/** Solo para pruebas. */
export function resetSegmentDistanceLookup(): void {
  remembered.clear();
  inFlight.clear();
}
