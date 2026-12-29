import { useState } from "react";
import { Layers } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";
import { FleetGlyph, type FleetGlyphProps } from "./FleetGlyph";

const copy = monitoringCopy.fleet;

const ITEMS: ReadonlyArray<{ kind: FleetGlyphProps["kind"]; label: string }> = [
  { kind: "moving", label: copy.signal.moving },
  { kind: "stale", label: copy.signal.stale },
  { kind: "stopped", label: copy.signal.stopped },
  { kind: "offline", label: copy.signal.offline },
  { kind: "alert", label: copy.legend.alert },
  { kind: "group", label: copy.legend.group },
];

const PLACE_ITEM = { kind: "place", label: copy.legend.place } as const;

const LEGEND_COURSE_DEG = 45;

function LegendCard({
  showPlace,
  className,
}: {
  readonly showPlace: boolean;
  readonly className?: string;
}) {
  const items = showPlace ? [...ITEMS, PLACE_ITEM] : ITEMS;
  return (
    <section
      id="fleet-map-legend"
      aria-label={copy.legendTitle}
      className={cn(
        "absolute left-4 z-10 rounded-lg border border-muted-foreground bg-card px-3.5 pb-3 pt-2.5 text-foreground",
        className,
      )}
      data-testid="fleet-map-legend"
    >
      <h2 className="mb-2 text-xs font-semibold">{copy.legendTitle}</h2>
      <ul className="grid grid-cols-[max-content_max-content] gap-x-4 gap-y-1.5">
        {items.map(({ kind, label }) => (
          <li key={kind} className="flex items-center gap-2 text-xs leading-5">
            <FleetGlyph kind={kind} courseDeg={LEGEND_COURSE_DEG} />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Fija en escritorio y tableta; en celular se abre con un botón. */
export function FleetMapLegend({
  compact,
  showPlace,
}: {
  readonly compact: boolean;
  /** Hay al menos un marcador recorrido con su trazo al lugar real. */
  readonly showPlace: boolean;
}) {
  const [open, setOpen] = useState(false);

  // Por encima del logotipo de Mapbox.
  if (!compact) return <LegendCard showPlace={showPlace} className="bottom-11" />;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="fleet-map-legend"
        className="absolute left-3 top-3 z-10 flex h-11 cursor-pointer items-center gap-2 rounded-md border border-muted-foreground bg-card px-3.5 text-sm font-medium text-foreground outline-none hover:bg-accent focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_5px_var(--ring),0_0_0_7px_var(--card),0_0_0_8px_var(--foreground)]"
      >
        <Layers className="h-4 w-4" aria-hidden />
        {copy.legendTitle}
      </button>
      {open ? (
        <LegendCard
          showPlace={showPlace}
          className="left-3 top-[3.75rem] z-30"
        />
      ) : null}
    </>
  );
}
