import type { PayRunOperator, PayRunWarningCode } from "../../domain/payRun";
import { blockingReasons, isProblemLine } from "../../domain/payRunGroups";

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

/** Códigos que explican por qué el operador no entra, en orden y sin repetir. */
function reasonCodes(operator: PayRunOperator): PayRunWarningCode[] {
  const codes = new Set<PayRunWarningCode>(blockingReasons(operator));
  if (operator.primaryReason) codes.add(operator.primaryReason);
  for (const line of operator.lines) {
    if (isProblemLine(line) && line.primaryReason) codes.add(line.primaryReason);
  }
  if (codes.size === 0) for (const warning of operator.warnings) codes.add(warning.code);
  return [...codes];
}

/** Todas las frases de lo que falta (panel «Qué falta»). */
export function payRunReasonSentences(operator: PayRunOperator): string[] {
  const sentences = new Set<string>();
  for (const code of reasonCodes(operator)) {
    const sentence = REASON_SENTENCES[code] ?? apiMessageFor(operator, code);
    if (sentence) sentences.add(sentence);
  }
  return [...sentences];
}

/** La frase principal (fila del grupo). */
export function payRunReasonSentence(operator: PayRunOperator): string {
  return payRunReasonSentences(operator)[0] ?? "";
}
