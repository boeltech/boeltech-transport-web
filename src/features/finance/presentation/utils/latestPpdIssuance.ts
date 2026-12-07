import { getInvoiceIssuedDayMexico } from "@boeltech/cfdi-domain";

import type { FinanceInvoiceListItem } from "@features/finance/domain";

/**
 * PPD seleccionada con la emisión más reciente (día civil CDMX): es la fecha
 * mínima del cobro. PUE no cuenta (Q1).
 * Pedido 2026-12-07-cobro-fecha-emision-y-conform-facturacion.
 */
export function latestPpdIssuance(
  invoices: readonly Pick<
    FinanceInvoiceListItem,
    "serie" | "folio" | "issuedAt" | "paymentMethod"
  >[],
): { day: string; label: string } | null {
  let latest: { day: string; label: string } | null = null;
  for (const inv of invoices) {
    if (inv.paymentMethod !== "PPD") continue;
    const day = getInvoiceIssuedDayMexico(inv.issuedAt);
    if (day !== null && (latest === null || day > latest.day)) {
      latest = { day, label: `${inv.serie}-${inv.folio}` };
    }
  }
  return latest;
}
