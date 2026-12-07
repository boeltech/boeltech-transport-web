/**
 * P10 — alta precargada desde una factura (TEC C.4). Mapeo puro del receptor
 * del CFDI (`GET /invoices/:id`) a valores iniciales del wizard de alta.
 *
 * Reglas fiscales: `@boeltech/cfdi-domain` (ADR-0043); no se redefinen aquí.
 */

import {
  inferPersonKindFromRfc,
  isGenericRfc,
  isTaxRegimeValidForPerson,
  normalizeMexRfc,
} from "@boeltech/cfdi-domain";
import type { Invoice } from "@features/invoicing/domain";
import type { ClientAddressFormData } from "../validation";
import type { ClientFormData } from "../validation/clientSchema";

/** Parámetro de la URL del alta: solo el id de la factura (P10.1). */
export const CLIENT_CREATE_FROM_INVOICE_PARAM = "fromInvoice";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id de factura válido (UUID) o null. */
export function parseFromInvoiceParam(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim() ?? "";
  return UUID_RE.test(trimmed) ? trimmed : null;
}

export type ClientInvoicePrefillSource = Pick<
  Invoice,
  | "serie"
  | "folio"
  | "receiverRfc"
  | "receiverName"
  | "receiverTaxRegime"
  | "receiverPostalCode"
>;

export type ClientPrefillFromInvoice = {
  readonly client: Partial<ClientFormData>;
  readonly address: Partial<ClientAddressFormData>;
  /** `serie-folio` de la factura leída, para el aviso. */
  readonly folioLabel: string;
};

function formatInvoiceFolioLabel(
  invoice: Pick<Invoice, "serie" | "folio">,
): string {
  const serie = invoice.serie?.trim();
  const folio = invoice.folio != null ? String(invoice.folio) : "";
  return serie ? `${serie}-${folio}` : folio;
}

/**
 * Receptor del CFDI → datos iniciales del alta. null si no hay RFC o es
 * genérico (defensivo: el enlace nunca aparece con RFC genérico).
 */
export function clientPrefillFromInvoice(
  invoice: ClientInvoicePrefillSource,
): ClientPrefillFromInvoice | null {
  const taxId = normalizeMexRfc(invoice.receiverRfc);
  if (!taxId || isGenericRfc(taxId)) return null;

  const personKind = inferPersonKindFromRfc(taxId);
  const regime = invoice.receiverTaxRegime?.trim() ?? "";
  const taxRegime =
    personKind && regime && isTaxRegimeValidForPerson(regime, personKind)
      ? regime
      : "";

  const client: Partial<ClientFormData> = {
    ...(personKind === "moral"
      ? { type: "company" as const }
      : personKind === "fisica"
        ? { type: "individual" as const }
        : {}),
    taxId,
    legalName: invoice.receiverName?.trim() ?? "",
    taxRegime,
    cfdiReceptorProfile: "receptor_cfdi",
  };

  const postalCode = invoice.receiverPostalCode?.trim() ?? "";
  const address: Partial<ClientAddressFormData> = postalCode
    ? { postalCode }
    : {};

  return { client, address, folioLabel: formatInvoiceFolioLabel(invoice) };
}
