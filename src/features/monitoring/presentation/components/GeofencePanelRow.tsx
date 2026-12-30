import type { KeyboardEvent } from "react";
import { cn } from "@shared/lib/utils/cn";
import type { Geofence } from "../../domain";
import { geofenceSummary } from "../utils/geofenceList";
import { GeofenceGlyph } from "./GeofenceGlyph";

export interface GeofencePanelRowProps {
  readonly geofence: Geofence;
  readonly selected: boolean;
  readonly onSelect: (geofenceId: string) => void;
  /** Enter en la fila ya elegida. */
  readonly onOpenDetail: (geofenceId: string) => void;
}

/** Fila de 56 px: forma, nombre y «Cliente · 200 m». */
export function GeofencePanelRow({
  geofence,
  selected,
  onSelect,
  onOpenDetail,
}: GeofencePanelRowProps) {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !selected) return;
    event.preventDefault();
    onOpenDetail(geofence.id);
  };

  return (
    <button
      type="button"
      onClick={() => onSelect(geofence.id)}
      onKeyDown={handleKeyDown}
      aria-pressed={selected}
      className={cn(
        "flex h-14 w-full cursor-pointer items-center gap-3 border-b border-border px-3.5 text-left text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        selected
          ? "bg-primary-50 shadow-[inset_0_0_0_1px_var(--primary)]"
          : "hover:bg-accent",
      )}
      data-geofence-row={geofence.id}
      data-testid={`geofence-row-${geofence.id}`}
    >
      <GeofenceGlyph kind={geofence.type} className="shrink-0" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold leading-5">
          {geofence.name}
        </span>
        <span className="block truncate text-xs leading-4 tabular-nums text-muted-foreground">
          {geofenceSummary(geofence)}
        </span>
      </span>
    </button>
  );
}
