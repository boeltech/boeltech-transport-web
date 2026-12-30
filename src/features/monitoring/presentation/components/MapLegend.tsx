import { useState, type ReactNode } from "react";
import { Layers } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";

const title = monitoringCopy.fleet.legendTitle;

export interface MapLegendItem {
  readonly label: string;
  readonly glyph: ReactNode;
}

function LegendCard({
  items,
  className,
}: {
  readonly items: readonly MapLegendItem[];
  readonly className?: string;
}) {
  return (
    <section
      id="fleet-map-legend"
      aria-label={title}
      className={cn(
        "absolute left-4 z-10 rounded-lg border border-muted-foreground bg-card px-3.5 pb-3 pt-2.5 text-foreground",
        className,
      )}
      data-testid="fleet-map-legend"
    >
      <h2 className="mb-2 text-xs font-semibold">{title}</h2>
      <ul className="grid grid-cols-[max-content_max-content] gap-x-4 gap-y-1.5">
        {items.map(({ label, glyph }) => (
          <li key={label} className="flex items-center gap-2 text-xs leading-5">
            {glyph}
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Fija en escritorio y tableta; en celular se abre con un botón. */
export function MapLegend({
  compact,
  items,
}: {
  readonly compact: boolean;
  readonly items: readonly MapLegendItem[];
}) {
  const [open, setOpen] = useState(false);

  // Por encima del logotipo de Mapbox.
  if (!compact) return <LegendCard items={items} className="bottom-11" />;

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
        {title}
      </button>
      {open ? (
        <LegendCard items={items} className="left-3 top-[3.75rem] z-30" />
      ) : null}
    </>
  );
}
