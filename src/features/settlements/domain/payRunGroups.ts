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
import type { PayRunOperatorAdjustment } from "./payRunAdjustments";
import {
  decidePayRunAdvance,
  hasLineWarning,
  pickAdvanceTargetLine,
  roundCents,
  type PayRunAdvanceDecision,
  type PayRunAdvancesSource,
} from "./payRunAdvances";

/** Avisos que detienen la fila en el API (`BLOCKING_CODES` de `settlementCutEffects.ts`). */
const BLOCKING_CODES: ReadonlySet<PayRunWarningCode> = new Set<PayRunWarningCode>([
  "period_partial_overlap",
  "trip_in_active_settlement",
  "missing_ack_no_rule",
  "missing_ack_zero_km",
  "missing_ack_zero_freight",
  "deductions_exceed_capacity",
  "reimbursement_payee_required",
]);

/**
 * Operador tal como se muestra y se envía: montos ya con el anticipo descontado,
 * su decisión y lo que todavía falta resolver.
 */
export interface PayRunOperatorView extends PayRunOperator {
  readonly advance: PayRunAdvanceDecision;
  readonly pendingReasons: readonly PayRunWarningCode[];
  /** Semanas ajustadas o sacadas en esta página. */
  readonly adjustment?: PayRunOperatorAdjustment;
}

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

/**
 * Lo que impide pagar al operador, en todas sus líneas y no solo el aviso principal.
 * Cada confirmación cubre solo su propio código. `deductions_exceed_capacity` no cuenta:
 * lo sustituye la decisión del anticipo. Los que no son viajes van primero.
 */
function pendingReasonsOf(
  operator: PayRunOperator,
  ack: PayRunAcknowledgement | undefined,
): PayRunWarningCode[] {
  const codes = new Set<PayRunWarningCode>();
  if (hasLineWarning(operator, "no_payable_template")) codes.add("no_payable_template");
  for (const line of operator.lines) {
    if (line.effect === "excluded") continue;
    if (line.effect === "blocking" && line.primaryReason) codes.add(line.primaryReason);
    for (const { code } of line.warnings) if (BLOCKING_CODES.has(code)) codes.add(code);
  }
  codes.delete("deductions_exceed_capacity");
  const pending = [...codes].filter(
    (code) => !(isPayRunAckCode(code) && ack?.[PAY_RUN_ACK_CODES[code]]),
  );
  return [
    ...pending.filter((code) => !isPayRunAckCode(code)),
    ...pending.filter(isPayRunAckCode),
  ];
}

/** Confirmaciones de viajes que faltan; se mandan juntas con «Confirmar viajes». */
export function pendingAckCodes(operator: PayRunOperatorView): PayRunAckCode[] {
  return operator.pendingReasons.filter(isPayRunAckCode);
}

/** Sin monto: un pago que sí entra no se pudo calcular, o le falta tarifa. */
export function isUncalculated(operator: PayRunOperatorView): boolean {
  const noTariff = operator.pendingReasons.includes("no_payable_template");
  return operator.lines.some(
    (line) => line.estimatedNet === null && (noTariff || line.effect !== "excluded"),
  );
}

/** Su importe no se conoce: el ajuste se está calculando o falló. */
export function isAdjustmentUnresolved({ adjustment }: PayRunOperatorView): boolean {
  return adjustment?.status === "loading" || adjustment?.status === "error";
}

/** Descuenta una sola vez, en el pago destino. Si no cabe, ese pago cuenta $0.00. */
export function toOperatorView(
  operator: PayRunOperator,
  ack: PayRunAcknowledgement | undefined,
  source: PayRunAdvancesSource,
): PayRunOperatorView {
  const advance = decidePayRunAdvance(operator, source);
  const pendingReasons = pendingReasonsOf(operator, ack);
  if (advance.kind !== "fits" && advance.kind !== "exceeds") {
    return { ...operator, advance, pendingReasons };
  }
  const target = pickAdvanceTargetLine(operator.lines);
  const net =
    advance.kind === "fits" ? roundCents(advance.capacity - advance.amount) : 0;
  return {
    ...operator,
    advance,
    pendingReasons,
    lines: operator.lines.map((line) =>
      line === target ? { ...line, estimatedNet: net } : line,
    ),
    estimatedNet: roundCents(operator.estimatedNet - (advance.capacity - net)),
  };
}

