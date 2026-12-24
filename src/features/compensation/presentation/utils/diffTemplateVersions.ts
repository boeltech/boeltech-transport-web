import type { TripRouteType } from "@features/settlements";
import { normalizeMidTripPayoutPolicy } from "@features/settlements/domain/enums";
import type { CompensationTemplate, CompensationTemplateRule } from "../../domain/entities";
import {
  describeConceptChange,
  describeCorridorChange,
  describeMidTripChange,
  describeNameChange,
  describePaymentPeriodChange,
  describeRuleChange,
  describeSalaryOnlyChange,
  describeUnknownCorridor,
} from "./describeTemplateChanges";
import {
  allowanceLabel,
  deductionLabel,
  pairAllowances,
  pairDeductions,
} from "./pairTemplateConcepts";
import { effectiveCorridorsByKey, type ResolvedCorridors } from "./tariffCorridors";

export type TemplateDiffSection = "trips" | "allowances" | "deductions" | "identity";

export interface TemplateRuleDiff {
  routeType: TripRouteType;
  changed: boolean;
  /** «Sin pago» llega como `null`, igual que una clase sin regla. */
  previous: CompensationTemplateRule | null;
  current: CompensationTemplateRule | null;
}

export interface TemplateChange {
  id: string;
  section: TemplateDiffSection;
  text: string;
}

export interface TemplateVersionDiff {
  /** Versión activa de la familia contra la que se compara; null si no hay. */
  activeVersion: number | null;
  /** Un renglón por cambio. La marca de cada término se cuenta de aquí. */
  changes: TemplateChange[];
  sectionChangeCount: Partial<Record<TemplateDiffSection, number>>;
  rules: TemplateRuleDiff[];
  hasAnyChange: boolean;
}

export type TemplateSnap = Pick<
  CompensationTemplate,
  | "rules"
  | "fixedAllowances"
  | "deductions"
  | "salaryOnly"
  | "paymentPeriod"
  | "midTripPayoutPolicy"
  | "name"
>;

export interface TemplateDiffSide {
  template: TemplateSnap;
  corridors: ResolvedCorridors;
}

const ROUTE_ORDER: TripRouteType[] = ["long_haul", "local", "transfer"];

export const EMPTY_TEMPLATE_DIFF: TemplateVersionDiff = {
  activeVersion: null,
  changes: [],
  sectionChangeCount: {},
  rules: [],
  hasAnyChange: false,
};

function sameNumber(a: number | null | undefined, b: number | null | undefined): boolean {
  const left = typeof a === "number" && Number.isFinite(a) ? a : 0;
  const right = typeof b === "number" && Number.isFinite(b) ? b : 0;
  return left === right;
}

function payingRule(
  rules: readonly CompensationTemplateRule[],
  routeType: TripRouteType,
): CompensationTemplateRule | null {
  const rule = rules.find((row) => row?.routeType === routeType);
  return rule && rule.commissionType !== "none" ? rule : null;
}

function rulesEqual(
  a: CompensationTemplateRule | null,
  b: CompensationTemplateRule | null,
): boolean {
  if (!a || !b) return a === b;
  return (
    a.commissionType === b.commissionType &&
    sameNumber(a.rateValue, b.rateValue) &&
    sameNumber(a.minimumGuaranteedAmount, b.minimumGuaranteedAmount)
  );
}

