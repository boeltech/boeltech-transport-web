import { CalendarClock, DollarSign, Wallet, Scale } from "lucide-react";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { StatCardProps } from "@shared/ui/data-display";
import {
  getInvoiceDisplayAmounts,
  type Invoice,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail;

export function buildInvoiceStats(
  invoice: Invoice,
  options?: { isClientPortal?: boolean },
): StatCardProps[] {
  const { totalPaid, balanceDue } = getInvoiceDisplayAmounts(invoice);
  const isClientPortal = options?.isClientPortal === true;

  const stats: StatCardProps[] = [
    {
      title: copy.label.statTotal,
      value: formatMxCurrency(invoice.total),
      icon: <DollarSign className="h-5 w-5" />,
      tone: "primary",
    },
    {
      title: isClientPortal ? "Pagado" : copy.label.statPaid,
      value: formatMxCurrency(totalPaid),
      icon: <Wallet className="h-5 w-5" />,
      tone: "success",
    },
    {
      title: isClientPortal ? "Por pagar" : copy.label.statBalance,
      value: formatMxCurrency(balanceDue),
      icon: <Scale className="h-5 w-5" />,
      tone: balanceDue > 0 ? "warning" : "neutral",
    },
  ];

  if (isClientPortal) {
    stats.push({
      title: copy.hint.portalStatDue,
      value: "—",
      icon: <CalendarClock className="h-5 w-5" />,
      tone: "neutral",
    });
  }

  return stats;
}
