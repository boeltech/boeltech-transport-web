import { formatTariffDay, tariffDayNumber } from "./tariffDates";

/** Ancla de fecha bajo la barra (extremos + junction). */
export interface TariffTimelineMark {
  readonly at: string;
  readonly label?: string;
}

export interface TariffTimelineMarkPlacement {
  readonly key: string;
  readonly at: string;
  readonly label: string;
  /** 0–100, posición en el rango visible. */
  readonly pct: number;
  readonly kind: "start" | "junction" | "end";
}

/** Separación mínima entre clusters de labels (~8 % del ancho). */
const MARK_GAP_PCT = 8;

/**
 * Construye labels bajo la barra: extremos + anclas de corte (junction).
 * Junctions cercanos se agrupan («6 dic · 7 dic») centrados en el corte.
 */
export function buildTimelineMarkPlacements(args: {
  rangeStart: string;
  rangeEnd: string;
  endLabel?: string;
  marks?: readonly TariffTimelineMark[];
}): TariffTimelineMarkPlacement[] {
  const start = tariffDayNumber(args.rangeStart);
  const end = tariffDayNumber(args.rangeEnd);
  const span = Math.max(end - start, 1);

  const pctFor = (iso: string) => {
    const day = tariffDayNumber(iso);
    return Math.min(100, Math.max(0, ((day - start) / span) * 100));
  };

  type Raw = {
    at: string;
    label: string;
    pct: number;
    kind: TariffTimelineMarkPlacement["kind"];
  };

  const raw: Raw[] = [
    {
      at: args.rangeStart,
      label: formatTariffDay(args.rangeStart),
      pct: 0,
      kind: "start",
    },
  ];

  const seen = new Set<string>([args.rangeStart.slice(0, 10)]);
  for (const mark of args.marks ?? []) {
    const at = mark.at.slice(0, 10);
    if (seen.has(at)) continue;
    const day = tariffDayNumber(at);
    if (day < start || day > end) continue;
    seen.add(at);
    raw.push({
      at,
      label: mark.label ?? formatTariffDay(at),
      pct: pctFor(at),
      kind: "junction",
    });
  }

  const endAt = args.rangeEnd.slice(0, 10);
  if (!seen.has(endAt) || args.endLabel) {
    raw.push({
      at: endAt,
      label: args.endLabel ?? formatTariffDay(args.rangeEnd),
      pct: 100,
      kind: "end",
    });
  }

  raw.sort((a, b) => a.pct - b.pct || a.at.localeCompare(b.at));

  const clusters: Raw[][] = [];
  for (const mark of raw) {
    const last = clusters[clusters.length - 1];
    if (!last) {
      clusters.push([mark]);
      continue;
    }
    const prev = last[last.length - 1]!;
    const sameKindCluster =
      mark.kind === "junction" &&
      prev.kind === "junction" &&
      mark.pct - prev.pct < MARK_GAP_PCT;
    if (sameKindCluster) {
      last.push(mark);
      continue;
    }
    if (mark.kind !== "junction" && prev.kind === mark.kind && mark.pct - prev.pct < 0.5) {
      last[last.length - 1] = mark;
      continue;
    }
    clusters.push([mark]);
  }

  return clusters.map((cluster, index) => {
    const first = cluster[0]!;
    const last = cluster[cluster.length - 1]!;
    const kind =
      cluster.some((m) => m.kind === "start") && cluster.length === 1
        ? "start"
        : cluster.some((m) => m.kind === "end") && cluster.length === 1
          ? "end"
          : "junction";
    const labels = cluster.map((m) => m.label);
    const uniqueLabels = [...new Set(labels)];
    return {
      key: `${first.at}-${last.at}-${index}`,
      at: first.at,
      label: uniqueLabels.join(" · "),
      pct: (first.pct + last.pct) / 2,
      kind,
    };
  });
}
