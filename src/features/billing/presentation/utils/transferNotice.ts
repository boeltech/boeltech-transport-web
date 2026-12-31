/**
 * Transferencias en revisión de «Tu plan»: qué cargos ya no se pagan,
 * cuáles quedan por pagar y qué se dice de cada aviso.
 * Funciones puras. El estado de cada cargo sale de GET /billing/arrears;
 * la lista de avisos solo agrega el detalle.
 */
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
  BillingTransferNoticeStatus,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "./billingFormatters";

type ReviewFields = Pick<
  BillingArrearsInvoice,
  "transferNotice" | "paymentUnderReview"
>;

/** A dónde va el foco cuando se cierra la hoja. */
export const REPORT_TRANSFER_ID = "avisar-transferencia";
export const transferNoticeAlertId = (noticeId: string) =>
  `aviso-${noticeId}`;

function hasNoticeUnderReview(invoice: ReviewFields): boolean {
  const status = invoice.transferNotice?.status;
  return status === "in_review" || status === "other_amount";
}

/** El cargo no se paga por ahora: aviso vivo o depósito que Boeltech revisa. */
export function isChargeUnderReview(invoice: ReviewFields): boolean {
  return hasNoticeUnderReview(invoice) || invoice.paymentUnderReview === true;
}

export function payableInvoices<T extends ReviewFields>(
  invoices: readonly T[],
): T[] {
  return invoices.filter((invoice) => !isChargeUnderReview(invoice));
}

/** Boeltech no encontró la transferencia: se puede pagar, pero antes se revisa. */
export function isChargeNotFound(invoice: ReviewFields): boolean {
  return (
    invoice.transferNotice?.status === "not_found" &&
    !isChargeUnderReview(invoice)
  );
}

export function sumAmountDueCents(
  invoices: readonly Pick<BillingArrearsInvoice, "amountDueCents">[],
): number {
  return invoices.reduce((sum, invoice) => sum + invoice.amountDueCents, 0);
}

export function earliestDueDate(
  invoices: readonly Pick<BillingArrearsInvoice, "dueDate">[],
): string | null {
  return (
    invoices
      .flatMap((invoice) => (invoice.dueDate ? [invoice.dueDate] : []))
      .sort()[0] ?? null
  );
}

/**
 * Del más antiguo al más reciente. El año va una vez si es el mismo:
 * «octubre y noviembre 2026», «diciembre 2026 y enero 2027».
 */
