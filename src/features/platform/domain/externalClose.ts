/** Cerrar sin timbrar una factura detenida: el cobro ya se facturó a mano, fuera de la consola. */

import type { ChargeExternalComplement, ExternalComplementBrief } from "./externalComplements";

export type ExternalPaymentMethod = "PUE" | "PPD";

/** Por qué es a crédito una factura hecha el día del pago o después. */
export type PpdAfterPaymentCase = "issued_before_payment" | "replaces_unpaid_pue" | "other";

/** Complementos de un pago para un mismo RFC de cliente. */
export interface PlatformExternalCloseDepositGroup {
  /** `null` = vale para cualquier RFC sin grupo propio. */
  receiverRfc: string | null;
  /** Las demás facturas a crédito de ese pago. */
  otherCreditFolios: string[];
  otherCreditLatestIssuedOn: string | null;
  /** Lo pagado de las facturas a crédito, con esta incluida. */
  creditPaidCents: number;
  /** El que emitió la consola. Monto y folios, solo de ese pago. */
  ours: {
    cfdiId: string;
    state: string;
    uuid: string | null;
    amountCents: number;
    coveredFolios: string[];
    /** Lo decide el API: puede quedarse junto con uno hecho a mano. */
    canCoexist: boolean;
    /** Cancelado, con otro RFC, y cubría más que este cobro: no deja cerrar. Sin definir con la API anterior. */
    blocksClose?: boolean;
  } | null;
  /** El que se hace a mano. */
  external:
    | (Pick<ExternalComplementBrief, "responsibleName" | "responsibleAssumed"> & {
        /** `null` mientras no se captura. */
        folioUuid: string | null;
      })
    | null;
}

/** Transferencia que avisó el cliente para este cobro. No cuenta como pago. */
export interface PlatformExternalTransferNotice {
  id: string;
  version: number;
  status: "in_review" | "other_amount";
  paidOn: string;
  amountCents: number;
  paymentForm: string;
}

/** Lo que la hoja necesita antes de cerrar. */
export interface PlatformExternalClosePreview {
  charge: { status: string; amountCents: number; amountDueCents: number; paidOn: string | null };
  /** Del complemento; `null` si el cobro no está pagado. */
  deadline: string | null;
  daysLeft: number | null;
  /** Leído del XML de la original; `null` si no se pudo. */
  originalIssuerRfc: string | null;
  /** Día en que se timbró la original; `null` si no se conoce. */
  originalIssuedOn: string | null;
  accountRfc: string | null;
  depositGroups: PlatformExternalCloseDepositGroup[];
  /** Cobros que quizá llegaron en la misma transferencia. */
  possibleSameDepositFolios: string[];
  /** Sin definir con un API que no lo manda. */
  transferNotice?: PlatformExternalTransferNotice | null;
}

/** Respuesta del SAT por el complemento de la consola. */
export type ExternalCloseSatResult =
  | "cancelled"
  | "valid"
  | "in_process"
  | "unconfirmed"
  | "not_needed";

export interface PlatformExternalCloseSatCheck {
  preview: PlatformExternalClosePreview;
  result: ExternalCloseSatResult;
  uuid: string | null;
}

export type PpdAfterPayment =
  | { case: "replaces_unpaid_pue"; replacedPueUuid: string; replacedPueIssuedOn: string }
  | { case: "other" }
  | { case: "issued_before_payment" };

/** Si el complemento de ese pago ya se hizo a mano. */
export type ExistingComplement =
  | { answer: "not_done"; oursCfdiId: string }
  | {
      answer: "done";
      oursCfdiId: string;
      uuid: string;
      issuedOn: string;
      /** Solo si el de la consola sigue vigente. */
      amountCents?: number;
      issuedByName: string;
      filesLocation: string;
    };

export type PlatformSaasCfdiCloseExternalInput = {
  externalUuid: string;
  reason: string;
  issuedOn: string;
  /** El que se mostró en la hoja. */
  confirmedIssuerRfc: string;
  filesRef: string;
  /** La que se vio en la hoja. Se omite si el API no la manda. */
  transferNotice?: Pick<PlatformExternalTransferNotice, "id" | "version" | "status"> | null;
} & (
  | { paymentMethod: "PUE"; paymentForm: string }
  | {
      paymentMethod: "PPD";
      receiverRfc: string;
      /** `null` si se suma a un complemento pendiente. */
      responsibleName: string | null;
      ppdAfterPayment: PpdAfterPayment | null;
      /** Solo si se preguntó. */
      existingComplement?: ExistingComplement;
    }
);

export interface PlatformSaasCfdiCloseExternalResult {
  /** Notas de crédito en cola que el cierre descartó. */
  creditNotesDiscarded: number;
  externalComplement: ChargeExternalComplement | null;
  /** Complementos de la consola para ese pago que ya están cancelados. */
  cancelledComplementUuids: string[];
}

export const isOverdue = (daysLeft: number | null): boolean => daysLeft !== null && daysLeft < 0;

export const normalizeRfc = (value: string): string => value.replace(/\s/g, "").toUpperCase();

export const isCompleteRfc = (rfc: string): boolean => /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc);

export interface ExternalCloseAnswers {
  issuedOn: string;
  paymentMethod: string | null;
  receiverRfc: string;
  ppdCase: string | null;
  complementAnswer: string | null;
}