function corridorChanges(active: ResolvedCorridors, draft: ResolvedCorridors): TemplateChange[] {
  const previous = effectiveCorridorsByKey(active.corridors);
  const current = effectiveCorridorsByKey(draft.corridors);
  const describe = (key: string) =>
    describeCorridorChange(previous.get(key) ?? null, current.get(key) ?? null);

  const currentKeys = [...current.keys()];
  const keys = [
    ...currentKeys.filter((key) => !previous.has(key)),
    ...[...previous.keys()].filter((key) => !current.has(key)),
    ...currentKeys.filter((key) => previous.has(key)),
  ];
  const known = keys.flatMap((key) => {
    const text = describe(key);
    return text ? [{ id: `corridor-${key}`, section: "trips" as const, text }] : [];
  });

  const unknown = (ids: string[], others: string[], kind: "added" | "removed") =>
    ids
      .filter((id) => !others.includes(id))
      .map((id) => ({
        id: `corridor-${kind}-${id}`,
        section: "trips" as const,
        text: describeUnknownCorridor(kind),
      }));

  return [
    ...known,
    ...unknown(draft.missing, active.missing, "added"),
    ...unknown(active.missing, draft.missing, "removed"),
  ];
}

/**
 * Diff del borrador (o form) contra la versión activa de la familia.
 * Si no hay versión activa, no marca cambios. No cuentan descripción, notas,
 * orden ni `isMandatory` (PRD F6 §E).
 */
export function diffTemplateVersions(
  draftSide: TemplateDiffSide,
  activeSide: TemplateDiffSide | null | undefined,
  options: { activeVersion?: number | null } = {},
): TemplateVersionDiff {
  const activeVersion = options.activeVersion ?? null;
  if (!activeSide || activeVersion == null) return EMPTY_TEMPLATE_DIFF;

  const draft = draftSide.template;
  const active = activeSide.template;

  const rules = ROUTE_ORDER.map((routeType): TemplateRuleDiff => {
    const previous = payingRule(active.rules, routeType);
    const current = payingRule(draft.rules, routeType);
    return { routeType, previous, current, changed: !rulesEqual(previous, current) };
  });

  const changes: TemplateChange[] = rules
    .filter((row) => row.changed)
    .map((row) => ({
      id: `rule-${row.routeType}`,
      section: "trips",
      text: describeRuleChange(row.previous, row.current),
    }));
  const add = (id: string, section: TemplateDiffSection, text: string | null) => {
    if (text) changes.push({ id, section, text });
  };

  changes.push(...corridorChanges(activeSide.corridors, draftSide.corridors));

  const previousPolicy = normalizeMidTripPayoutPolicy(active.midTripPayoutPolicy);
  const currentPolicy = normalizeMidTripPayoutPolicy(draft.midTripPayoutPolicy);
  if (previousPolicy !== currentPolicy) {
    add("mid-trip", "trips", describeMidTripChange(previousPolicy, currentPolicy));
  }
  if (Boolean(active.salaryOnly) !== Boolean(draft.salaryOnly)) {
    add("salary-only", "trips", describeSalaryOnlyChange(Boolean(draft.salaryOnly)));
  }

  for (const pair of pairAllowances(active.fixedAllowances, draft.fixedAllowances)) {
    add(
      `allowance-${pair.currentIndex}-${pair.previousIndex}`,
      "allowances",
      describeConceptChange(pair, "allowance", allowanceLabel),
    );
  }
  for (const pair of pairDeductions(active.deductions, draft.deductions)) {
    add(
      `deduction-${pair.currentIndex}-${pair.previousIndex}`,
      "deductions",
      describeConceptChange(pair, "deduction", deductionLabel),
    );
  }

  const previousPeriod = active.paymentPeriod ?? "weekly";
  const currentPeriod = draft.paymentPeriod ?? "weekly";
  if (previousPeriod !== currentPeriod) {
    add(
      "payment-period",
      "identity",
      describePaymentPeriodChange(previousPeriod, currentPeriod),
    );
  }
  const previousName = active.name.trim();
  const currentName = draft.name.trim();
  if (currentName && previousName !== currentName) {
    add("name", "identity", describeNameChange(previousName, currentName));
  }

  const sectionChangeCount: TemplateVersionDiff["sectionChangeCount"] = {};
  for (const { section } of changes) {
    sectionChangeCount[section] = (sectionChangeCount[section] ?? 0) + 1;
  }

  return { activeVersion, changes, sectionChangeCount, rules, hasAnyChange: changes.length > 0 };
}
