import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { CompensationTemplate } from "../../domain/entities";
import type { BuilderFormulaTerm } from "@shared/ui/page-shells/BuilderPageShell";
import { compensationCopy } from "../copy/compensationCopy";
import { getTemplateSectionStatuses } from "./getTemplateCompleteness";
import type { BuilderSectionId } from "./templateCompositionTypes";

const formulaCopy = compensationCopy.builder.formulaTerms;

function sumAmounts(
  items: Array<{ amount?: number | null } | undefined>,
): number {
  return items.reduce((acc, item) => {
    const amount =
      item && typeof item.amount === "number" && Number.isFinite(item.amount)
        ? item.amount
        : 0;
    return acc + amount;
  }, 0);
}

/**
 * Construye los 4 términos de la barra de fórmula a partir del snapshot del form.
 * `sectionChangeCount` (TEC-B F6) marca «N cambios» contra la versión en uso;
 * `resultDeltaLabel`, la diferencia de «Recibe el operador».
 */
export function buildFormulaTerms(
  template: Pick<
    CompensationTemplate,
    | "rules"
    | "fixedAllowances"
    | "deductions"
    | "corridorIds"
    | "salaryOnly"
    | "name"
    | "paymentPeriod"
  >,
  weekTotalFormatted: string | null,
  sectionChangeCount?: Partial<Record<BuilderSectionId, number>>,
  resultDeltaLabel?: string,
): { terms: BuilderFormulaTerm[]; sections: BuilderSectionId[] } {
  const statuses = getTemplateSectionStatuses(template);
  const corridorCount = template.corridorIds.length;
  const classCount = template.rules.filter(
    (rule) => rule.commissionType !== "none",
  ).length;
  const allowanceSum = sumAmounts(template.fixedAllowances);
  const deductionSum = sumAmounts(template.deductions ?? []);
  const perPeriod = formulaCopy.perPeriod[template.paymentPeriod ?? "weekly"];
  const salaryOnly = Boolean(template.salaryOnly);

  const tripsValue = salaryOnly
    ? formulaCopy.tripsSalaryOnly
    : statuses.trips === "empty"
      ? formulaCopy.tripsValueEmpty
      : formulaCopy.tripsValueConfigured;

  const tripsSummary = salaryOnly
    ? formulaCopy.tripsSalaryOnly
    : formulaCopy.tripsSummary(corridorCount, classCount);

  const allowancesValue =
    statuses.allowances === "empty"
      ? formulaCopy.allowancesValueEmpty
      : formulaCopy.allowancesValue(formatMxCurrency(allowanceSum), perPeriod);

  const deductionsValue =
    statuses.deductions === "empty"
      ? formulaCopy.deductionsValueEmpty
      : formulaCopy.deductionsValue(formatMxCurrency(deductionSum), perPeriod);

  const changeLabel = (section: BuilderSectionId) => {
    const count = sectionChangeCount?.[section];
    return count && count > 0 ? compensationCopy.builder.formulaChangeCount(count) : undefined;
  };

  const terms: BuilderFormulaTerm[] = [
    {
      id: "trips",
      label: formulaCopy.tripsLabel,
      value: tripsValue,
      summary: tripsSummary,
      status: statuses.trips,
      changeLabel: changeLabel("trips"),
    },
    {
      id: "allowances",
      label: formulaCopy.allowancesLabel,
      value: allowancesValue,
      summary: formulaCopy.allowancesSummary(template.fixedAllowances.length),
      status: statuses.allowances,
      changeLabel: changeLabel("allowances"),
    },
    {
      id: "deductions",
      label: formulaCopy.deductionsLabel,
      value: deductionsValue,
      summary: formulaCopy.deductionsSummary((template.deductions ?? []).length),
      status: statuses.deductions === "empty" ? "empty" : "complete",
      changeLabel: changeLabel("deductions"),
    },
    {
      id: "result",
      label: formulaCopy.resultLabel,
      value: weekTotalFormatted ?? formulaCopy.resultEmpty,
      summary: weekTotalFormatted
        ? formulaCopy.resultSummary[template.paymentPeriod ?? "weekly"]
        : formulaCopy.resultSummaryEmpty,
      status: weekTotalFormatted ? "complete" : "empty",
      isResult: true,
      deltaLabel: resultDeltaLabel,
    },
  ];

  return { terms, sections: ["trips", "allowances", "deductions"] };
}
