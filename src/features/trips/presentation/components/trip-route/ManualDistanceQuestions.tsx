import { useId } from "react";
import { AlertCircle } from "lucide-react";

import type { SegmentDistanceResults } from "@shared/geolocation";

import { tripDetailCopy } from "../../copy";
import { DistanceMessage } from "./DistanceMessage";
import { manualChangedText, resultMessage } from "./segmentDistanceMessages";
import {
  questionKey,
  type AskedSegmentDistance,
  type KeptManualSegments,
} from "./segmentDistances";
import { formatRouteKm } from "./tripRouteDetailHelpers";

const copy = tripDetailCopy.route.distance;
const { consequenceSaveRoute } = tripDetailCopy.route.panel;

export type ManualDistanceQuestionsProps = {
  asked: readonly AskedSegmentDistance[];
  results: SegmentDistanceResults;
  kept: KeptManualSegments;
  onKeptChange: (kept: KeptManualSegments) => void;
  /** Dice el tramo nuevo si cambió de nombre; falso si ya se lee al lado. */
  showNewSegment?: boolean;
};

/**
 * Un tramo con km a mano cambió de parada: la persona elige qué distancia se guarda.
 * Si no hay km que conservar, solo se le dice cuáles tenía y cuál se guarda.
 */
export function ManualDistanceQuestions({
  asked,
  results,
  kept,
  onKeptChange,
  showNewSegment = true,
}: ManualDistanceQuestionsProps) {
  const groupId = useId();
  const answered = asked.filter((item) => results.has(item.key));

  const choose = (key: string, keep: boolean) => {
    const next = new Set(kept);
    if (keep) next.add(key);
    else next.delete(key);
    onKeptChange(next);
  };

  return answered.map((item) => {
    const result = results.get(item.key)!;
    const fromMap = result.outcome === "map";
    const km = formatRouteKm(result.distanceKm);
    const key = questionKey(item);
    const renamed = item.manual.some(
      (manual) =>
        manual.fromLabel !== item.fromLabel || manual.toLabel !== item.toLabel,
    );
    const changes = (
      <>
        {item.manual.map((manual, index) => (
          <p key={index} className={item.canKeep ? "font-medium" : undefined}>
            {manualChangedText(manual)}
          </p>
        ))}
        {showNewSegment && renamed ? (
          <p className="text-muted-foreground">
            {consequenceSaveRoute(item.fromLabel, item.toLabel)}
          </p>
        ) : null}
      </>
    );
    if (!item.canKeep) {
      const message = resultMessage(item, results, true);
      return (
        <div
          key={key}
          className="min-w-0 space-y-1 rounded-lg border bg-card px-3.5 py-3 text-sm"
          data-testid="manual-distance-info"
        >
          {changes}
          {message ? (
            <p className="font-medium">
              <DistanceMessage message={message} />
            </p>
          ) : null}
        </div>
      );
    }
    const labelId = `${groupId}-${item.index}-label`;
    const options = [
      {
        keep: false,
        label: fromMap ? copy.useFromMap(km) : copy.useEstimated(km),
        estimated: !fromMap,
      },
      {
        keep: true,
        label: copy.keepManual(formatRouteKm(item.manual[0]!.km)),
        estimated: false,
      },
    ];
    return (
      <fieldset
        key={key}
        aria-labelledby={labelId}
        className="min-w-0 rounded-lg border bg-card px-3.5 py-3 text-sm"
        data-testid="manual-distance-question"
      >
        <div id={labelId} className="space-y-1 pb-1">
          {fromMap ? null : (
            <p className="flex items-start gap-1.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden
              />
              {copy.mapUnavailable}
            </p>
          )}
          {changes}
        </div>
        {options.map((option) => (
          <label
            key={option.label}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 sm:min-h-8"
          >
            <input
              type="radio"
              name={`${groupId}-${item.index}`}
              className="h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-[18px] sm:w-[18px]"
              checked={kept.has(key) === option.keep}
              onChange={() => choose(key, option.keep)}
            />
            <span>{option.label}</span>
            {option.estimated ? (
              <AlertCircle
                className="h-4 w-4 shrink-0 text-warning"
                aria-hidden
              />
            ) : null}
          </label>
        ))}
      </fieldset>
    );
  });
}
