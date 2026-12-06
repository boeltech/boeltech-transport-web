import { cn } from "@shared/lib/utils/cn";
import { formatDayShort } from "../../utils/payRunFormat";

export interface TariffTimelineItem {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string | null;
  /** Resalta el tramo nuevo o el vigente al final del rango. */
  readonly emphasis?: boolean;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/**
 * Línea de tiempo horizontal de tramos de tarifa (VP-8). Armada con primitivas; en V4
 * se decide si sube al DS (`propose-ds` menor, `vis-eleccion.md` §E).
 */
export function TariffTimelineBar({
  items,
  rangeStart,
  rangeEnd,
  emptyLabel,
}: {
  items: readonly TariffTimelineItem[];
  rangeStart: string;
  rangeEnd: string;
  emptyLabel: string;
}) {
  const start = dayNumber(rangeStart);
  const end = dayNumber(rangeEnd) + 1;
  const span = Math.max(end - start, 1);
  const visible = items
    .map((item) => {
      const from = Math.max(dayNumber(item.from), start);
      const to = Math.min(item.to ? dayNumber(item.to) + 1 : end, end);
      return { ...item, left: (from - start) / span, width: (to - from) / span };
    })
    .filter((item) => item.width > 0);

  if (visible.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-1.5" data-testid="tariff-timeline">
      <div className="relative h-8 overflow-hidden rounded-md bg-muted" role="list">
        {visible.map((item) => (
          <div
            key={item.key}
            role="listitem"
            className={cn(
              "absolute inset-y-0 flex items-center truncate border-l border-background px-2 text-xs",
              item.emphasis
                ? "bg-primary/15 font-medium text-foreground"
                : "bg-secondary text-secondary-foreground",
            )}
            style={{ left: `${item.left * 100}%`, width: `${item.width * 100}%` }}
            title={item.label}
          >
            {item.label}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{formatDayShort(rangeStart)}</span>
        <span>{formatDayShort(rangeEnd)}</span>
      </div>
    </div>
  );
}
