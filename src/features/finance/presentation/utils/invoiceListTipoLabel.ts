import type { FinanceInvoiceListItem } from "@features/finance/domain";
import { financeCopy } from "../copy";

const tipoCopy = financeCopy.invoices.tipo;

/** Texto bajo el folio (FA3) — artboard Facturas. */
export function invoiceListTipoLabel(
  invoice: FinanceInvoiceListItem,
): string | null {
  const scope = invoice.billingScope;
  if (scope === "accessory") return tipoCopy.accessory;
  if (scope === "false_trip") return tipoCopy.falseTrip;
  if (scope === "split_share") return tipoCopy.splitShare(invoice.sharePercent);
  if (scope === "primary_transport" || scope == null) return tipoCopy.primary;
  return tipoCopy.primary;
}
