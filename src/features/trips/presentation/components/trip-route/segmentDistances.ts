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
        /** Km a mano que terminan en este tramo, en orden de ruta. */
        readonly manual: readonly ManualSegmentDistance[];
        /** Si la persona puede conservarlos; si no, solo se le informan. */
        readonly canKeep: boolean;
      }
    | {
        readonly kind: "unlocated";
        readonly fields: SegmentDistanceFields;
        /** Km a mano que terminan en este tramo; se conserva el último. */
        readonly manual: readonly ManualSegmentDistance[];
        /** Paradas del tramo que faltan de ubicar. */
        readonly missing: readonly string[];
      }
  );

export type AskedSegmentDistance = Extract<SegmentDistancePlan, { kind: "ask" }>;

/** Preguntas (`questionKey`) en las que la persona eligió conservar los km a mano. */
export type KeptManualSegments = ReadonlySet<string>;

export function questionKey(item: AskedSegmentDistance): string {
  return `${item.index}:${item.key}`;
}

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
  readonly index: number;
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

/** Tramos guardados que se vuelven uno porque se quitaron las paradas de en medio. */
function joinedSegments(
  previous: readonly CreateStopInput[],
  next: readonly CreateStopInput[],
  from: CreateStopInput,
  to: CreateStopInput,
): { first: number; last: number } | null {
  if (!from.sourceStopId || !to.sourceStopId) return null;
  const positionOf = (stop: CreateStopInput) =>
    previous.findIndex((item) => item.sourceStopId === stop.sourceStopId);
  const start = positionOf(from);
  const end = positionOf(to);
  if (start < 0 || end - start < 2) return null;
  const remaining = new Set(next.map((stop) => stop.sourceStopId));
  const wereRemoved = previous
    .slice(start + 1, end)
    .every((stop) => !remaining.has(stop.sourceStopId));
  return wereRemoved ? { first: start, last: end - 1 } : null;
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
      index: offset,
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
  // Si varios tramos se vuelven uno, le tocan todos los que une.
  const isManual = (item: PreviousSegment) =>
    item.fields.distanceSource === "manual" && hasKm(item.fields);
  const joined = segments.map(({ from, to }) =>
    joinedSegments(previous, next, from, to),
  );
  const taken = segments.map(({ to }, i) => {
    if (same[i] || !to.sourceStopId) return [];
    const range = joined[i];
    if (!range) {
      return [take((item) => isManual(item) && item.toId === to.sourceStopId)];
    }
    return available.filter(
      (item) =>
        isManual(item) && item.index >= range.first && item.index <= range.last,
    );
  });
  segments.forEach(({ from }, i) => {
    if (same[i] || joined[i] || taken[i]![0] || !from.sourceStopId) return;
    taken[i] = [
      take((item) => isManual(item) && item.fromId === from.sourceStopId),
    ];
  });
  const manualBySegment = taken.map((items) =>
    items
      .filter((item) => item !== undefined)
      .map(
        ({ fromLabel, toLabel, fields }): ManualSegmentDistance => ({
          fromLabel,
          toLabel,
          km: fields.distanceFromPreviousKm!,
          fields,
        }),
      ),
  );

  return segments.map(({ from, to }, i): SegmentDistancePlan => {
    const planned = {
      index: i + 1,
      fromLabel: createStopPlaceLabel(from, i),
      toLabel: createStopPlaceLabel(to, i + 1),
    };
    const segment = toSegment(from, to);
    const kept = same[i];
    const manual = manualBySegment[i]!;

    if (kept && !(options.fillMissing && segment && !hasKm(kept.fields))) {
      return { ...planned, kind: "keep", fields: kept.fields };
    }
    if (!segment) {
      return {
        ...planned,
        kind: "unlocated",
        fields: manual.at(-1)?.fields ?? NO_DISTANCE,
        manual,
        missing: [
          ...(isLocated(from) ? [] : [planned.fromLabel]),
          ...(isLocated(to) ? [] : [planned.toLabel]),
        ],
      };
    }

    const key = segmentPairKey(segment);
    if (manual.length > 0) {
      return {
        ...planned,
        kind: "ask",
        key,
        segment,
        manual,
        // Si varios tramos se vuelven uno, cada km medía solo una parte.
        canKeep: joined[i] === null,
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
    if (
      item.kind === "ask" &&
      item.canKeep &&
      keptManual.has(questionKey(item))
    ) {
      return withDistanceFields(stop, item.manual[0]!.fields);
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
