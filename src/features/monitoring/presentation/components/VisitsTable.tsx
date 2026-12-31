import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@shared/ui/table";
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
const HEADERS = [
  { label: columns.unit, width: "w-[108px]" },
  { label: columns.place, width: "w-[18.5%]" },
  { label: columns.entry, width: "w-[156px]" },
  { label: columns.exit, width: "w-[156px]" },
  { label: columns.duration, width: "w-[15%]" },
  // Sin ancho: toma el resto.
  { label: columns.notes, width: undefined },
];
const CELL = "h-14 text-[13px] leading-[18px]";

export function VisitsTable({
  visits,
  nowMs,
}: {
  readonly visits: readonly GeofenceVisit[];
  readonly nowMs: number;
}) {
  return (
    <Table
      density="list"
      className="table-fixed tabular-nums"
      aria-label={monitoringCopy.visits.title}
      data-testid="visits-table"
    >
      <TableHeader>
        <TableRow>
          {HEADERS.map(({ label, width }) => (
            <TableHead key={label} scope="col" className={width}>
              {label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {visits.map((visit) => {
          const text = describeVisit(visit, nowMs);
          return (
            <TableRow key={visit.id} data-testid={`visit-${visit.id}`}>
              <TableCell className={`${CELL} wrap-anywhere`}>
                <span className="text-sm font-semibold">
                  {visit.vehicle.economicNumber}
                </span>
              </TableCell>
              <TableCell className={CELL}>
                <div className="flex items-center gap-2">
                  <VisitPlaceGlyph place={visit.place} />
                  <div className="min-w-0 wrap-anywhere">
                    <span className="block font-medium">
                      <VisitPlaceName place={visit.place} />
                    </span>
                    <span className="block text-xs leading-4 text-muted-foreground">
                      {monitoringCopy.geofences.type[visit.place.type]}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className={CELL}>
                <VisitEntry entry={text.entry} />
              </TableCell>
              <TableCell className={CELL}>
                <VisitExit exit={text.exit} />
              </TableCell>
              <TableCell className={CELL}>
                <VisitDuration duration={text.duration} />
              </TableCell>
              <TableCell className={CELL}>
                <VisitNotes notes={text.notes} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
