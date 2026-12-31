import { useEffect, useRef, type KeyboardEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { fleetSignalLabel, type FleetUnit } from "../utils/fleetUnits";
import { FleetGlyph } from "./FleetGlyph";

export interface FleetPanelRowProps {
  readonly unit: FleetUnit;
  readonly selected: boolean;
  readonly onSelect: (vehicleId: string) => void;
  /** Enter en la fila ya elegida. */
  readonly onOpenDetail: (vehicleId: string) => void;
}

/** Fila de 76 px y tres líneas; la segunda recibirá ruta y conductor cuando existan. */
export function FleetPanelRow({
  unit,
  selected,
  onSelect,
  onOpenDetail,
}: FleetPanelRowProps) {
  const rowRef = useRef<HTMLButtonElement | null>(null);
  const { position } = unit;
  const model = [position.vehicleBrand, position.vehicleModel]
    .filter(Boolean)
    .join(" ");

  // La ficha reduce la lista: la fila elegida no debe quedar fuera de la vista.
  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [selected, unit.id]);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !selected) return;
    event.preventDefault();
    onOpenDetail(unit.id);
  };

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={() => onSelect(unit.id)}
      onKeyDown={handleKeyDown}
      aria-pressed={selected}
      className={cn(
        "grid h-[76px] w-full cursor-pointer grid-cols-[18px_minmax(0,1fr)] content-center gap-x-2.5 border-b border-border py-2 pl-3.5 pr-4 text-left text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        selected
          ? "bg-primary-50 shadow-[inset_0_0_0_1px_var(--primary)]"
          : "hover:bg-accent",
      )}
      data-fleet-row={unit.id}
      data-testid={`fleet-panel-row-${unit.id}`}
    >
      <FleetGlyph
        kind={unit.signal}
        courseDeg={unit.courseDeg}
        label={fleetSignalLabel(unit.signal)}
        className="mt-0.5"
      />
      <span className="min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{unit.name}</span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {unit.age}
          </span>
        </span>
        <span className="block truncate text-xs leading-[18px] text-muted-foreground">
          {model}
          {model && position.vehiclePlate ? " · " : null}
          <span className="font-mono">{position.vehiclePlate}</span>
        </span>
        {unit.needsAttention ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-warning-soft-foreground">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{unit.detail}</span>
          </span>
        ) : (
          <span className="flex text-xs leading-5 tabular-nums text-muted-foreground">
            <span className="min-w-0 truncate">{unit.detail}</span>
            {unit.detailSince ? (
              <span className="shrink-0 whitespace-pre"> {unit.detailSince}</span>
            ) : null}
          </span>
        )}
      </span>
    </button>
  );
}