function monthsLabel(periodKeys: readonly string[]): string {
  const keys = [...new Set(periodKeys)].sort();
  const years = new Set(keys.map((key) => key.slice(0, 4)));
  const [year] = years;
  const months = keys.map((key) => {
    const label = formatBillingPeriodKeyLong(key).toLowerCase();
    return years.size === 1 ? label.replace(` ${year}`, "") : label;
  });
  const list = new Intl.ListFormat("es-MX", { type: "conjunction" }).format(
    months,
  );
  return years.size === 1 ? `${list} ${year}` : list;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface TransferReviewLine {
  key: string;
  before: string;
  amount: string | null;
  between: string;
  strong: string;
  /** Enlace a «Cómo pagas», al final de lo resaltado. */
  strongLink?: string;
  after: string;
  /** Solo la de un depósito en revisión: termina con el enlace para escribir. */
  contact: boolean;
}

export interface TransferReviewLines {
  lines: TransferReviewLine[];
  /** La última línea ya manda a «Cómo pagas» por el resto. */
  payRest: boolean;
  /**
   * Hay un aviso no encontrado: antes de pagar se revisa, así que no se manda
   * a transferir con los datos de «Cómo pagas».
   */
  checkFirst: boolean;
}

/** Hasta un peso de más no se devuelve: solo se registra. */
const SAME_AMOUNT_TOLERANCE_CENTS = 100;

type ReceivedCase = "over" | "same" | "under";

function receivedCase(receivedCents: number, totalCents: number): ReceivedCase {
  if (receivedCents < totalCents) return "under";
  return receivedCents - totalCents <= SAME_AMOUNT_TOLERANCE_CENTS
    ? "same"
    : "over";
}

/** Meses del aviso, aunque alguno ya se haya cerrado. Sin detalle, los abiertos. */
function noticeMonths(
  notice: BillingTransferNotice | undefined,
  charges: readonly BillingArrearsInvoice[],
): string {
  return monthsLabel(
    notice && notice.items.length > 0
      ? notice.items.map((item) => item.periodKey)
      : charges.map((item) => item.periodKey),
  );
}

/** El total del aviso suma todos sus cargos, también los ya cerrados. */
function coversSeveral(
  notice: BillingTransferNotice,
  charges: readonly BillingArrearsInvoice[],
): boolean {
  return (notice.items.length || charges.length) > 1;
}

/** Los que vuelven a cobrarse o a quedar por pagar: solo los pendientes. */
export function hasSeveralPending(
  notice: BillingTransferNotice,
  charges: readonly unknown[] = [],
): boolean {
  const pending = notice.items.filter((item) => item.pending).length;
  return (notice.items.length > 0 ? pending : charges.length) > 1;
}

/** Rechazado sin más intentos, o en espera del cliente: no se cobra solo. */
function hasNoMoreAttempts(
  invoice: Pick<BillingArrearsInvoice, "collection">,
): boolean {
  const collection = invoice.collection;
  return (
    collection?.state === "new_card" ||
    collection?.state === "authentication" ||
    (collection?.state === "retry" && collection.attemptsExhausted)
  );
}

const STATUS_ORDER = { not_found: 0, other_amount: 1, in_review: 2 } as const;

interface NoticeGroup {
  id: string;
  status: BillingTransferNoticeStatus;
  charges: BillingArrearsInvoice[];
}

/** Cargos por aviso: no encontrados, otro monto y en revisión. */
function groupByNotice(
  invoices: readonly BillingArrearsInvoice[],
): NoticeGroup[] {
  const groups = new Map<string, NoticeGroup>();
  for (const invoice of invoices) {
    const ref = invoice.transferNotice;
    if (!ref) continue;
    /** Un depósito en revisión manda sobre un aviso no encontrado. */
    if (ref.status === "not_found" && isChargeUnderReview(invoice)) continue;
    const group = groups.get(ref.id) ?? { ...ref, charges: [] };
    group.charges.push(invoice);
    groups.set(ref.id, group);
  }
  return [...groups.values()].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
  );
}

/** Cargos que Boeltech no encontró y siguen por pagar. */
export function notFoundInvoices(
  invoices: readonly BillingArrearsInvoice[],
): BillingArrearsInvoice[] {
  return groupByNotice(invoices).flatMap((group) =>
    group.status === "not_found" ? group.charges : [],
  );
}

/** «octubre 2026», para un texto que habla de esos cargos. */
export function chargeMonths(
  invoices: readonly Pick<BillingArrearsInvoice, "periodKey">[],
): string {
  return monthsLabel(invoices.map((invoice) => invoice.periodKey));
}

/** El mes se dice si hay otro aviso o un cargo que este aviso no cubre. */
function namesMonth(
  group: NoticeGroup,
  groups: readonly NoticeGroup[],
  invoices: readonly BillingArrearsInvoice[],
): boolean {
  return groups.length > 1 || group.charges.length < invoices.length;
}

