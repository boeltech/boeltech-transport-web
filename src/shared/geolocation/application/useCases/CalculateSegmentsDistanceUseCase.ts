import { estimateRoadDistanceKm } from "@shared/utils/geoUtils";
import type {
  DistanceMatrixProvider,
  MatrixSegmentInput,
  SegmentDistanceResult,
} from "@shared/geolocation/contracts/geoPorts";

/** Estimación local de un tramo, con un decimal. */
export function estimateSegmentDistance({
  origin,
  destination,
}: MatrixSegmentInput): SegmentDistanceResult {
  const km =
    estimateRoadDistanceKm(
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude,
    ) ?? 0;
  const samePoint =
    origin.latitude === destination.latitude &&
    origin.longitude === destination.longitude;
  return {
    // Una parada con 0 km no se puede guardar: entre puntos distintos, mínimo 0.1.
    distanceKm: samePoint ? 0 : Math.max(km, 0.1),
    durationSeconds: null,
    provider: "mapbox",
    source: "haversine_fallback",
    confidence: "low",
    computedAt: new Date().toISOString(),
    outcome: "no_response",
  };
}

/**
 * Calcula distancias para varios tramos vía API batch; si falla la petición,
 * aplica Haversine×1,30 por tramo (misma idea que `CalculateSegmentDistanceUseCase`).
 */
export class CalculateSegmentsDistanceUseCase {
  private readonly distanceMatrixProvider: DistanceMatrixProvider;

  constructor(distanceMatrixProvider: DistanceMatrixProvider) {
    this.distanceMatrixProvider = distanceMatrixProvider;
  }

  async execute(
    segments: MatrixSegmentInput[],
  ): Promise<SegmentDistanceResult[]> {
    if (segments.length === 0) return [];

    const batch = await this.distanceMatrixProvider.segmentsDistance(segments);
    if (batch.ok) return batch.data;

    return segments.map(estimateSegmentDistance);
  }
}
