import type { SegmentDistanceResults } from "@shared/geolocation";

import { tripDetailCopy } from "../../copy";
import type { ManualSegmentDistance, SegmentDistancePlan } from "./segmentDistances";
import { formatRouteKm } from "./tripRouteDetailHelpers";

const copy = tripDetailCopy.route.distance;

export type SegmentDistanceMessage = {
  readonly tone: "plain" | "estimated" | "calculating";
  readonly text: string;
  /** Parte del texto que va resaltada. */
  readonly strong?: string;
};

type ChangedSegment = Exclude<SegmentDistancePlan, { kind: "keep" }>;

type UnlocatedSegment = Extract<ChangedSegment, { kind: "unlocated" }>;

export function changedSegments(
  plan: readonly SegmentDistancePlan[],
): ChangedSegment[] {
  return plan.filter((item): item is ChangedSegment => item.kind !== "keep");
}

export function manualChangedText(manual: ManualSegmentDistance): string {
  return copy.manualChanged(
    manual.fromLabel,
    manual.toLabel,
    formatRouteKm(manual.km),
  );
}

/** Falta una ubicación: cuál y, si había km a mano, con cuáles se queda. */
function unlocatedTexts(item: UnlocatedSegment): string[] {
  const kept = item.manual.at(-1);
  return [
    ...(item.manual.length > 1 ? item.manual.map(manualChangedText) : []),
    item.missing.length === 1
      ? copy.locateOne(item.missing[0]!)
      : copy.locateBoth,
    ...(kept ? [copy.previousKept(formatRouteKm(kept.km))] : []),
  ];
}

export function resultMessage(
  item: Extract<ChangedSegment, { kind: "query" | "ask" }>,
  results: SegmentDistanceResults,
  single: boolean,
): SegmentDistanceMessage | null {
  const result = results.get(item.key);
  if (!result || !(result.distanceKm > 0)) return null;
  const km = formatRouteKm(result.distanceKm);
  const fromMap = result.outcome === "map";
  if (!single) {
    return fromMap
      ? {
          tone: "plain",
          text: copy.segmentFromMap(item.fromLabel, item.toLabel, km),
        }
      : {
          tone: "estimated",
          text: copy.segmentEstimated(item.fromLabel, item.toLabel, km),
        };
  }
  return fromMap
    ? { tone: "plain", text: copy.fromMap(km) }
    : { tone: "estimated", text: copy.estimated(km), strong: `${km} km` };
}

/**
 * Qué se le dice a la persona de los tramos que cambiaron. Los que tenían km a mano
 * no se repiten aquí: los dice su pregunta.
 */
export function segmentDistanceMessages(
  plan: readonly SegmentDistancePlan[],
  results: SegmentDistanceResults,
  isCalculating: boolean,
): SegmentDistanceMessage[] {
  if (plan.length === 0) return [{ tone: "plain", text: copy.locateBoth }];
  const changed = changedSegments(plan);
  const messages: SegmentDistanceMessage[] = [];
  const unlocated = new Set<string>();
  for (const item of changed) {
    if (item.kind === "query") {
      const message = resultMessage(item, results, changed.length === 1);
      if (message) messages.push(message);
    } else if (item.kind === "unlocated") {
      unlocatedTexts(item).forEach((text) => unlocated.add(text));
    }
  }
  if (isCalculating) {
    return [{ tone: "calculating", text: copy.calculating }];
  }
  return [
    ...messages,
    ...[...unlocated].map((text) => ({ tone: "plain" as const, text })),
  ];
}

const NOTE_MAX_SEGMENTS = 3;

/**
 * Aviso al guardar, un renglón por dato: las distancias que quedaron estimadas y los km
 * a mano que se conservaron por falta de ubicación. Lo que se preguntó ya se dijo ahí.
 */
export function savedDistancesNote(
  plan: readonly SegmentDistancePlan[],
  results: SegmentDistanceResults,
): string | undefined {
  const estimated = plan.filter(
    (item) =>
      item.kind === "query" && results.get(item.key)?.outcome !== "map",
  ) as Extract<ChangedSegment, { kind: "query" }>[];
  const texts = estimated.flatMap(
    (item) => resultMessage(item, results, estimated.length === 1)?.text ?? [],
  );
  const kept = plan.flatMap((item) =>
    item.kind === "unlocated" && item.manual.length > 0
      ? unlocatedTexts(item)
      : [],
  );
  const lines = [
    ...(texts.length > 1 ? [copy.mapUnavailable] : []),
    ...texts.slice(0, NOTE_MAX_SEGMENTS),
    ...(texts.length > NOTE_MAX_SEGMENTS
      ? [copy.more(texts.length - NOTE_MAX_SEGMENTS)]
      : []),
    ...new Set(kept),
  ];
  return lines.length > 0 ? lines.join("\n") : undefined;
}

/** Con nota, el aviso de guardado advierte y dura lo suficiente para leerla. */
export function savedToastTone(note: string | undefined) {
  return note
    ? ({ variant: "warning", duration: 10_000 } as const)
    : ({ variant: "success" } as const);
}
