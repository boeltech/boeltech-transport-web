/**
 * Reglas puras de la corrida en la web (F6): qué falta para que un operador entre a
 * «Listos» y cómo se mandan las confirmaciones de viajes con el pago.
 */

import {
  PAY_RUN_ACK_CODES,
  isPayRunAckCode,
  type PayRunAckCode,
  type PayRunAcknowledgement,
  type PayRunDetail,
  type PayRunGroup,
  type PayRunLine,
  type PayRunOperator,
  type PayRunWarningCode,
} from "./payRun";

/** Motivos que impiden pagar al operador (líneas que bloquean y su motivo propio). */
/**
 * Línea que no se puede pagar así: bloqueada o excluida por el corte
 * (p. ej. «sin tarifa pagable» llega como `excluded`).
 */
export function isProblemLine(line: PayRunLine): boolean {
  return line.effect === "blocking" || line.effect === "excluded";
}

export function blockingReasons(operator: PayRunOperator): PayRunWarningCode[] {
  const codes = new Set<PayRunWarningCode>();
  for (const line of operator.lines) {
    if (isProblemLine(line) && line.primaryReason) codes.add(line.primaryReason);
  }
  if (operator.group === "attention" && operator.primaryReason) {
    codes.add(operator.primaryReason);
  }
  return [...codes];
}

/** Solo le faltan confirmaciones de viajes: se resuelve con «Confirmar viajes». */
export function ackCodesToConfirm(operator: PayRunOperator): PayRunAckCode[] | null {
  if (operator.group !== "attention") return null;
  const reasons = blockingReasons(operator);
  if (reasons.length === 0 || !reasons.every(isPayRunAckCode)) return null;
  return reasons as PayRunAckCode[];
}

export function buildAcknowledgement(
  employeeId: string,
  codes: readonly PayRunAckCode[],
): PayRunAcknowledgement {
  const ack: PayRunAcknowledgement = { employeeId };
  for (const code of codes) ack[PAY_RUN_ACK_CODES[code]] = true;
  return ack;
}

export interface PayRunView {
  readonly groups: Readonly<Record<PayRunGroup, readonly PayRunOperator[]>>;
  /** Total de «Listos» (incluye los confirmados en esta sesión). */
  readonly readyTotal: number;
  readonly readyByMethod: Readonly<Record<"bank_transfer" | "cash", number>>;
  /** Montos sin calcular en «Necesitan atención». */
  readonly uncalculatedCount: number;
}

/**
 * Agrupa la corrida con las confirmaciones hechas en el panel: el operador cuyo
 * único bloqueo eran viajes por confirmar pasa a «Listos».
 */
export function buildPayRunView(
  detail: PayRunDetail,
  acknowledged: ReadonlyMap<string, PayRunAcknowledgement>,
): PayRunView {
  const attention: PayRunOperator[] = [];
  const ready: PayRunOperator[] = [...detail.groups.ready];
  for (const operator of detail.groups.attention) {
    if (acknowledged.has(operator.employeeId) && ackCodesToConfirm(operator)) {
      ready.push({ ...operator, group: "ready" });
    } else {
      attention.push(operator);
    }
  }
  const readyByMethod = { bank_transfer: 0, cash: 0 };
  for (const operator of ready) readyByMethod[operator.paymentMethod] += operator.estimatedNet;
  return {
    groups: { attention, ready, excluded: detail.groups.excluded },
    readyTotal: roundCents(readyByMethod.bank_transfer + readyByMethod.cash),
    readyByMethod: {
      bank_transfer: roundCents(readyByMethod.bank_transfer),
      cash: roundCents(readyByMethod.cash),
    },
    uncalculatedCount: attention.filter((operator) =>
      operator.lines.some((line) => line.estimatedNet === null),
    ).length,
  };
}

/** Confirmaciones que se mandan con «Revisar y pagar» / «Enviar a autorizar». */
export function acknowledgementsFor(
  ready: readonly PayRunOperator[],
  acknowledged: ReadonlyMap<string, PayRunAcknowledgement>,
): PayRunAcknowledgement[] {
  return ready
    .map((operator) => acknowledged.get(operator.employeeId))
    .filter((ack): ack is PayRunAcknowledgement => ack !== undefined);
}

/** Operadores de «Listos» que aún no tienen liquidación en alguna línea. */
export function operatorsToWrite(ready: readonly PayRunOperator[]): string[] {
  return ready
    .filter((operator) => operator.lines.some((line) => line.settlementId === null))
    .map((operator) => operator.employeeId);
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}
