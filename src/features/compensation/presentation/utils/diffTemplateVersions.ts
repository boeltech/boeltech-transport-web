import type { TripRouteType } from "@features/settlements";
import type {
  CompensationTemplate,
  CompensationTemplateRule,
  TemplateDeduction,
  TemplateFixedAllowance,
} from "../../domain/entities";

export type TemplateDiffSection = "trips" | "allowances" | "deductions" | "identity";

export interface TemplateRuleDiff {
  routeType: TripRouteType;
  changed: boolean;
  previous: CompensationTemplateRule | null;
  current: CompensationTemplateRule | null;
}

export interface TemplateLineDiff {
  key: string;
  label: string;
  changed: boolean;
  previousAmount: number | null;
  currentAmount: number | null;
}

export interface TemplateVersionDiff {
  /** Versión activa de la familia contra la que se compara; null si no hay. */
  activeVersion: number | null;
  sectionsChanged: Partial<Record<TemplateDiffSection, boolean>>;
  /** Cuántos cambios por sección (para la barra de fórmula). */
  sectionChangeCount: Partial<Record<TemplateDiffSection, number>>;
  rules: TemplateRuleDiff[];
  allowances: TemplateLineDiff[];
  deductions: TemplateLineDiff[];
  salaryOnlyChanged: boolean;
  corridorIdsChanged: boolean;
  paymentPeriodChanged: boolean;
  midTripPayoutPolicyChanged: boolean;
  hasAnyChange: boolean;
}

type TemplateSnap = Pick<
  CompensationTemplate,
  | "rules"
  | "fixedAllowances"
  | "deductions"
  | "corridorIds"
  | "salaryOnly"
  | "paymentPeriod"
  | "midTripPayoutPolicy"
  | "name"
  | "description"
>;

function ruleKey(rule: CompensationTemplateRule): string {
  return rule.routeType;
}

function allowanceKey(item: TemplateFixedAllowance): string {
  return `${item.allowanceType}:${item.label}`;
}

function deductionKey(item: TemplateDeduction): string {
  return `${item.deductionType}:${item.label}`;
}

function sameNumber(a: number | null | undefined, b: number | null | undefined): boolean {
  const left = typeof a === "number" && Number.isFinite(a) ? a : 0;
  const right = typeof b === "number" && Number.isFinite(b) ? b : 0;
  return left === right;
}

function rulesEqual(
  a: CompensationTemplateRule | null | undefined,
  b: CompensationTemplateRule | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.routeType === b.routeType &&
    a.commissionType === b.commissionType &&
    sameNumber(a.rateValue, b.rateValue) &&
    sameNumber(a.minimumGuaranteedAmount, b.minimumGuaranteedAmount)
  );
}

function sortedIds(ids: readonly string[] | undefined): string {
  return [...(ids ?? [])].map(String).sort().join(",");
}

/**
 * Diff del borrador (o form) contra la versión activa de la familia.
 * Si no hay versión activa, no marca cambios.
 */