/** Último día del mes de `day`. */
export function monthEnd(day: string): string {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Qué avisar de la transferencia, según la otra factura. Solo en revisión y sin pagar. */
export function transferNoticeWarnings(
  { issuedOn, paymentMethod, paymentForm }: Pick<ExternalCloseAnswers, "issuedOn" | "paymentMethod"> & {
    paymentForm: string;
  },
  { charge, transferNotice }: Pick<PlatformExternalClosePreview, "charge" | "transferNotice">,
  today: string,
) {
  const notice = charge.status !== "paid" ? (transferNotice ?? null) : null;
  const inReview = notice?.status === "in_review" ? notice : null;
  // El año se escribe cifra por cifra.
  const dated = issuedOn >= "2000" && issuedOn <= today;
  const cash = paymentMethod === "PUE" && paymentForm !== "" && dated;
  const inMonth = cash && issuedOn.slice(0, 7) === today.slice(0, 7);
  const sameForm = inReview?.paymentForm === paymentForm;
  return {
    /** También la que llegó por otro monto. */
    notice,
    inReview,
    inMonth,
    otherForm: inReview !== null && inMonth && !sameForm,
    /** De contado y con su mes terminado: sirve si el dinero entró entonces. */
    paidInItsMonth:
      inReview !== null &&
      cash &&
      !inMonth &&
      sameForm &&
      inReview.paidOn <= monthEnd(issuedOn) &&
      inReview.amountCents >= charge.amountDueCents,
    creditAfter:
      inReview !== null && paymentMethod === "PPD" && dated && issuedOn >= inReview.paidOn,
  };
}

/** Qué se pregunta con lo respondido hasta ahora. La hoja lo muestra y la validación lo exige. */
export function externalCloseQuestions(
  answers: ExternalCloseAnswers,
  { charge, depositGroups }: Pick<PlatformExternalClosePreview, "charge" | "depositGroups">,
) {
  const paid = charge.status === "paid";
  const ppd = answers.paymentMethod === "PPD";
  const paidOn = paid ? charge.paidOn : null;
  const afterPayment =
    ppd && paidOn !== null && answers.issuedOn !== "" && answers.issuedOn >= paidOn;
  const sameDay = afterPayment && answers.issuedOn === paidOn;
  const rfc = normalizeRfc(answers.receiverRfc);
  const group = ppd && paid ? groupForRfc(depositGroups, rfc) : undefined;
  // Con folio capturado ya no se puede sumar: lo rechaza el API al cerrar.
  const pending = group?.external && !group.external.folioUuid ? group.external : null;
  const complement = group ? askedComplement(group) : null;
  const complementDone = complement !== null && answers.complementAnswer === "done";
  const complementNotDone = complement !== null && answers.complementAnswer === "not_done";
  const willBeRejected = group?.ours ? oursPreventsClose(group.ours) : false;
  return {
    paid,
    paidOn,
    ppd,
    paymentForm: answers.paymentMethod === "PUE",
    afterPayment,
    sameDay,
    replacedPue: afterPayment && answers.ppdCase === "replaces_unpaid_pue",
    conserve: afterPayment && answers.ppdCase === "other",
    /** Complemento a mano al que se suma esta factura. */
    pending,
    /** El de la consola no deja cerrar. El motivo sale al cerrar, cuando el API lo consulta otra vez. */
    willBeRejected,
    responsible:
      ppd &&
      !pending &&
      !willBeRejected &&
      (!complement || (complementNotDone && complement.kind === "cancelled")),
    cancelledComplementUuid:
      group?.ours?.state === "cancelled" && !group.external?.folioUuid ? group.ours.uuid : null,
    /** Se pregunta si ese pago ya tiene un complemento hecho a mano. */
    complement,
    complementDone,
    complementNotDone,
    /** Con el de la consola vigente y sin otro hecho, no se puede cerrar. */
    blocked: complementNotDone && complement.kind === "coexists",
    /** Hay que comprobar en el SAT el de la consola. */
    checkSatRfc: group?.ours?.state === "stamped" ? rfc : null,
    oursUuid: group?.ours?.uuid ?? null,
  };
}

/** El de su RFC o, con el RFC completo, el que vale para cualquiera. */
function groupForRfc(groups: readonly PlatformExternalCloseDepositGroup[], rfc: string) {
  return (
    groups.find((g) => g.receiverRfc === rfc) ??
    (isCompleteRfc(rfc) ? groups.find((g) => g.receiverRfc === null) : undefined)
  );
}

type Ours = NonNullable<PlatformExternalCloseDepositGroup["ours"]>;

/** El que está en cola se descarta al cerrar: no cuenta. */
function oursPreventsClose({ blocksClose, canCoexist, state }: Ours): boolean {
  if (blocksClose === undefined) return false;
  return blocksClose || (!canCoexist && state !== "cancelled" && state !== "queued");
}

/** El de la consola está cancelado, o vigente y puede quedarse junto con otro. */
function askedComplement(group: PlatformExternalCloseDepositGroup) {
  const { ours, external } = group;
  if (!ours || oursPreventsClose(ours)) return null;
  if (ours.state === "cancelled" && !external) return { kind: "cancelled" as const, ours, group };
  return ours.canCoexist ? { kind: "coexists" as const, ours, group } : null;
}

/** Lo más pronto que pudo emitirse el complemento: después del pago y de las facturas que incluye. */
export function earliestComplementDate(
  { paidOn, complement }: Pick<ReturnType<typeof externalCloseQuestions>, "paidOn" | "complement">,
  issuedOn: string,
  today: string,
): string {
  const others = complement?.kind === "cancelled" ? complement.group.otherCreditLatestIssuedOn : null;
  return [paidOn, others, issuedOn <= today ? issuedOn : null].reduce<string>(
    (latest, day) => (day && day > latest ? day : latest),
    "",
  );
}
