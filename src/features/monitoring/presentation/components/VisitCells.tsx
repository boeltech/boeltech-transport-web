import { Info } from "lucide-react";
import type { GeofenceVisitPlace } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import type {
  VisitExitText,
  VisitMomentText,
  VisitNote,
} from "../utils/visitDisplay";
import { GeofenceGlyph } from "./GeofenceGlyph";

const copy = monitoringCopy.visits;
const RANGE_CLASS = "block text-xs leading-4 text-muted-foreground";

function NoData() {
  return <span className="text-muted-foreground">{copy.noData}</span>;
}

function Moment({ time, range }: VisitMomentText) {
  return (
    <>
      {time}
      {range ? <span className={RANGE_CLASS}>{range}</span> : null}
    </>
  );
}

export function VisitEntry({
  entry,
}: {
  readonly entry: VisitMomentText | null;
}) {
  return entry ? <Moment {...entry} /> : <NoData />;
}

export function VisitExit({ exit }: { readonly exit: VisitExitText }) {
  if (exit.kind === "time") return <Moment {...exit} />;
  if (exit.kind === "noData") return <NoData />;
  return (
    <span className="flex items-center gap-2 font-semibold">
      <span className="size-2 shrink-0 rounded-full bg-current" aria-hidden />
      {copy.inside}
    </span>
  );
}

export function VisitDuration({
  duration,
}: {
  readonly duration: string | null;
}) {
  return duration ?? <NoData />;
}

export function VisitPlaceName({
  place,
}: {
  readonly place: GeofenceVisitPlace;
}) {
  return (
    <>
      {place.name}
      {place.deleted ? (
        <span className="font-normal"> {copy.deleted}</span>
      ) : null}
    </>
  );
}

export function VisitPlaceGlyph({
  place,
}: {
  readonly place: GeofenceVisitPlace;
}) {
  return <GeofenceGlyph kind={place.type} className="shrink-0" />;
}

export function VisitNotes({ notes }: { readonly notes: readonly VisitNote[] }) {
  return notes.map(({ text, isDoubt }) => (
    <p
      key={text}
      className="flex gap-1.5 text-xs leading-4 text-muted-foreground"
    >
      {isDoubt ? (
        <Info className="mt-px size-3.5 shrink-0" aria-hidden />
      ) : null}
      <span className="text-balance">{text}</span>
    </p>
  ));
}