export function diffTemplateVersions(
  draft: TemplateSnap,
  active: TemplateSnap | null | undefined,
  options: { activeVersion?: number | null } = {},
): TemplateVersionDiff {
  const activeVersion = options.activeVersion ?? null;
  if (!active || activeVersion == null) {
    return {
      activeVersion: null,
      sectionsChanged: {},
      sectionChangeCount: {},
      rules: [],
      allowances: [],
      deductions: [],
      salaryOnlyChanged: false,
      corridorIdsChanged: false,
      paymentPeriodChanged: false,
      midTripPayoutPolicyChanged: false,
      hasAnyChange: false,
    };
  }

  const draftRules = new Map((draft.rules ?? []).map((rule) => [ruleKey(rule), rule]));
  const activeRules = new Map((active.rules ?? []).map((rule) => [ruleKey(rule), rule]));
  const routeTypes = new Set<TripRouteType>([
    ...draftRules.keys(),
    ...activeRules.keys(),
  ] as TripRouteType[]);

  const rules: TemplateRuleDiff[] = [...routeTypes].map((routeType) => {
    const previous = activeRules.get(routeType) ?? null;
    const current = draftRules.get(routeType) ?? null;
    return {
      routeType,
      changed: !rulesEqual(previous, current),
      previous,
      current,
    };
  });

  const draftAllowances = new Map(
    (draft.fixedAllowances ?? []).map((item) => [allowanceKey(item), item]),
  );
  const activeAllowances = new Map(
    (active.fixedAllowances ?? []).map((item) => [allowanceKey(item), item]),
  );
  const allowanceKeys = new Set([...draftAllowances.keys(), ...activeAllowances.keys()]);
  const allowances: TemplateLineDiff[] = [...allowanceKeys].map((key) => {
    const previous = activeAllowances.get(key) ?? null;
    const current = draftAllowances.get(key) ?? null;
    const changed =
      !previous ||
      !current ||
      !sameNumber(previous.amount, current.amount) ||
      previous.period !== current.period;
    return {
      key,
      label: current?.label ?? previous?.label ?? key,
      changed,
      previousAmount: previous?.amount ?? null,
      currentAmount: current?.amount ?? null,
    };
  });

  const draftDeductions = new Map(
    (draft.deductions ?? []).map((item) => [deductionKey(item), item]),
  );
  const activeDeductions = new Map(
    (active.deductions ?? []).map((item) => [deductionKey(item), item]),
  );
  const deductionKeys = new Set([...draftDeductions.keys(), ...activeDeductions.keys()]);
  const deductions: TemplateLineDiff[] = [...deductionKeys].map((key) => {
    const previous = activeDeductions.get(key) ?? null;
    const current = draftDeductions.get(key) ?? null;
    const changed =
      !previous ||
      !current ||
      !sameNumber(previous.amount, current.amount) ||
      previous.period !== current.period;
    return {
      key,
      label: current?.label ?? previous?.label ?? key,
      changed,
      previousAmount: previous?.amount ?? null,
      currentAmount: current?.amount ?? null,
    };
  });

  const salaryOnlyChanged = Boolean(draft.salaryOnly) !== Boolean(active.salaryOnly);
  const corridorIdsChanged = sortedIds(draft.corridorIds) !== sortedIds(active.corridorIds);
  const paymentPeriodChanged =
    (draft.paymentPeriod ?? "weekly") !== (active.paymentPeriod ?? "weekly");
  const midTripPayoutPolicyChanged =
    (draft.midTripPayoutPolicy ?? null) !== (active.midTripPayoutPolicy ?? null);

  const rulesChanged = rules.some((row) => row.changed) || salaryOnlyChanged || corridorIdsChanged;
  const allowancesChanged = allowances.some((row) => row.changed);
  const deductionsChanged = deductions.some((row) => row.changed);
  const identityChanged = paymentPeriodChanged || midTripPayoutPolicyChanged;

  const sectionChangeCount: TemplateVersionDiff["sectionChangeCount"] = {};
  if (rulesChanged) {
    sectionChangeCount.trips =
      rules.filter((row) => row.changed).length +
      (salaryOnlyChanged ? 1 : 0) +
      (corridorIdsChanged ? 1 : 0);
  }
  if (allowancesChanged) {
    sectionChangeCount.allowances = allowances.filter((row) => row.changed).length;
  }
  if (deductionsChanged) {
    sectionChangeCount.deductions = deductions.filter((row) => row.changed).length;
  }
  if (identityChanged) {
    sectionChangeCount.identity =
      (paymentPeriodChanged ? 1 : 0) + (midTripPayoutPolicyChanged ? 1 : 0);
  }

  const hasAnyChange =
    rulesChanged || allowancesChanged || deductionsChanged || identityChanged;

  return {
    activeVersion,
    sectionsChanged: {
      trips: rulesChanged,
      allowances: allowancesChanged,
      deductions: deductionsChanged,
      identity: identityChanged,
    },
    sectionChangeCount,
    rules,
    allowances,
    deductions,
    salaryOnlyChanged,
    corridorIdsChanged,
    paymentPeriodChanged,
    midTripPayoutPolicyChanged,
    hasAnyChange,
  };
}

export function ruleDiffForRoute(
  diff: TemplateVersionDiff,
  routeType: TripRouteType,
): TemplateRuleDiff | null {
  return diff.rules.find((row) => row.routeType === routeType) ?? null;
}
