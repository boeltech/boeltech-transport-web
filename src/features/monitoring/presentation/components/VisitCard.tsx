import type { ReactNode } from "react";
import type { GeofenceVisit } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { describeVisit } from "../utils/visitDisplay";
import {
  VisitDuration,
  VisitEntry,
  VisitExit,
  VisitNotes,
  VisitPlaceGlyph,
  VisitPlaceName,
} from "./VisitCells";

const { columns } = monitoringCopy.visits;

function Row({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Una visita en celular y tableta. */
export function VisitCard({
  visit,
  nowMs,
}: {
  readonly visit: GeofenceVisit;
  readonly nowMs: number;
}) {
  const text = describeVisit(visit, nowMs);
  return (
    <article
      className="h-full rounded-lg border border-border bg-card px-3.5 py-3 tabular-nums"
      data-testid={`visit-${visit.id}`}
    >
      <div className="flex items-center gap-2">
        <VisitPlaceGlyph place={visit.place} />
        <div className="min-w-0 wrap-anywhere">
          <h2 className="text-sm font-semibold leading-5">
            {visit.vehicle.economicNumber} · <VisitPlaceName place={visit.place} />
          </h2>
          <p className="text-xs leading-4 text-muted-foreground">
            {monitoringCopy.geofences.type[visit.place.type]}
          </p>
        </div>
      </div>
      <dl className="mt-2 space-y-1 text-[13px] leading-[18px]">
        <Row label={columns.entry}>
          <VisitEntry entry={text.entry} />
        </Row>
        <Row label={columns.exit}>
          <VisitExit exit={text.exit} />
        </Row>
        <Row label={columns.duration}>
          <VisitDuration duration={text.duration} />
        </Row>
      </dl>
      {text.notes.length > 0 ? (
        <div className="mt-2 space-y-1">
          <VisitNotes notes={text.notes} />
        </div>
      ) : null}
    </article>
  );
}
