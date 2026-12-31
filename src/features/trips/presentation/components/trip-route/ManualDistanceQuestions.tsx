import { useId } from "react";
import { AlertCircle } from "lucide-react";

import type { SegmentDistanceResults } from "@shared/geolocation";

import { tripDetailCopy } from "../../copy";
import type { AskedSegmentDistance, KeptManualSegments } from "./segmentDistances";
import { formatRouteKm } from "./tripRouteDetailHelpers";

const copy = tripDetailCopy.route.distance;

export type ManualDistanceQuestionsProps = {
  asked: readonly AskedSegmentDistance[];
  results: SegmentDistanceResults;
  kept: KeptManualSegments;
  onKeptChange: (kept: KeptManualSegments) => void;
  disabled?: boolean;
};

/** Un tramo con km a mano cambió de parada: la persona elige qué distancia se guarda. */
export function ManualDistanceQuestions({
  asked,
  results,
  kept,
  onKeptChange,
  disabled = false,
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
    const keep = kept.has(item.key);
    const labelId = `${groupId}-${item.index}-label`;
    const options = [
      {
        value: "new",
        label: fromMap ? copy.useFromMap(km) : copy.useEstimated(km),
        checked: !keep,
        estimated: !fromMap,
      },
      {
        value: "manual",
        label: copy.keepManual(formatRouteKm(item.manual.km)),
        checked: keep,
        estimated: false,
      },
    ];
    return (
      <fieldset
        key={`${item.index}-${item.key}`}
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
          <p className="font-medium">
            {copy.manualChanged(
              item.manual.fromLabel,
              item.manual.toLabel,
              formatRouteKm(item.manual.km),
            )}
          </p>
        </div>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 sm:min-h-8"
          >
            <input
              type="radio"
              name={`${groupId}-${item.index}`}
              className="h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-[18px] sm:w-[18px]"
              checked={option.checked}
              disabled={disabled}
              onChange={() => choose(item.key, option.value === "manual")}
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
