import { useState } from "react";

import type { Trip } from "@features/trips/domain";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@shared/ui/card";
import { EntityListTable, type EntityListColumnDef } from "@shared/ui/table";

import { operationCopy } from "../../copy";
import { TripScheduleInlineEditor } from "./TripScheduleInlineEditor";
import {
  buildScheduleComparisonRows,
  buildScheduleFooterText,
  type ScheduleComparisonRow,
} from "./buildScheduleComparisonRows";

const copy = operationCopy;

const COLUMNS: EntityListColumnDef<ScheduleComparisonRow>[] = [
  {
    id: "event",
    header: copy.scheduleTable.event,
    kind: "text",
    accessor: (row) => (
      <span className="font-semibold text-foreground">{row.event}</span>
    ),
  },
  {
    id: "scheduled",
    header: copy.scheduleTable.scheduled,
    kind: "text",
    accessor: (row) => row.scheduled,
  },
  {
    id: "actual",
    header: copy.scheduleTable.actual,
    kind: "text",
    // En dos renglones: con uno, la columna crece y la hora se corta.
    accessor: (row) =>
      row.actualSource ? (
        <span className="flex flex-col">
          <span>{row.actualSource}</span> <span>{row.actual}</span>
        </span>
      ) : (
        row.actual
      ),
  },
  {
    id: "difference",
    header: copy.scheduleTable.difference,
    kind: "text",
    accessor: (row) => row.difference,
  },
  {
    id: "mileageKm",
    header: copy.scheduleTable.mileageKm,
    kind: "number",
    accessor: (row) => row.mileageKm,
  },
];

const SCHEDULE_BLOCKED_REASON_ID = "trip-schedule-completed-blocked-reason";

export interface TripResumenScheduleCardProps {
  trip: Trip;
  canEdit: boolean;
  /** E-2: blocked visible — botón visible deshabilitado; no entra a edición. */
  editBlockedVisible?: boolean;
  /** F-3: frase de Completado junto al botón deshabilitado. */
  editBlockedReason?: string | null;
}

export function TripResumenScheduleCard({
  trip,
  canEdit,
  editBlockedVisible = false,
  editBlockedReason = null,
}: TripResumenScheduleCardProps) {
  const [editing, setEditing] = useState(false);
  const rows = buildScheduleComparisonRows(trip);
  const footer = buildScheduleFooterText(trip);
  /** F-2: si el editor ya estaba abierto, no se desmonta al pasar a blocked. E-2: sin abrir, el botón sigue deshabilitado. */
  const showEditor = editing && (canEdit || editBlockedVisible);
  const showEditChrome = (canEdit || editBlockedVisible) && !editing;
  const showCompletedBlockedReason =
    showEditChrome && Boolean(editBlockedReason) && !canEdit;

  return (
    <Card data-testid="trip-operation-schedule-card">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base">{copy.section.schedule}</CardTitle>
            <CardDescription>{copy.hint.schedule}</CardDescription>
          </div>
          {showEditChrome ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={!canEdit}
              aria-describedby={
                showCompletedBlockedReason
                  ? SCHEDULE_BLOCKED_REASON_ID
                  : undefined
              }
              onClick={() => {
                if (!canEdit) return;
                setEditing(true);
              }}
            >
              {copy.action.editSchedule}
            </Button>
          ) : null}
        </div>
        {showCompletedBlockedReason ? (
          <p
            id={SCHEDULE_BLOCKED_REASON_ID}
            className="text-sm text-muted-foreground"
          >
            {editBlockedReason}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {showEditor ? (
          <div className="space-y-3">
            <TripScheduleInlineEditor trip={trip} readOnly={false} />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              {copy.action.cancelSchedule}
            </Button>
          </div>
        ) : (
          <EntityListTable
            aria-label={copy.scheduleTable.ariaLabel}
            columns={COLUMNS}
            rows={rows}
            getRowId={(row) => row.id}
            density="compact"
            framed={false}
            footer={
              footer ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">{footer}</p>
              ) : undefined
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
