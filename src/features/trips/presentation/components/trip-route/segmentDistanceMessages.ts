import type { SegmentDistanceResults } from "@shared/geolocation";

import { tripDetailCopy } from "../../copy";
import type { KeptManualSegments, SegmentDistancePlan } from "./segmentDistances";
import { formatRouteKm } from "./tripRouteDetailHelpers";

const copy = tripDetailCopy.route.distance;

export type SegmentDistanceMessage = {
  readonly tone: "plain" | "estimated" | "calculating";
  readonly text: string;
  /** Parte del texto que va resaltada. */
  readonly strong?: string;
};

type ChangedSegment = Exclude<SegmentDistancePlan, { kind: "keep" }>;

function resultMessage(
  item: Extract<ChangedSegment, { kind: "query" | "ask" }>,
  results: SegmentDistanceResults,
  single: boolean,
): SegmentDistanceMessage | null {
  const result = results.get(item.key);
  if (!result) return null;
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
  const changed = plan.filter(
    (item): item is ChangedSegment => item.kind !== "keep",
  );
  const messages: SegmentDistanceMessage[] = [];
  const unlocated = new Set<string>();
  for (const item of changed) {
    if (item.kind === "query") {
      const message = resultMessage(item, results, changed.length === 1);
      if (message) messages.push(message);
    } else if (item.kind === "unlocated") {
      unlocated.add(
        item.missing.length === 1
          ? copy.locateOne(item.missing[0]!)
          : copy.locateBoth,
      );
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

/** Aviso al guardar sin panel: solo si alguna distancia quedó estimada. */
export function estimatedDistancesNote(
  plan: readonly SegmentDistancePlan[],
  results: SegmentDistanceResults,
  kept: KeptManualSegments = new Set(),
): string | undefined {
  const estimated = plan.filter(
    (item) =>
      (item.kind === "query" || item.kind === "ask") &&
      !kept.has(item.key) &&
      results.get(item.key)?.outcome !== "map",
  );
  if (estimated.length === 0) return undefined;
  return estimated
    .map((item) =>
      item.kind === "query" || item.kind === "ask"
        ? resultMessage(item, results, estimated.length === 1)?.text
        : undefined,
    )
    .filter(Boolean)
    .join(" ");
}
