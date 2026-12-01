/**
 * Columna Cobro (FA3 / X23 / PU6) — nunca «Liquidada al emitir».
 */

import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type {
  FinanceInvoiceListItem,
  FinancePueCollectionPhase,
} from "@features/finance/domain";
import { financeCopy } from "../copy";

const cobroCopy = financeCopy.invoices.cobro;

function deadlineLabel(deadlineYmd: string): string {
  // deadline es YYYY-MM-DD civil CDMX → formato Operate vía mediodía local.
  return formatDate(`${deadlineYmd}T12:00:00`);
}

function methodLabel(paymentMethod: string): string {
  if (paymentMethod === "PPD") return cobroCopy.methodPpd;
  if (paymentMethod === "PUE") return cobroCopy.methodPue;
  return paymentMethod;
}

export type InvoiceCobroCellModel = {
  readonly method: string;
  readonly primary: string;
  readonly secondary?: string;
  /** Fase PUE overdue: la fila pide Sustituir por PPD (acción en bucket). */
  readonly isPueOverdue: boolean;
};

export function formatInvoiceCobroCell(
  invoice: FinanceInvoiceListItem,
): InvoiceCobroCellModel {
  const method = methodLabel(invoice.paymentMethod);
  const phase: FinancePueCollectionPhase | null | undefined =
    invoice.pueCollection;
  const balance = invoice.balanceDue;
  const paid = balance <= 0.009;

  if (invoice.paymentMethod === "PUE" && invoice.status === "stamped") {
    if (phase?.phase === "ok" || paid) {
      return {
        method,
        primary: cobroCopy.collected,
        isPueOverdue: false,
      };
    }
    const deadline =
      phase && "deadline" in phase ? phase.deadline : null;
    const amount = formatMxCurrency(balance);
    if (deadline) {
      return {
        method,
        primary: cobroCopy.dueUntil(amount, deadlineLabel(deadline)),
        isPueOverdue: phase?.phase === "overdue_unpaid",
      };
    }
    return {
      method,
      primary: cobroCopy.dueAmount(amount),
      isPueOverdue: false,
    };
  }

  if (paid) {
    return {
      method,
      primary: cobroCopy.collected,
      isPueOverdue: false,
    };
  }

  return {
    method,
    primary: cobroCopy.dueAmount(formatMxCurrency(balance)),
    isPueOverdue: false,
  };
}
