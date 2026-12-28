import type {
  PayRunOperator,
  PayRunTemplateSnapshot,
  PayRunWarningCode,
} from "../../domain/payRun";
import type { PayRunAdvanceDeduction } from "../../domain/payRunAdvances";
import {
  blockingReasons,
  isProblemLine,
  type PayRunOperatorView,
} from "../../domain/payRunGroups";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { payRunCopy } from "../copy/payRunCopy";
import { isHireWarning } from "./hirePeriod";
import { formatPeriodCount, formatPeriodShort } from "./payRunFormat";

/** La corrida pasa la vista (con lo pendiente y el anticipo); otras superficies, el operador. */
type ReasonOperator = PayRunOperator &
  Partial<Pick<PayRunOperatorView, "advance" | "pendingReasons">>;

/** Lo que falta en «Revisa»: avisos sin confirmar y, al final, el anticipo que no cabe. */
function viewReasons(operator: ReasonOperator): PayRunWarningCode[] | null {
  if (operator.group !== "attention" || !operator.pendingReasons) return null;
  return operator.advance?.kind === "exceeds"
    ? [...operator.pendingReasons, "deductions_exceed_capacity"]
    : [...operator.pendingReasons];
}

/**
 * Frases de la corrida por código de aviso (VP-4, R6 de V4). El mensaje del API habla
 * de la mesa de corte («excluye la fila», «viaje(s)»); aquí cada problema se dice en una
 * frase que acompaña al verbo de la fila. Lo que no esté aquí usa el mensaje del API.
 */
const REASON_SENTENCES: Partial<Record<PayRunWarningCode, string>> = {
  no_payable_template: "Sin tarifa pagable en estas fechas",
  missing_ack_no_rule: "Tiene viajes sin regla de comisión por confirmar",
  missing_ack_zero_km: "Tiene viajes sin km por confirmar",
  missing_ack_zero_freight: "Tiene viajes con flete en cero por confirmar",
  salary_period_mismatch: "Cobra en otro ritmo de pago",
  inactive_or_terminated: "Está dado de baja",
  contractor_excluded: "Es contratista y no entra en la corrida",
  nothing_to_pay: "No tiene nada que pagar en estas fechas",
  deductions_exceed_capacity: "El anticipo es mayor que su pago",
  trip_in_active_settlement: "Tiene viajes que ya están en otro pago",
  period_contained: "Este sueldo ya está en otro pago",
  before_start_date: "Este periodo es anterior a la fecha desde la que pagas en Tlamx",
};

function apiMessageFor(operator: PayRunOperator, code: PayRunWarningCode): string | null {
  const fromOperator = operator.warnings.find((w) => w.code === code)?.message;
  if (fromOperator) return fromOperator;
  for (const line of operator.lines) {
    const message = line.warnings.find((w) => w.code === code)?.message;
    if (message) return message;
  }
  return null;
}

function primaryReasonCode(operator: ReasonOperator): PayRunWarningCode | null {
  const pending = viewReasons(operator);
  if (pending) return pending[0] ?? null;
  if (operator.primaryReason) return operator.primaryReason;
  for (const line of operator.lines) {
    if (line.primaryReason) return line.primaryReason;
  }
  return operator.warnings[0]?.code ?? null;
}

function amountInMessage(operator: PayRunOperator, code: PayRunWarningCode): string | null {
  return apiMessageFor(operator, code)?.match(/\$\s?[\d,]+(?:\.\d{2})?/)?.[0] ?? null;
}

function tariffInMessage(operator: PayRunOperator, code: PayRunWarningCode): string | null {
  const message = apiMessageFor(operator, code);
  if (!message) return null;
  const match = message.match(/(?:tarifa|con)\s+([^.;]+)/i);
  return match?.[1]?.trim() ?? null;
}

