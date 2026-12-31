import type { CreateStopInput } from "@features/trips/domain";
import {
  estimateSegmentDistance,
  segmentPairKey,
  type MatrixSegmentInput,
  type SegmentDistanceResult,
  type SegmentDistanceResults,
} from "@shared/geolocation";

import { resolveRouteStopPlaceLabel } from "../../helpers/routeStopPlaceLabel";

type SegmentDistanceFields = Pick<
  CreateStopInput,
  | "distanceFromPreviousKm"
  | "distanceSource"
  | "distanceProvider"
  | "distanceConfidence"
  | "distanceComputedAt"
>;

type PlannedSegment = {
  readonly fromLabel: string;
  readonly toLabel: string;
};

/** Km a mano de un tramo que cambió una de sus paradas. */
export type ManualSegmentDistance = PlannedSegment & {
  readonly km: number;
  readonly fields: SegmentDistanceFields;
};

/**
 * Qué hacer con los km de un tramo:
 * - `keep`: la pareja no cambió, se queda lo guardado.
 * - `query`: pareja nueva, se consulta.
 * - `ask`: pareja nueva que tenía km a mano, se consulta y se pregunta.
 * - `unlocated`: falta una ubicación; conserva los km a mano o queda sin km.
 */
export type SegmentDistancePlan = PlannedSegment & {
  /** Lugar en la ruta de la parada a la que llega el tramo (desde 1). */
  readonly index: number;
} & (
    | { readonly kind: "keep"; readonly fields: SegmentDistanceFields }
    | {
        readonly kind: "query";
        readonly key: string;
        readonly segment: MatrixSegmentInput;
      }
    | {
        readonly kind: "ask";
        readonly key: string;
        readonly segment: MatrixSegmentInput;
        readonly manual: ManualSegmentDistance;
      }
    | {
        readonly kind: "unlocated";
        readonly fields: SegmentDistanceFields;
        /** Paradas del tramo que faltan de ubicar. */
        readonly missing: readonly string[];
      }
  );

export type AskedSegmentDistance = Extract<SegmentDistancePlan, { kind: "ask" }>;

/** Tramos (`key`) en los que la persona eligió conservar los km a mano. */
export type KeptManualSegments = ReadonlySet<string>;

const NO_DISTANCE: SegmentDistanceFields = {
  distanceFromPreviousKm: undefined,
  distanceSource: undefined,
  distanceProvider: undefined,
  distanceConfidence: undefined,
  distanceComputedAt: undefined,
};

function distanceFieldsOf(stop: CreateStopInput): SegmentDistanceFields {
  return {
    distanceFromPreviousKm: stop.distanceFromPreviousKm,
    distanceSource: stop.distanceSource,
    distanceProvider: stop.distanceProvider,
    distanceConfidence: stop.distanceConfidence,
    distanceComputedAt: stop.distanceComputedAt,
  };
}

function hasKm(fields: SegmentDistanceFields): boolean {
  return (fields.distanceFromPreviousKm ?? 0) > 0;
}

function withDistanceFields(
  stop: CreateStopInput,
  fields: SegmentDistanceFields,
): CreateStopInput {
  const next = { ...stop };
  for (const key of Object.keys(NO_DISTANCE) as (keyof SegmentDistanceFields)[]) {
    delete next[key];
    if (fields[key] !== undefined) Object.assign(next, { [key]: fields[key] });
  }
  return next;
}

function isLocated(stop: CreateStopInput): boolean {
  return Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude);
}

function toSegment(
  from: CreateStopInput,
  to: CreateStopInput,
): MatrixSegmentInput | null {
  if (!isLocated(from) || !isLocated(to)) return null;
  return {
    origin: { latitude: from.latitude!, longitude: from.longitude! },
    destination: { latitude: to.latitude!, longitude: to.longitude! },
  };
}

export function createStopPlaceLabel(
  stop: CreateStopInput,
  index: number,
): string {
  return (
    resolveRouteStopPlaceLabel({
      locationName: stop.locationName ?? null,
      city: stop.city,
      address: stop.address ?? "",
      sequenceOrder: index + 1,
    }) ?? `Parada ${index + 1}`
  );
}

type PreviousSegment = PlannedSegment & {
  readonly key: string | null;
  readonly fromId?: string;
  readonly toId?: string;
  readonly fields: SegmentDistanceFields;
};

/** Identifica el tramo por sus coordenadas o, si falta alguna, por sus paradas. */
function segmentIdentity(
  from: CreateStopInput,
  to: CreateStopInput,
): string | null {
  const segment = toSegment(from, to);
  if (segment) return segmentPairKey(segment);
  if (!from.sourceStopId || !to.sourceStopId) return null;
  const place = (stop: CreateStopInput) =>
    `${stop.sourceStopId}@${stop.latitude ?? ""},${stop.longitude ?? ""}`;
  return `${place(from)}>${place(to)}`;
}

/**
 * Compara la ruta guardada con la nueva y dice qué pasa con los km de cada tramo.
 * `previous` y `next` van en orden de ruta; las paradas guardadas llevan `sourceStopId`.
 */
