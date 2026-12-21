/**
 * Estados visibles FS8 (SDD §6.1) — wire `status_view` de cobros SaaS CFDI.
 * Sin claves SAT en copy de tenant; la consola puede añadir subtítulos técnicos.
 */
export type SaasCfdiStatusView =
  | "waiting_receiver"
  | "emitting"
  | "invoiced_cash"
  | "credit_open"
  | "invoiced_credit"
  | "in_review"
  | "with_credit_note"
  | "cancelled"
  | "cancelling"
  | "no_invoice";

export const SAAS_CFDI_STATUS_VIEWS: readonly SaasCfdiStatusView[] = [
  "waiting_receiver",
  "emitting",
  "invoiced_cash",
  "credit_open",
  "invoiced_credit",
  "in_review",
  "with_credit_note",
  "cancelled",
  "cancelling",
  "no_invoice",
] as const;

/** Motivo de `no_invoice` (TEC sin-factura). `null` si la vista no es `no_invoice`. */
export type SaasCfdiNoInvoiceReason = "before_start_at" | "not_billable";

export const SAAS_CFDI_NO_INVOICE_REASONS: readonly SaasCfdiNoInvoiceReason[] = [
  "before_start_at",
  "not_billable",
] as const;

/** Aditivo AR (consola) · GET /platform/billing/ar. */
export interface SaasCfdiArAddon {
  statusView: SaasCfdiStatusView;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  paymentMethodSat: string | null;
  note: { code: string; since: string } | null;
  /** Ausente en API vieja: el copy trata el corte como no aplicable. */
  noInvoiceReason?: SaasCfdiNoInvoiceReason | null;
}

/** Aditivo tenant · GET /billing/saas-invoices. */
export interface SaasCfdiTenantAddon {
  statusView: SaasCfdiStatusView;
  series: string | null;
  folio: number | null;
  hasPdf: boolean;
  hasXml: boolean;
  repCount: number;
  creditNote: boolean;
  /** Suma de notas de crédito timbradas; null sin nota. */
  creditNoteAmountCents?: number | null;
  /** Timbrado de la nota de crédito más reciente (ISO). */
  creditNoteStampedAt?: string | null;
  /**
   * Id del CFDI para descargas. F3 no lo publica en el aditivo; se mapea si
   * el wire lo envía (forward-compat / parche TEC).
   */
  id?: string | null;
  /**
   * UUID fiscal. Opcional / forward-compat: el historial tenant puede omitirlo
   * hasta que el API lo publique en el aditivo.
   */
  uuid?: string | null;
  /** Ausente en API vieja: el copy trata el corte como no aplicable. */
  noInvoiceReason?: SaasCfdiNoInvoiceReason | null;
}

export interface ApiSaasCfdiArAddon {
  status_view: string;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  payment_method_sat: string | null;
  note: { code: string; since: string } | null;
  no_invoice_reason?: string | null;
}

export interface ApiSaasCfdiTenantAddon {
  status_view: string;
  series: string | null;
  folio: number | null;
  has_pdf: boolean;
  has_xml: boolean;
  rep_count: number;
  credit_note: boolean;
  credit_note_amount_cents?: number | null;
  credit_note_stamped_at?: string | null;
  id?: string | null;
  cfdi_id?: string | null;
  uuid?: string | null;
  no_invoice_reason?: string | null;
}

export function parseSaasCfdiStatusView(raw: string | null | undefined): SaasCfdiStatusView {
  if (raw && (SAAS_CFDI_STATUS_VIEWS as readonly string[]).includes(raw)) {
    return raw as SaasCfdiStatusView;
  }
  return "no_invoice";
}

export function parseSaasCfdiNoInvoiceReason(
  raw: string | null | undefined,
): SaasCfdiNoInvoiceReason | null {
  if (raw && (SAAS_CFDI_NO_INVOICE_REASONS as readonly string[]).includes(raw)) {
    return raw as SaasCfdiNoInvoiceReason;
  }
  return null;
}

export function mapSaasCfdiArAddon(raw: ApiSaasCfdiArAddon | null | undefined): SaasCfdiArAddon | null {
  if (!raw) return null;
  return {
    statusView: parseSaasCfdiStatusView(raw.status_view),
    series: raw.series ?? null,
    folio: raw.folio ?? null,
    uuid: raw.uuid ?? null,
    paymentMethodSat: raw.payment_method_sat ?? null,
    note: raw.note ?? null,
    noInvoiceReason: parseSaasCfdiNoInvoiceReason(raw.no_invoice_reason),
  };
}

export function mapSaasCfdiTenantAddon(
  raw: ApiSaasCfdiTenantAddon | null | undefined,
): SaasCfdiTenantAddon | null {
  if (!raw) return null;
  return {
    statusView: parseSaasCfdiStatusView(raw.status_view),
    series: raw.series ?? null,
    folio: raw.folio ?? null,
    hasPdf: Boolean(raw.has_pdf),
    hasXml: Boolean(raw.has_xml),
    repCount: raw.rep_count ?? 0,
    creditNote: Boolean(raw.credit_note),
    creditNoteAmountCents: raw.credit_note_amount_cents ?? null,
    creditNoteStampedAt: raw.credit_note_stamped_at ?? null,
    id: raw.id ?? raw.cfdi_id ?? null,
    uuid: raw.uuid ?? null,
    noInvoiceReason: parseSaasCfdiNoInvoiceReason(raw.no_invoice_reason),
  };
}
