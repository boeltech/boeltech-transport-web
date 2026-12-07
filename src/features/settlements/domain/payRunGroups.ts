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
  type PayRunPaymentMethod,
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

/** Un operador de «Listos» con pagos ya autorizados, listo para registrar (D6). */
export interface PayRunRegisterOperator {
  readonly employeeId: string;
  readonly employeeFullName: string;
  readonly paymentMethod: PayRunPaymentMethod;
  readonly settlementIds: readonly string[];
  /**
   * A1-T (TL-2): `pay_run_date` guardado en esos pagos. Puede no ser la fecha de la
   * corrida si se crearon antes de cambiar el día de pago.
   */
  readonly payRunDates: readonly string[];
  readonly total: number;
}

export interface PayRunStages {
  /** Operadores con alguna semana sin pago (crear / revisar y pagar). */
  readonly toWrite: readonly string[];
  /** Pagos en autorización. */
  readonly toApprove: readonly string[];
  /** Operadores con pagos autorizados, por registrar. */
  readonly toRegister: readonly PayRunRegisterOperator[];
  /** Pagos ya registrados. */
  readonly paidCount: number;
}

/**
 * En qué paso está cada cosa de «Listos» (P1-4 de V4): la acción principal sale de
 * aquí y no solo del estado de la corrida, que mira a todos los operadores.
 */
export function payRunStages(ready: readonly PayRunOperator[]): PayRunStages {
  const toApprove: string[] = [];
  const toRegister: PayRunRegisterOperator[] = [];
  let paidCount = 0;
  for (const operator of ready) {
    const approved: string[] = [];
    const payRunDates = new Set<string>();
    let total = 0;
    for (const line of operator.lines) {
      if (!line.settlementId) continue;
      if (line.status === "pending_approval") toApprove.push(line.settlementId);
      else if (line.status === "approved") {
        approved.push(line.settlementId);
        if (line.payRunDate) payRunDates.add(line.payRunDate);
        total += line.estimatedNet ?? 0;
      } else if (line.status === "disbursed") paidCount += 1;
    }
    if (approved.length > 0) {
      toRegister.push({
        employeeId: operator.employeeId,
        employeeFullName: operator.employeeFullName,
        paymentMethod: operator.paymentMethod,
        settlementIds: approved,
        payRunDates: [...payRunDates],
        total: roundCents(total),
      });
    }
  }
  return { toWrite: operatorsToWrite(ready), toApprove, toRegister, paidCount };
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}