/** Códigos que explican por qué el operador no entra, en orden y sin repetir. */
function reasonCodes(operator: ReasonOperator): PayRunWarningCode[] {
  if (operator.group === "attention" && operator.pendingReasons) {
    return [...operator.pendingReasons];
  }
  const codes = new Set<PayRunWarningCode>(blockingReasons(operator));
  if (operator.primaryReason) codes.add(operator.primaryReason);
  for (const line of operator.lines) {
    if (isProblemLine(line) && line.primaryReason) codes.add(line.primaryReason);
  }
  if (codes.size === 0) for (const warning of operator.warnings) codes.add(warning.code);
  // El ingreso explica por qué no hay nada que pagar: va antes (ST-1).
  return codes.has("nothing_to_pay") && apiMessageFor(operator, "period_before_hire")
    ? ["period_before_hire", ...codes]
    : [...codes];
}

/** No entra al corte porque ingresó después: la salida es revisar su ficha. */
export function isExcludedByHire(operator: ReasonOperator): boolean {
  return reasonCodes(operator)[0] === "period_before_hire";
}

/** Todas las frases de lo que falta (panel «Qué falta»); el anticipo tiene la suya. */
export function payRunReasonSentences(operator: ReasonOperator): string[] {
  const sentences = new Set<string>();
  for (const code of reasonCodes(operator)) {
    const sentence = REASON_SENTENCES[code] ?? apiMessageFor(operator, code);
    if (sentence) sentences.add(sentence);
  }
  return [...sentences];
}

/** La frase principal (fila del grupo). */
export function payRunReasonSentence(operator: ReasonOperator): string {
  return payRunReasonSentences(operator)[0] ?? "";
}

/** Badge corto para la tabla de revisión por excepción. */
export function payRunReasonLabel(operator: ReasonOperator): string {
  switch (primaryReasonCode(operator)) {
    case "missing_ack_zero_km":
    case "zero_km_trips":
      return "Viaje sin km";
    case "template_change_in_period":
    case "template_version_superseded":
      return "Dos tarifas en la semana";
    case "open_advance":
      return "Anticipo abierto";
    case "deductions_exceed_capacity":
      return "Descuentos mayores al pago";
    case "no_payable_template":
      return "Sin tarifa";
    default:
      return payRunReasonSentence(operator) || "Revisar";
  }
}

/** Explicación operativa al lado del badge; usa el contrato disponible sin inventar datos. */
export function payRunReasonExplanation(operator: ReasonOperator): string {
  const code = primaryReasonCode(operator);
  switch (code) {
    case "missing_ack_zero_km":
    case "zero_km_trips": {
      const minimum = amountInMessage(operator, code);
      return minimum
        ? `se paga el mínimo de ${minimum} si no lo confirmas`
        : "se aplica el mínimo de la tarifa si no lo confirmas";
    }
    case "template_change_in_period":
    case "template_version_superseded": {
      const tariff = tariffInMessage(operator, code);
      return `toda la semana va con ${tariff ?? "la tarifa en uso"}`;
    }
    case "open_advance": {
      // El monto sale de la decisión, nunca de la suma del API (QA-12).
      const amount =
        operator.advance?.kind === "fits"
          ? formatMxCurrency(operator.advance.amount)
          : amountInMessage(operator, code);
      return amount ? `se descuentan ${amount}` : "se descuenta el anticipo abierto";
    }
    case "deductions_exceed_capacity":
      return operator.advance?.kind === "exceeds" && operator.lines.length > 1
        ? payRunCopy.advance.wouldLeaveZero(advancePeriodLabel(operator.advance))
        : "quedaría en $0.00";
    case "no_payable_template":
      return "al asignarle tarifa entra a este corte";
    default:
      return payRunReasonSentence(operator);
  }
}

/** `16 – 30 nov`: el pago donde se descuenta el anticipo. */
export function advancePeriodLabel(advance: PayRunAdvanceDeduction): string {
  return formatPeriodShort(advance.target.periodStart, advance.target.periodEnd);
}

function tripsLabel(count: number): string {
  return count === 1 ? "1 viaje" : `${count} viajes`;
}

/** «Foráneo estándar v2»; sin versión → solo el nombre. */
export function formatPayRunTariffLabel(
  name: string | null | undefined,
  version: number | null | undefined,
): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  if (version == null) return trimmed;
  return `${trimmed} v${version}`;
}

