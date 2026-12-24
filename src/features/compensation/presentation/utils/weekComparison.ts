import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { CompensationTemplate, RouteCorridorTariff } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";
import {
  allowanceLabel,
  deductionLabel,
  pairAllowances,
  pairDeductions,
  type TemplateConceptPair,
} from "./pairTemplateConcepts";
import { routeTypeLabel } from "./rulePhrase";
import {
  GENERIC_SAMPLE_WEEK_TRIPS,
  SIMULATION_DEFAULTS,
  simulateCompensationWeek,
  type SampleWeekTrip,
  type WeekSimulationLine,
  type WeekSimulationResult,
} from "./simulateCompensation";
import { effectiveCorridorsByKey, isPayableByTrip } from "./tariffCorridors";

const copy = compensationCopy.builder.weekCompare;
const MAX_CORRIDOR_TRIPS = 2;

/** Los mismos viajes para las dos versiones; cada una con su propia ruta fija. */
export interface ComparisonTrips {
  draft: SampleWeekTrip[];
  /** `null` sin versión en uso contra la que comparar. */
  active: SampleWeekTrip[] | null;
}

export type WeekTemplate = Pick<
  CompensationTemplate,
  "version" | "rules" | "fixedAllowances" | "deductions"
>;

export interface WeekComparisonRow {
  id: string;
  group: WeekSimulationLine["group"];
  label: string;
  why: string;
  /** `null` = esa versión no tiene el concepto (o aún no tiene monto): se pinta «—». */
  activeAmount: number | null;
  draftAmount: number | null;
  /** Los importes difieren (decide el tachado). */
  changed: boolean;
}

export interface WeekTotals {
  version: number;
  total: number;
  formattedTotal: string;
  /** Los descuentos no caben y el total se queda en cero. */
  deductionsOverflow: boolean;
}

