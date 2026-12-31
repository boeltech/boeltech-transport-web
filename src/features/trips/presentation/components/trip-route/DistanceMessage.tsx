import { AlertCircle, Loader2 } from "lucide-react";

import type { SegmentDistanceMessage } from "./segmentDistanceMessages";

export function DistanceMessage({ message }: { message: SegmentDistanceMessage }) {
  if (message.tone === "plain") return message.text;
  const [before, after] = message.strong
    ? message.text.split(message.strong)
    : [message.text, ""];
  return (
    <span className="inline-flex items-start gap-1.5 align-top">
      {message.tone === "calculating" ? (
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
      )}
      <span>
        {before}
        {message.strong ? <b className="font-semibold">{message.strong}</b> : null}
        {after}
      </span>
    </span>
  );
}