export interface PayRunView {
  readonly groups: Readonly<Record<PayRunGroup, readonly PayRunOperatorView[]>>;
  /** Montos sin calcular en «Necesitan atención». */
  readonly uncalculatedCount: number;
}

/**
 * Agrupa la corrida: entra quien no tiene nada pendiente y cuyo anticipo cabe (o no
 * tiene). Se evalúa a todos, también a los que el API da por listos. Parte siempre del
 * detalle original, así que el anticipo se resta una sola vez.
 */
export function buildPayRunView(
  detail: PayRunDetail,
  acknowledged: ReadonlyMap<string, PayRunAcknowledgement>,
  source: PayRunAdvancesSource,
  adjustments?: ReadonlyMap<string, PayRunOperatorAdjustment>,
): PayRunView {
  const toView = (operator: PayRunOperator): PayRunOperatorView => {
    const view = toOperatorView(operator, acknowledged.get(operator.employeeId), source);
    const adjustment = adjustments?.get(operator.employeeId);
    return adjustment ? { ...view, adjustment } : view;
  };
  const isReady = ({ adjustment, advance, group, pendingReasons }: PayRunOperatorView) =>
    adjustment?.status === "error"
      ? false
      : adjustment?.status === "loading" || advance.kind === "loading"
      ? group === "ready"
      : pendingReasons.length === 0 && (advance.kind === "none" || advance.kind === "fits");

  const fromReady = detail.groups.ready.map(toView);
  const fromAttention = detail.groups.attention.map(toView);
  const ready = [...fromReady, ...fromAttention]
    .filter(isReady)
    .map((operator) => ({ ...operator, group: "ready" as const }));
  const attention = [...fromAttention, ...fromReady]
    .filter((operator) => !isReady(operator))
    .map((operator) => ({ ...operator, group: "attention" as const }));

  return {
    groups: { attention, ready, excluded: detail.groups.excluded.map(toView) },
    uncalculatedCount: attention.filter((operator) =>
      operator.lines.some((line) => line.estimatedNet === null),
    ).length,
  };
}

/** Cuántos pagos son y cuánto suman. */
export interface PayRunAmount {
  readonly count: number;
  readonly total: number;
}

export interface PayRunOperatorAmounts {
  /** Lo que el botón va a crear. */
  readonly toCreate: PayRunAmount;
  readonly alreadyPaid: PayRunAmount;
  /** Con folio y sin registrar: borrador, por autorizar o por registrar. */
  readonly inProgress: PayRunAmount;
}

function amountOf(lines: readonly PayRunLine[]): PayRunAmount {
  return {
    count: lines.length,
    total: roundCents(lines.reduce((sum, line) => sum + roundCents(line.estimatedNet ?? 0), 0)),
  };
}

/**
 * Única suma de lo que falta crear de un operador: la usan su fila, su panel, el resumen y
 * el botón (ST-2). `estimatedNet` del operador es todo el corte, también lo ya pagado.
 */
export function payRunOperatorAmounts(operator: PayRunOperator): PayRunOperatorAmounts {
  const withFolio = operator.lines.filter((line) => line.settlementId !== null);
  return {
    toCreate: amountOf(linesToCreate(operator)),
    alreadyPaid: amountOf(withFolio.filter((line) => line.status === "disbursed")),
    inProgress: amountOf(
      withFolio.filter((line) => line.status !== "disbursed" && line.effect !== "excluded"),
    ),
  };
}

function sumAmounts(amounts: readonly PayRunAmount[]): PayRunAmount {
  return {
    count: amounts.reduce((sum, { count }) => sum + count, 0),
    total: roundCents(amounts.reduce((sum, { total }) => sum + total, 0)),
  };
}