function otherAmountLine(
  key: string,
  receivedCents: number,
  notice: BillingTransferNotice,
  charges: readonly BillingArrearsInvoice[],
  withMonth: boolean,
): TransferReviewLine {
  const copy = billingCopy.transferNotice.line;
  const several = coversSeveral(notice, charges);
  const months = noticeMonths(notice, charges);
  const outcome = receivedCase(receivedCents, notice.totalCents);
  const base = {
    key,
    before: copy.received,
    amount: formatBillingPriceCents(receivedCents),
    contact: false,
  };
  if (outcome === "under") {
    return {
      ...base,
      between: withMonth
        ? copy.notCoversMonths(months)
        : copy.notCovers(several),
      strong: withMonth ? copy.doNotPayYet(several) : copy.doNotTransferYet,
      after: copy.balanceSame,
    };
  }
  return {
    ...base,
    between: withMonth ? copy.forMonths(months) : ". ",
    strong: withMonth ? copy.doNotPayAgain(several) : copy.doNotTransfer,
    after: outcome === "same" ? copy.balance : copy.balanceAfterDifference,
  };
}

/**
 * Líneas bajo la tabla de «Saldo pendiente». Una por aviso y una por cada
 * cargo con un depósito en revisión.
 */
export function resolveTransferReviewLines(input: {
  invoices: readonly BillingArrearsInvoice[];
  notices: readonly BillingTransferNotice[];
  /**
   * Solo si el resto se paga por transferencia y sus datos se ven. Con tarjeta
   * activa se cobra solo, y la frase llevaría a pagarlo dos veces.
   */
  canPayRest: boolean;
}): TransferReviewLines {
  const { invoices, notices } = input;
  const copy = billingCopy.transferNotice.line;
  const groups = groupByNotice(invoices);
  const checkFirst = groups.some((group) => group.status === "not_found");
  /** «El resto» es lo que nadie ha avisado; lo no encontrado se revisa antes. */
  const payRest =
    groups.at(-1)?.status === "in_review" &&
    !checkFirst &&
    payableInvoices(invoices).length > 0 &&
    input.canPayRest;

  const lines = groups.map((group, index): TransferReviewLine => {
    const { id, status, charges } = group;
    const notice = notices.find((item) => item.id === id);
    /** Sin el detalle, los cargos del aviso suman lo avisado. */
    const amount = notice?.totalCents ?? sumAmountDueCents(charges);
    const withMonth = namesMonth(group, groups, invoices);
    const between = withMonth
      ? copy.ofMonths(noticeMonths(notice, charges))
      : ". ";
    if (status === "not_found") {
      return {
        key: id,
        before: copy.notFound,
        amount: formatBillingPriceCents(amount),
        between,
        strong: copy.checkNotice,
        strongLink: copy.checkNoticeLink,
        after: "",
        contact: false,
      };
    }
    if (status === "other_amount" && notice?.receivedAmountCents != null) {
      return otherAmountLine(
        id,
        notice.receivedAmountCents,
        notice,
        charges,
        withMonth,
      );
    }
    const isLast = index === groups.length - 1;
    return {
      key: id,
      before: copy.reported,
      amount: formatBillingPriceCents(amount),
      between,
      strong: withMonth ? copy.doNotRepeat : copy.doNotTransfer,
      after: payRest && isLast ? copy.balancePayRest : copy.balance,
      contact: false,
    };
  });

  for (const invoice of invoices) {
    if (invoice.paymentUnderReview !== true || hasNoticeUnderReview(invoice)) {
      continue;
    }
    const several = invoices.length > 1;
    lines.push({
      key: invoice.id,
      before: several
        ? copy.underReviewOf(monthsLabel([invoice.periodKey]))
        : copy.underReview,
      amount: null,
      between: "",
      strong: several ? copy.doNotPayMonth : copy.doNotPay,
      after: copy.underReviewAfter,
      contact: true,
    });
  }

  return { lines, payRest, checkFirst };
}

export interface TransferNoticeParagraph {
  before: string;
  strong?: string;
  after?: string;
}

export interface TransferNoticeView {
  notice: BillingTransferNotice;
  title: string;
  paragraphs: TransferNoticeParagraph[];
}

