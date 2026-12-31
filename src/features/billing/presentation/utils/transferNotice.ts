/**
 * Transferencias en revisión de «Tu plan»: qué cargos ya no se pagan,
 * cuáles quedan por pagar y qué se dice de cada aviso.
 * Funciones puras. El estado de cada cargo sale de GET /billing/arrears;
 * la lista de avisos solo agrega el detalle.
 */
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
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
  after: string;
  /** Solo la de un depósito en revisión: termina con el enlace para escribir. */
  contact: boolean;
}

export interface TransferReviewLines {
  lines: TransferReviewLine[];
  /** La última línea ya manda a «Cómo pagas» por el resto. */
  payRest: boolean;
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
  const byNotice = new Map<string, BillingArrearsInvoice[]>();
  for (const invoice of invoices) {
    if (!invoice.transferNotice || !hasNoticeUnderReview(invoice)) continue;
    const group = byNotice.get(invoice.transferNotice.id) ?? [];
    group.push(invoice);
    byNotice.set(invoice.transferNotice.id, group);
  }

  const hasPayable = payableInvoices(invoices).length > 0;
  const payRest = byNotice.size > 0 && hasPayable && input.canPayRest;
  const nameMonth = byNotice.size > 1 || hasPayable;

  const groups = [...byNotice.entries()];
  const lines = groups.map(([id, charges], index): TransferReviewLine => {
    const notice = notices.find((item) => item.id === id);
    /** Sin el detalle, los cargos del aviso suman lo avisado. */
    const amount = notice?.totalCents ?? sumAmountDueCents(charges);
    const isLast = index === groups.length - 1;
    return {
      key: id,
      before: copy.reported,
      amount: formatBillingPriceCents(amount),
      between: nameMonth
        ? copy.ofMonths(monthsLabel(charges.map((item) => item.periodKey)))
        : ". ",
      strong: nameMonth ? copy.doNotRepeat : copy.doNotTransfer,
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

  return { lines, payRest };
}

export interface TransferNoticeView {
  notice: BillingTransferNotice;
  title: string;
  paragraphs: string[];
}

/**
 * Bloques de «Cómo pagas». Solo avisos en revisión ligados a un cargo abierto;
 * «No encontramos el pago» y «Llegó otro monto» tienen sus propias alertas (S7).
 */
export function resolveTransferNoticeViews(input: {
  invoices: readonly BillingArrearsInvoice[];
  notices: readonly BillingTransferNotice[];
  /** La cuenta paga con tarjeta guardada. */
  withCard: boolean;
}): TransferNoticeView[] {
  const { invoices, notices, withCard } = input;
  const copy = billingCopy.transferNotice;
  const linked = notices
    .filter((notice) => notice.status === "in_review")
    .map((notice) => ({
      notice,
      charges: invoices.filter(
        (invoice) =>
          invoice.transferNotice?.id === notice.id &&
          hasNoticeUnderReview(invoice),
      ),
    }))
    .filter((item) => item.charges.length > 0);
  const hasPayable = payableInvoices(invoices).length > 0;

  return linked.map(({ notice, charges }) => {
    const paragraphs: string[] = [];
    if (hasPayable || linked.length > 1) {
      paragraphs.push(
        copy.monthBody(
          capitalize(monthsLabel(charges.map((item) => item.periodKey))),
          formatBillingPriceCents(notice.totalCents),
        ),
      );
    }
    if (withCard) {
      paragraphs.push(copy.cardBody(charges.length));
    } else if (paragraphs.length === 0) {
      paragraphs.push(copy.body);
    }
    return {
      notice,
      title: hasPayable && linked.length === 1 ? copy.titleOne : copy.title,
      paragraphs,
    };
  });
}