export interface PayRunCutTotals {
  /** «A pagar»: lo que el botón va a crear de los que entran. */
  readonly toPay: Readonly<Record<"bank_transfer" | "cash" | "total", number>>;
  /** Pagos que suma `toPay`. */
  readonly payments: number;
  /** Bruto de esos pagos; `null` si ninguno lo trae. */
  readonly gross: number | null;
  /** «Ya pagado», de todos los operadores. */
  readonly alreadyPaid: PayRunAmount;
  /** «En camino», de todos los operadores. */
  readonly inProgress: PayRunAmount;
  /** «Por revisar»: lo que falta crear de «Revisa»; el botón no lo crea. */
  readonly attention: PayRunAmount;
  /** Solo anticipos ya decididos, los que caben. */
  readonly deductions: number;
  /** Descuentos de la tarifa y del ajuste: del bruto al neto antes del anticipo. */
  readonly lineDeductions: number;
  readonly deductedOperators: number;
  readonly zeroPayments: number;
  readonly toSplitCount: number;
  readonly unavailableCount: number;
  readonly calculating: boolean;
}

/** En el pago destino el neto ya trae el anticipo; sin él, vale su capacidad. */
function lineDeductionsOf(operator: PayRunOperatorView): number {
  const { advance, lines } = operator;
  const target =
    advance.kind === "fits" || advance.kind === "exceeds" ? pickAdvanceTargetLine(lines) : null;
  return linesToCreate(operator).reduce((sum, line) => {
    const net =
      line === target && "capacity" in advance ? advance.capacity : line.estimatedNet;
    return line.estimatedGross === null || net === null
      ? sum
      : sum + Math.max(0, line.estimatedGross - net);
  }, 0);
}

/** Sumas del resumen, del botón y del diálogo, a partir de las mismas filas que se muestran. */
export function payRunCutTotals({
  ready,
  attention,
}: Pick<PayRunView["groups"], "ready" | "attention">): PayRunCutTotals {
  const all = [...attention, ...ready];
  const count = (kind: PayRunAdvanceDecision["kind"]) =>
    all.filter((operator) => operator.advance.kind === kind).length;
  const hasAmount = (operator: PayRunOperatorView) =>
    operator.advance.kind !== "unavailable" && !isAdjustmentUnresolved(operator);
  const amounts = all.map(payRunOperatorAmounts);
  const toCreate = (operators: readonly PayRunOperatorView[]) =>
    sumAmounts(operators.map((operator) => payRunOperatorAmounts(operator).toCreate));

  const payable = ready.filter(hasAmount);
  const byMethod = (method: PayRunPaymentMethod) =>
    toCreate(payable.filter((operator) => operator.paymentMethod === method)).total;
  const grossAmounts = payable
    .flatMap(linesToCreate)
    .flatMap((line) => (line.estimatedGross === null ? [] : [line.estimatedGross]));
  const deducted = payable.flatMap(({ advance }) => (advance.kind === "fits" ? [advance] : []));
  return {
    toPay: {
      bank_transfer: byMethod("bank_transfer"),
      cash: byMethod("cash"),
      total: toCreate(payable).total,
    },
    payments: toCreate(ready).count,
    gross:
      grossAmounts.length > 0
        ? roundCents(grossAmounts.reduce((sum, amount) => sum + amount, 0))
        : null,
    alreadyPaid: sumAmounts(amounts.map(({ alreadyPaid }) => alreadyPaid)),
    inProgress: sumAmounts(amounts.map(({ inProgress }) => inProgress)),
    attention: toCreate(attention.filter(hasAmount)),
    deductions: roundCents(deducted.reduce((sum, advance) => sum + advance.amount, 0)),
    lineDeductions: roundCents(
      payable.reduce((sum, operator) => sum + lineDeductionsOf(operator), 0),
    ),
    deductedOperators: deducted.length,
    zeroPayments: deducted.filter((advance) => advance.leavesZero).length,
    toSplitCount: count("exceeds"),
    unavailableCount: count("unavailable"),
    calculating:
      count("loading") > 0 ||
      all.some((operator) => operator.adjustment?.status === "loading"),
  };
}

