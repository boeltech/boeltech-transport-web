import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatDayShort } from "./payRunFormat";

const copy = settlementsCopy.operatorsList;

const SALARY_PERIOD_LABELS: Record<string, string> = {
  weekly: "semanal",
  biweekly: "quincenal",
  monthly: "mensual",
  daily: "diario",
};

const EMPLOYMENT_LABELS: Record<string, string> = {
  permanent: "Operador",
  contractor: "Contratista",
  helper: "Ayudante",
  assistant: "Ayudante",
};

export function formatOperatorRoleLabel(employmentType: string): string {
  return EMPLOYMENT_LABELS[employmentType] ?? "Operador";
}

/** Subtítulo de ficha: rol · ritmo · SPEI (sin inventar clave/últimos dígitos si el API no los manda). */
export function formatOperatorHeaderContext(row: OperatorPaymentReadiness): string {
  const parts: string[] = [formatOperatorRoleLabel(row.employmentType)];
  const periodKey = (row.salary.period ?? "").toLowerCase();
  const rhythm = SALARY_PERIOD_LABELS[periodKey];
  if (rhythm) parts.push(`cobra ${rhythm}`);
  if (row.hasClabe) parts.push("SPEI");
  return parts.join(" · ");
}

export function formatOperatorTariffLabel(
  row: OperatorPaymentReadiness,
): { title: string; subtitle: string | null; muted: boolean } {
  if (!row.template) {
    const last = row.lastAssignment;
    if (last?.templateName) {
      const name = copy.tariffVersion(last.templateName, last.templateVersion);
      const until = last.effectiveTo ? formatDayShort(last.effectiveTo) : null;
      return {
        title: copy.noTariff,
        subtitle: until
          ? copy.tariffHadUntil(name, until)
          : copy.tariffHad(name),
        muted: true,
      };
    }
    return { title: copy.noTariff, subtitle: null, muted: true };
  }
  const title = copy.tariffVersion(row.template.name, row.template.version);
  const from = formatDayShort(row.template.effectiveFrom);
  if (row.status === "template_scheduled") {
    return {
      title,
      subtitle: from ? copy.panel.stepTariffScheduledFrom(from) : null,
      muted: false,
    };
  }
  return {
    title,
    subtitle: from ? copy.tariffFrom(from) : null,
    muted: false,
  };
}

export function formatOperatorSalaryLabel(
  row: OperatorPaymentReadiness,
): { amount: string | null; period: string | null } {
  if (row.salary.amount === null || row.salary.amount === undefined) {
    return { amount: null, period: null };
  }
  const periodKey = (row.salary.period ?? "").toLowerCase();
  return {
    amount: formatMxCurrency(row.salary.amount),
    period: SALARY_PERIOD_LABELS[periodKey] ?? row.salary.period,
  };
}

export function formatOperatorAdvancesLabel(
  row: OperatorPaymentReadiness,
): string {
  if (row.openAdvancesCount <= 0 || row.openAdvancesBalance <= 0) {
    return copy.advancesNone;
  }
  return formatMxCurrency(row.openAdvancesBalance);
}

export function operatorPanelSubtitle(row: OperatorPaymentReadiness): string {
  const panel = settlementsCopy.operatorsList.panel;
  switch (row.status) {
    case "no_template":
      return panel.blockedNoTariff;
    case "template_not_payable":
      return panel.blockedNotPayable;
    case "template_scheduled":
      return panel.blockedScheduled;
    case "dual_template":
      return panel.blockedDual;
    case "no_clabe":
      return panel.blockedNoClabe;
    case "version_superseded":
      return panel.blockedSuperseded;
    default:
      return panel.readySubtitle;
  }
}