export interface WeekComparison {
  rows: WeekComparisonRow[];
  draft: WeekTotals;
  active: WeekTotals | null;
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function buildComparisonTrips(
  draftCorridors: readonly RouteCorridorTariff[],
  activeCorridors: readonly RouteCorridorTariff[] | null,
): ComparisonTrips {
  const draftByKey = effectiveCorridorsByKey(draftCorridors.filter(isPayableByTrip));
  const activeByKey = effectiveCorridorsByKey((activeCorridors ?? []).filter(isPayableByTrip));

  const draftKeys = [...draftByKey.keys()];
  const shared = draftKeys.filter((key) => activeByKey.has(key));
  const changed = shared.find(
    (key) => draftByKey.get(key)?.fixedAmount !== activeByKey.get(key)?.fixedAmount,
  );
  const added = draftKeys.find((key) => !activeByKey.has(key));
  const removed = [...activeByKey.keys()].find((key) => !draftByKey.has(key));

  const different = [changed, added, removed].filter((key): key is string => key != null);
  const keys = (different.length > 0 ? different : shared.slice(0, 1)).slice(0, MAX_CORRIDOR_TRIPS);

  const tripsFor = (own: Map<string, RouteCorridorTariff>): SampleWeekTrip[] => [
    ...keys.map((key) => {
      const corridor = own.get(key);
      return {
        id: `sample-corridor-${key}`,
        label: (draftByKey.get(key) ?? activeByKey.get(key))!.name,
        input: { ...SIMULATION_DEFAULTS },
        rulePrefix: routeTypeLabel(SIMULATION_DEFAULTS.routeType),
        ...(corridor
          ? { corridorFixedAmount: corridor.fixedAmount, corridorName: corridor.name }
          : {}),
      };
    }),
    ...GENERIC_SAMPLE_WEEK_TRIPS,
  ];

  return { draft: tripsFor(draftByKey), active: activeCorridors ? tripsFor(activeByKey) : null };
}

function simulate(
  template: WeekTemplate,
  trips: SampleWeekTrip[],
): { week: WeekSimulationResult; totals: WeekTotals } {
  const week = simulateCompensationWeek(
    template.rules,
    template.fixedAllowances,
    trips,
    template.deductions,
  );
  return {
    week,
    totals: {
      version: template.version,
      total: week.total,
      formattedTotal: week.formattedTotal,
      deductionsOverflow:
        toCents(week.tripsTotal + week.allowancesTotal) < toCents(week.deductionsTotal),
    },
  };
}

/** Sin regla y «Sin pago» son lo mismo: la explicación no debe sugerir un cambio. */
function withoutUnpaidRules(template: WeekTemplate): WeekTemplate {
  return { ...template, rules: template.rules.filter((rule) => rule && rule.commissionType !== "none") };
}

export function buildWeekComparison(
  draft: WeekTemplate,
  active: WeekTemplate | null,
  trips: ComparisonTrips,
): WeekComparison {
  if (!active || !trips.active) {
    const { week, totals } = simulate(draft, trips.draft);
    return {
      rows: week.lines.map((line) => ({
        id: line.id,
        group: line.group,
        label: line.label,
        why: line.why,
        activeAmount: null,
        draftAmount: line.amount,
        changed: false,
      })),
      draft: totals,
      active: null,
    };
  }

  const current = simulate(withoutUnpaidRules(draft), trips.draft);
  const previous = simulate(withoutUnpaidRules(active), trips.active);
  const currentLines = new Map(current.week.lines.map((line) => [line.id, line]));
  const previousLines = new Map(previous.week.lines.map((line) => [line.id, line]));

  const tripRows = trips.draft.map((trip): WeekComparisonRow => {
    const now = currentLines.get(trip.id)!;
    const before = previousLines.get(trip.id)!;
    return {
      id: trip.id,
      group: "trips",
      label: trip.label,
      why:
        now.why === before.why
          ? now.why
          : copy.whyBoth(active.version, before.why, draft.version, now.why),
      activeAmount: before.amount,
      draftAmount: now.amount,
      changed: toCents(before.amount) !== toCents(now.amount),
    };
  });

  const conceptRows = <T>(
    pairs: TemplateConceptPair<T>[],
    linePrefix: "allowance" | "deduction",
    getLabel: (item: T) => string,
  ): WeekComparisonRow[] =>
    pairs.flatMap((pair) => {
      const now = currentLines.get(`${linePrefix}-${pair.currentIndex}`);
      const before = previousLines.get(`${linePrefix}-${pair.previousIndex}`);
      const line = now ?? before;
      if (!line) return [];

      let why = line.why;
      if (!pair.current) why = copy.onlyIn(active.version);
      else if (!pair.previous) why = copy.onlyIn(draft.version);
      else if (pair.renamed && getLabel(pair.previous) !== getLabel(pair.current)) {
        why = copy.formerly(getLabel(pair.previous));
      }

      return [
        {
          id: `${linePrefix}-${pair.currentIndex}-${pair.previousIndex}`,
          group: line.group,
          label: getLabel((pair.current ?? pair.previous)!),
          why,
          activeAmount: before?.amount ?? null,
          draftAmount: now?.amount ?? null,
          changed: toCents(before?.amount ?? 0) !== toCents(now?.amount ?? 0),
        },
      ];
    });

  return {
    rows: [
      ...tripRows,
      ...conceptRows(
        pairAllowances(active.fixedAllowances, draft.fixedAllowances),
        "allowance",
        allowanceLabel,
      ),
      ...conceptRows(
        pairDeductions(active.deductions, draft.deductions),
        "deduction",
        deductionLabel,
      ),
    ],
    draft: current.totals,
    active: previous.totals,
  };
}

/** Borrador − versión en uso, a centavos; 0 sin versión contra la que comparar. */
export function weekDelta(comparison: WeekComparison): number {
  if (!comparison.active) return 0;
  return (toCents(comparison.draft.total) - toCents(comparison.active.total)) / 100;
}

/** Importe con el signo menos tipográfico (U+2212); `null` → «—». */
export function formatWeekAmount(amount: number | null): string {
  if (amount == null) return "—";
  return amount < 0 ? `−${formatMxCurrency(-amount)}` : formatMxCurrency(amount);
}