/** Pagos que se crean al enviar: sin folio y no excluidos por el corte. */
export function linesToCreate(operator: PayRunOperator): PayRunLine[] {
  return operator.lines.filter(
    (line) => line.settlementId === null && line.effect !== "excluded",
  );
}

/** Ya se envió: algún pago de esta fecha pasó de borrador. Lo que falta se quedó fuera. */
export function isPayRunSent(detail: PayRunDetail): boolean {
  return [...detail.groups.attention, ...detail.groups.ready].some((operator) =>
    operator.lines.some(
      (line) =>
        line.settlementId !== null &&
        line.status !== "draft" &&
        line.payRunDate === detail.payDate,
    ),
  );
}

/** Viajes que paga la línea; `null` si no se saben: nunca un cero por falta de dato. */
export function payRunLineTrips(
  line: Pick<PayRunLine, "tripsCount" | "tripIds" | "settlementId">,
): number | null {
  if (line.tripsCount !== undefined) return line.tripsCount;
  return line.settlementId === null ? line.tripIds.length : null;
}

/** Viajes de varias líneas; si de una no se saben, tampoco la suma. */
export function payRunTrips(
  lines: readonly Parameters<typeof payRunLineTrips>[0][],
): number | null {
  return lines.reduce<number | null>((sum, line) => {
    const trips = payRunLineTrips(line);
    return sum === null || trips === null ? null : sum + trips;
  }, 0);
}

/** Pagos que el corte crearía, con sus viajes: lo que la persona tiene a la vista. */
export function payRunPaymentKeys(detail: PayRunDetail): ReadonlySet<string> {
  return new Set(
    [...detail.groups.attention, ...detail.groups.ready].flatMap((operator) =>
      linesToCreate(operator).map(
        (line) =>
          `${operator.employeeId}|${line.periodStart}|${line.periodEnd}|${[...line.tripIds].sort().join()}`,
      ),
    ),
  );
}

/** Atrasos sin fecha de arranque: cuántos pagos y cuánto; `null` si alguno no se calculó. */
export interface PayRunStartDateArrears {
  readonly count: number;
  readonly total: number | null;
}

/**
 * Atrasos que esperan «Pagos en el sistema desde» (QA-37). Usa el detalle original, antes
 * de anticipos. Con `startDate`, los que seguirían en el corte: el periodo cuenta completo
 * si termina ese día o después. Qué es atrasado lo decide el API.
 */
export function payRunStartDateArrears(
  detail: PayRunDetail,
  startDate?: string,
): PayRunStartDateArrears {
  const lines = [...detail.groups.attention, ...detail.groups.ready]
    .flatMap((operator) => operator.lines)
    .filter(
      (line) =>
        line.needsStartDate === true &&
        (startDate === undefined || line.periodEnd >= startDate),
    );
  return {
    count: lines.length,
    total: lines.some((line) => line.estimatedNet === null)
      ? null
      : roundCents(lines.reduce((sum, line) => sum + (line.estimatedNet ?? 0), 0)),
  };
}

/** Lo que se va a crear incluye un atraso sin fecha: no se envía (QA-37, D2). */
export function needsStartDateToWrite(operators: readonly PayRunOperator[]): boolean {
  return operators.flatMap(linesToCreate).some((line) => line.needsStartDate === true);
}

/** Tiene periodos más antiguos que el tope del corte (QA-38). */
export function hasOlderPeriods(operator: PayRunOperator): boolean {
  return operator.warnings.some(({ code }) => code === "too_many_pending_periods");
}

/** Trae atrasos en este corte, o los traía antes de sacarlos. */
export function hasArrearsInCut(operator: PayRunOperatorView): boolean {
  return operator.arrearsPeriods > 0 || operator.adjustment !== undefined;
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

/** Operadores de «Listos» a los que les falta crear algún pago. */
export function operatorsToWrite(ready: readonly PayRunOperator[]): string[] {
  return ready
    .filter((operator) => linesToCreate(operator).length > 0)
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
