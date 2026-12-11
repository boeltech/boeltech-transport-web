import { cn } from "@shared/lib/utils/cn";
import { tariffDayNumber } from "../../utils/tariffDates";
import {
  buildTimelineMarkPlacements,
  type TariffTimelineMark,
} from "../../utils/tariffTimelineMarks";

export interface TariffTimelineItem {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string | null;
  /** Resalta el tramo nuevo o el vigente al final del rango. */
  readonly emphasis?: boolean;
  /**
   * R3F3-3 / Operate-Asig-Ficha-Tarifas: tramo programado (borde punteado + etiqueta).
   * Tiene prioridad visual sobre `emphasis`.
   */
  readonly scheduled?: boolean;
  /** Porción del tramo ya pagada (barra rayada «ya pagado»). */
  readonly paidThrough?: string | null;
  readonly paidLabel?: string;
}

/** A1-5: debajo de esta fracción del ancho el tramo no lleva texto; va en la leyenda. */
const NARROW_SEGMENT = 0.14;
/** Programados: umbral más bajo para preferir etiqueta dentro (ref. Foráneo v2). */
const NARROW_SCHEDULED = 0.08;

/**
 * Línea de tiempo horizontal de tramos de tarifa (VP-8). Se usa en el panel de la corrida,
 * en «Cambiar de tarifa» y en Operadores; local al módulo (V4 P2-3).
 */
export function TariffTimelineBar({
  items,
  rangeStart,
  rangeEnd,
  emptyLabel,
  endLabel,
  marks,
}: {
  items: readonly TariffTimelineItem[];
  rangeStart: string;
  rangeEnd: string;
  emptyLabel: string;
  /** Etiqueta derecha (p. ej. «sin fin»). */
  endLabel?: string;
  /** Anclas adicionales (fin tarifa anterior + inicio nueva). */
  marks?: readonly TariffTimelineMark[];
}) {
  const start = tariffDayNumber(rangeStart);
  const end = tariffDayNumber(rangeEnd) + 1;
  const span = Math.max(end - start, 1);
  const visible = items
    .flatMap((item) => {
      const from = Math.max(tariffDayNumber(item.from), start);
      const to = Math.min(item.to ? tariffDayNumber(item.to) + 1 : end, end);
      if (to <= from) return [];
      const paidCut =
        item.paidThrough != null
          ? Math.min(Math.max(tariffDayNumber(item.paidThrough) + 1, from), to)
          : from;
      const parts: Array<{
        key: string;
        label: string;
        left: number;
        width: number;
        emphasis?: boolean;
        scheduled?: boolean;
        paid?: boolean;
      }> = [];
      if (paidCut > from) {
        parts.push({
          key: `${item.key}-paid`,
          label: item.paidLabel ? `${item.label} · ${item.paidLabel}` : item.label,
          left: (from - start) / span,
          width: (paidCut - from) / span,
          paid: true,
        });
      }
      if (to > paidCut) {
        parts.push({
          key: item.key,
          label: item.label,
          left: (paidCut - start) / span,
          width: (to - paidCut) / span,
          emphasis: item.emphasis && !item.scheduled,
          scheduled: item.scheduled,
        });
      }
      return parts;
    })
    .filter((item) => item.width > 0);

  const placements = buildTimelineMarkPlacements({
    rangeStart,
    rangeEnd,
    endLabel,
    marks,
  });

  if (visible.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-1.5" data-testid="tariff-timeline">
      <div className="relative h-8 overflow-hidden rounded-md bg-muted" role="list">
        {visible.map((item) => {
          const narrowFloor = item.scheduled ? NARROW_SCHEDULED : NARROW_SEGMENT;
          const showLabel = item.width >= narrowFloor;
          return (
            <div
              key={item.key}
              role="listitem"
              className={cn(
                "absolute inset-y-0 flex items-center truncate border-l border-background px-2 text-xs",
                item.paid
                  ? "bg-[repeating-linear-gradient(135deg,var(--muted)_0_5px,var(--secondary)_5px_10px)] text-muted-foreground"
                  : item.scheduled
                    ? "border border-dashed border-primary/50 bg-background font-medium text-foreground"
                    : item.emphasis
                      ? "bg-primary/15 font-medium text-foreground"
                      : "bg-secondary text-secondary-foreground",
              )}
              style={{ left: `${item.left * 100}%`, width: `${item.width * 100}%` }}
              title={item.label}
              aria-label={item.label}
              data-paid={item.paid ? "true" : undefined}
              data-scheduled={item.scheduled ? "true" : undefined}
            >
              {showLabel ? item.label : null}
            </div>
          );
        })}
      </div>
      {visible.some((item) => {
        const narrowFloor = item.scheduled ? NARROW_SCHEDULED : NARROW_SEGMENT;
        return item.width < narrowFloor;
      }) ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground" data-testid="tariff-timeline-legend">
          {visible
            .filter((item) => {
              const narrowFloor = item.scheduled ? NARROW_SCHEDULED : NARROW_SEGMENT;
              return item.width < narrowFloor;
            })
            .map((item) => (
              <li key={item.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn(
                    "inline-block h-2 w-2 rounded-sm",
                    item.paid
                      ? "bg-muted-foreground/40"
                      : item.scheduled
                        ? "border border-dashed border-primary/50 bg-background"
                        : item.emphasis
                          ? "bg-primary/40"
                          : "bg-secondary-foreground/40",
                  )}
                />
                {item.label}
              </li>
            ))}
        </ul>
      ) : null}
      <div
        className="relative h-4 text-xs text-muted-foreground"
        data-testid="tariff-timeline-marks"
      >
        {placements.map((mark) => (
          <span
            key={mark.key}
            className={cn(
              "absolute top-0 whitespace-nowrap",
              mark.kind === "start" && "left-0",
              mark.kind === "end" && "right-0",
              mark.kind === "junction" && "-translate-x-1/2 text-center",
              mark.kind === "junction" && mark.label.includes(" · ") && "leading-tight",
            )}
            style={mark.kind === "junction" ? { left: `${mark.pct}%` } : undefined}
            title={mark.label}
            data-testid="tariff-timeline-mark"
            data-kind={mark.kind}
            data-at={mark.at}
          >
            {mark.kind === "junction" && mark.label.includes(" · ") ? (
              <span className="inline-flex flex-col items-center sm:inline sm:flex-row">
                {mark.label.split(" · ").map((part, i, arr) => (
                  <span key={`${mark.key}-${part}`}>
                    {part}
                    {i < arr.length - 1 ? (
                      <span className="hidden sm:inline"> · </span>
                    ) : null}
                  </span>
                ))}
              </span>
            ) : (
              mark.label
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