function otherAmountParagraph(
  receivedCents: number,
  notice: BillingTransferNotice,
  charges: readonly BillingArrearsInvoice[],
  withMonth: boolean,
): TransferNoticeParagraph {
  const copy = billingCopy.transferNotice.otherAmount;
  const line = billingCopy.transferNotice.line;
  const several = coversSeveral(notice, charges);
  const received = formatBillingPriceCents(receivedCents);
  const total = formatBillingPriceCents(notice.totalCents);
  const outcome = receivedCase(receivedCents, notice.totalCents);
  const before = withMonth
    ? copy.receivedFor(
        capitalize(noticeMonths(notice, charges)),
        received,
        total,
        several,
      )
    : copy.received(received, total, several);
  if (outcome === "under") {
    return {
      before,
      strong: withMonth ? copy.doNotPayYet(several) : line.doNotTransferYet,
      after: withMonth ? copy.returnAllFor(total) : copy.returnAll,
    };
  }
  return {
    before,
    strong: withMonth ? copy.doNotPayAgain(several) : line.doNotTransfer,
    after:
      outcome === "same"
        ? line.balance
        : copy.returnDifference(
            formatBillingPriceCents(receivedCents - notice.totalCents),
          ),
  };
}

/**
 * Bloques de «Cómo pagas»: avisos ligados a un cargo abierto. Primero los no
 * encontrados, luego los de otro monto y al final los que están en revisión.
 */
export function resolveTransferNoticeViews(input: {
  invoices: readonly BillingArrearsInvoice[];
  notices: readonly BillingTransferNotice[];
  /** La cuenta paga con tarjeta guardada. */
  withCard: boolean;
}): TransferNoticeView[] {
  const { invoices, notices, withCard } = input;
  const copy = billingCopy.transferNotice;
  const groups = groupByNotice(invoices);
  const hasPayable = payableInvoices(invoices).length > 0;
  const inReview = groups.filter((group) => group.status === "in_review");

  return groups.flatMap((group): TransferNoticeView[] => {
    const { charges } = group;
    /** Con dos lecturas de distinto momento, manda el estado del cargo. */
    const notice = notices.find(
      (item) => item.id === group.id && item.status === group.status,
    );
    if (!notice) return [];
    const withMonth = namesMonth(group, groups, invoices);
    const months = capitalize(noticeMonths(notice, charges));
    const total = formatBillingPriceCents(notice.totalCents);
    const reply = notice.responseMessage?.trim()
      ? [{ before: notice.responseMessage.trim() }]
      : [];

    if (group.status === "not_found") {
      return [
        {
          notice,
          title: copy.notFound.title,
          paragraphs: [
            ...(withMonth
              ? [{ before: copy.notFound.month(months, total) }]
              : []),
            ...reply,
            ...(notice.cardWillResume && !charges.every(hasNoMoreAttempts)
              ? [
                  {
                    before: copy.notFound.cardResumes(
                      hasSeveralPending(notice, charges),
                    ),
                  },
                ]
              : []),
          ],
        },
      ];
    }

    if (group.status === "other_amount") {
      return [
        {
          notice,
          title: copy.otherAmount.title,
          paragraphs: [
            ...(notice.receivedAmountCents != null
              ? [
                  otherAmountParagraph(
                    notice.receivedAmountCents,
                    notice,
                    charges,
                    withMonth,
                  ),
                ]
              : []),
            ...reply,
          ],
        },
      ];
    }

    const paragraphs: TransferNoticeParagraph[] = [];
    if (withMonth) paragraphs.push({ before: copy.monthBody(months, total) });
    if (withCard) {
      paragraphs.push({ before: copy.cardBody(charges.length) });
    } else if (paragraphs.length === 0) {
      paragraphs.push({ before: copy.body });
    }
    return [
      {
        notice,
        title: hasPayable && inReview.length === 1 ? copy.titleOne : copy.title,
        paragraphs,
      },
    ];
  });
}