function resolveTemplateSnapshot(operator: PayRunOperator): PayRunTemplateSnapshot {
  if (operator.templateName) {
    return {
      templateName: operator.templateName,
      templateVersion: operator.templateVersion,
      previousTemplateName: operator.previousTemplateName,
      previousTemplateVersion: operator.previousTemplateVersion,
    };
  }
  const line =
    operator.lines.find((row) => row.templateName) ?? operator.lines[0] ?? null;
  return {
    templateName: line?.templateName ?? null,
    templateVersion: line?.templateVersion ?? null,
    previousTemplateName:
      operator.previousTemplateName ?? line?.previousTemplateName ?? null,
    previousTemplateVersion:
      operator.previousTemplateVersion ?? line?.previousTemplateVersion ?? null,
  };
}

function tariffTransitionInMessage(
  operator: PayRunOperator,
  code: PayRunWarningCode,
): string | null {
  const message = apiMessageFor(operator, code);
  if (!message) return null;
  const arrow = message.match(/([^→;\n]+?)\s*→\s*([^.;\n]+)/);
  if (arrow) return `${arrow[1].trim()} → ${arrow[2].trim()}`;
  const fromTo = message.match(/de\s+(.+?)\s+a\s+(.+?)(?:\.|;|$)/i);
  if (fromTo) return `${fromTo[1].trim()} → ${fromTo[2].trim()}`;
  return null;
}

/**
 * Sublabel bajo el nombre (Operate-Pag-Corte / TB3R2-P3-5).
 * Prefiere `template_name` del pay-run; si es null, parsea avisos / periodos · viajes.
 */
export function payRunOperatorSublabel(operator: PayRunOperator): string {
  const trips = new Set(operator.lines.flatMap((line) => line.tripIds)).size;
  const code = primaryReasonCode(operator);
  const salaryPeriod =
    operator.salaryType === "biweekly"
      ? "biweekly"
      : operator.salaryType === "monthly"
        ? "monthly"
        : "weekly";
  const periods = formatPeriodCount(salaryPeriod, operator.lines.length);
  const snapshot = resolveTemplateSnapshot(operator);
  const current = formatPayRunTariffLabel(
    snapshot.templateName,
    snapshot.templateVersion,
  );
  const previous = formatPayRunTariffLabel(
    snapshot.previousTemplateName,
    snapshot.previousTemplateVersion,
  );

  if (code === "no_payable_template") {
    return trips > 0 ? `Sin tarifa · ${tripsLabel(trips)}` : "Sin tarifa";
  }

  if (previous && current) {
    return `${previous} → ${current}`;
  }

  if (current) {
    if (operator.lines.length > 1) return `${current} · ${periods}`;
    return trips > 0 ? `${current} · ${tripsLabel(trips)}` : current;
  }

  if (code === "template_change_in_period" || code === "template_version_superseded") {
    const transition = tariffTransitionInMessage(operator, code);
    if (transition) return transition;
    const tariff = tariffInMessage(operator, code);
    if (tariff) return trips > 0 ? `${tariff} · ${tripsLabel(trips)}` : tariff;
  }

  for (const warning of [
    ...operator.warnings,
    ...operator.lines.flatMap((line) => line.warnings),
  ]) {
    // Su mensaje menciona «la tarifa» sin nombrar ninguna.
    if (isHireWarning(warning.code)) continue;
    const match = warning.message.match(/(?:tarifa|con)\s+([^.;]+)/i);
    const tariff = match?.[1]?.trim();
    if (!tariff) continue;
    if (operator.lines.length > 1) return `${tariff} · ${periods}`;
    return trips > 0 ? `${tariff} · ${tripsLabel(trips)}` : tariff;
  }

  if (operator.lines.length === 0) return "";
  if (operator.lines.length > 1) {
    return `${periods} · ${tripsLabel(trips)}`;
  }
  return trips > 0 ? tripsLabel(trips) : periods;
}
