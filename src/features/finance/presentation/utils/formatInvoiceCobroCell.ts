/**
 * Columna Cobro (FA3 / X23 / PU6 / P2-27) — nunca «Liquidada al emitir».
 * P2-27: etiqueta («PPD · Por cobrar») y monto en líneas separadas.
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
  /** Etiqueta corta bajo el método («Por cobrar», «Cobrado»). */
  readonly label: string | null;
  /** Monto / detalle de la 2.ª línea. */
  readonly amount: string | null;
  /**
   * Compat tests / fallback: texto único legado («Por cobrar $X»).
   * Preferir `label` + `amount` en UI.
   */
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

  // E2 / W8 / A8 / W21: cancelada, cancelación pedida (status o
  // `sat_cancellation_status = pending_receiver`, como el detalle y el portal)
  // o borrador no tienen saldo por cobrar.
  if (
    invoice.status === "cancelled" ||
    invoice.status === "cancellation_pending" ||
    invoice.satCancellationStatus === "pending_receiver" ||
    invoice.status === "draft"
  ) {
    return {
      method,
      label: null,
      amount: null,
      primary: cobroCopy.noBalance,
      isPueOverdue: false,
    };
  }

  if (invoice.paymentMethod === "PUE" && invoice.status === "stamped") {
    if (phase?.phase === "ok" || paid) {
      return {
        method,
        label: cobroCopy.collected,
        amount: null,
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
        label: "Por cobrar",
        amount: `${amount} · hasta ${deadlineLabel(deadline)}`,
        primary: cobroCopy.dueUntil(amount, deadlineLabel(deadline)),
        isPueOverdue: phase?.phase === "overdue_unpaid",
      };
    }
    return {
      method,
      label: "Por cobrar",
      amount,
      primary: cobroCopy.dueAmount(amount),
      isPueOverdue: false,
    };
  }

  if (paid) {
    return {
      method,
      label: cobroCopy.collected,
      amount: null,
      primary: cobroCopy.collected,
      isPueOverdue: false,
    };
  }

  const amount = formatMxCurrency(balance);
  return {
    method,
    label: "Por cobrar",
    amount,
    primary: cobroCopy.dueAmount(amount),
    isPueOverdue: false,
  };
}