export function planSegmentDistances(
  previous: readonly CreateStopInput[],
  next: readonly CreateStopInput[],
  options: { /** «Calcular distancias»: consulta también lo que quedó sin km. */ fillMissing?: boolean } = {},
): SegmentDistancePlan[] {
  const available: PreviousSegment[] = previous.slice(1).map((to, offset) => {
    const from = previous[offset]!;
    return {
      key: segmentIdentity(from, to),
      fromId: from.sourceStopId,
      toId: to.sourceStopId,
      fromLabel: createStopPlaceLabel(from, offset),
      toLabel: createStopPlaceLabel(to, offset + 1),
      fields: distanceFieldsOf(to),
    };
  });
  const take = (
    match: (segment: PreviousSegment) => boolean,
  ): PreviousSegment | undefined => {
    const at = available.findIndex(match);
    return at < 0 ? undefined : available.splice(at, 1)[0];
  };

  const segments = next.slice(1).map((to, offset) => {
    const from = next[offset]!;
    return { from, to, identity: segmentIdentity(from, to) };
  });

  // Primero las parejas iguales; una repetida prefiere la de su misma parada.
  const same = segments.map(({ to, identity }) =>
    identity && to.sourceStopId
      ? take(
          (item) => item.key === identity && item.toId === to.sourceStopId,
        )
      : undefined,
  );
  segments.forEach(({ identity }, i) => {
    same[i] ??= identity ? take((item) => item.key === identity) : undefined;
  });

  // Después los km a mano: por la parada a la que llegan y luego por la de salida.
  const isManual = (item: PreviousSegment) =>
    item.fields.distanceSource === "manual" && hasKm(item.fields);
  const manual = segments.map(({ to }, i) =>
    !same[i] && to.sourceStopId
      ? take((item) => isManual(item) && item.toId === to.sourceStopId)
      : undefined,
  );
  segments.forEach(({ from }, i) => {
    if (same[i] || manual[i] || !from.sourceStopId) return;
    manual[i] = take(
      (item) => isManual(item) && item.fromId === from.sourceStopId,
    );
  });

  return segments.map(({ from, to }, i): SegmentDistancePlan => {
    const planned = {
      index: i + 1,
      fromLabel: createStopPlaceLabel(from, i),
      toLabel: createStopPlaceLabel(to, i + 1),
    };
    const segment = toSegment(from, to);
    const kept = same[i];
    const hadManual = manual[i];

    if (kept && !(options.fillMissing && segment && !hasKm(kept.fields))) {
      return { ...planned, kind: "keep", fields: kept.fields };
    }
    if (!segment) {
      return {
        ...planned,
        kind: "unlocated",
        fields: hadManual?.fields ?? NO_DISTANCE,
        missing: [
          ...(isLocated(from) ? [] : [planned.fromLabel]),
          ...(isLocated(to) ? [] : [planned.toLabel]),
        ],
      };
    }

    const key = segmentPairKey(segment);
    if (hadManual) {
      return {
        ...planned,
        kind: "ask",
        key,
        segment,
        manual: {
          fromLabel: hadManual.fromLabel,
          toLabel: hadManual.toLabel,
          km: hadManual.fields.distanceFromPreviousKm!,
          fields: hadManual.fields,
        },
      };
    }
    return { ...planned, kind: "query", key, segment };
  });
}

/** Tramos por consultar, sin repetir los que ya se conservan. */
export function segmentsToQuery(
  plan: readonly SegmentDistancePlan[],
): MatrixSegmentInput[] {
  return plan.flatMap((item) =>
    item.kind === "query" || item.kind === "ask" ? [item.segment] : [],
  );
}

export function askedSegments(
  plan: readonly SegmentDistancePlan[],
): AskedSegmentDistance[] {
  return plan.filter((item) => item.kind === "ask");
}

function fieldsFromResult(
  result: SegmentDistanceResult | undefined,
): SegmentDistanceFields {
  if (!result || !(result.distanceKm > 0)) return NO_DISTANCE;
  return {
    distanceFromPreviousKm: result.distanceKm,
    distanceSource: result.source,
    distanceProvider: result.provider,
    distanceConfidence: result.confidence,
    distanceComputedAt: result.computedAt,
  };
}

/** Pone en cada parada los km que dice el plan. La primera nunca lleva. */
export function applySegmentDistances(
  next: readonly CreateStopInput[],
  plan: readonly SegmentDistancePlan[],
  results: SegmentDistanceResults,
  keptManual: KeptManualSegments = new Set(),
): CreateStopInput[] {
  const byIndex = new Map(plan.map((item) => [item.index, item]));
  return next.map((stop, index) => {
    const item = byIndex.get(index);
    if (!item) return withDistanceFields(stop, NO_DISTANCE);
    if (item.kind === "keep" || item.kind === "unlocated") {
      return withDistanceFields(stop, item.fields);
    }
    if (item.kind === "ask" && keptManual.has(item.key)) {
      return withDistanceFields(stop, item.manual.fields);
    }
    return withDistanceFields(stop, fieldsFromResult(results.get(item.key)));
  });
}

/** Estimación inmediata de los tramos nuevos, para vistas previas. */
export function estimateSegments(
  plan: readonly SegmentDistancePlan[],
): SegmentDistanceResults {
  return new Map(
    segmentsToQuery(plan).map(
      (segment) =>
        [segmentPairKey(segment), estimateSegmentDistance(segment)] as const,
    ),
  );
}
