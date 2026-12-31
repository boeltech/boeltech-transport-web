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
  /** Sustituta cerrada sin timbrar: el cobro se facturó a mano fuera del sistema. */
  | "invoiced_externally"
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
  "invoiced_externally",
  "no_invoice",
] as const;

/** Motivo de `no_invoice` (TEC sin-factura). `null` si la vista no es `no_invoice`. */
export type SaasCfdiNoInvoiceReason =
  | "before_start_at"
  | "not_billable"
  /** Solo consola: la cuenta no está en la lista de emisión. */
  | "account_not_enabled";

export const SAAS_CFDI_NO_INVOICE_REASONS: readonly SaasCfdiNoInvoiceReason[] = [
  "before_start_at",
  "not_billable",
  "account_not_enabled",
] as const;

/** Por qué un comprobante sin timbrar queda en espera (`hold_reason`, solo consola). */
export type SaasCfdiHoldReason = "account_not_enabled" | "before_account_start";

/**
 * Qué impide corregir o anular el cobro desde la consola (`void_block`).
 * `cancelling` y `substitute_original_cancelled` solo impiden corregir; los demás, corregir y anular.
 */
export type SaasCfdiVoidBlock =
  | "stamp_in_queue"
  | "stamp_in_review"
  | "substitute_pending"
  | "original_not_cancelled"
  | "cancel_unresolved"
  | "cancelling"
  | "substitute_original_cancelled"
  | "external";

const SAAS_CFDI_VOID_BLOCKS: readonly string[] = [
  "stamp_in_queue",
  "stamp_in_review",
  "substitute_pending",
  "original_not_cancelled",
  "cancel_unresolved",
  "cancelling",
  "substitute_original_cancelled",
  "external",
] satisfies SaasCfdiVoidBlock[];

/** Kind de comprobante SaaS en `documents[]` (I ingreso · P pago · E egreso). */
export type SaasCfdiDocumentKind = "I" | "P" | "E";

/**
 * Documento CFDI timbrado del cargo (aditivo `documents[]`).
 * Solo filas con uuid + xml; orden canónico I → P → E.
 */
export interface SaasCfdiDocument {
  id: string;
  kind: SaasCfdiDocumentKind;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  stampedAt: string | null;
  hasPdf: boolean;
  hasXml: boolean;
}

export interface ApiSaasCfdiDocument {
  id: string;
  kind: string;
  series?: string | null;
  folio?: number | null;
  uuid?: string | null;
  stamped_at?: string | null;
  has_pdf?: boolean;
  has_xml?: boolean;
}

/** Aditivo AR (consola) · GET /platform/billing/ar. */
export interface SaasCfdiArAddon {
  statusView: SaasCfdiStatusView;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  /** Folio fiscal de la factura hecha a mano; nunca va en `uuid`. Ausente en API vieja. */
  externalUuid?: string | null;
  paymentMethodSat: string | null;
  note: { code: string; since: string } | null;
  /** Ausente en API vieja: el copy trata el corte como no aplicable. */
  noInvoiceReason?: SaasCfdiNoInvoiceReason | null;
  /** Comprobante retenido. Ausente en API vieja: se ve como en cola. */
  holdReason?: SaasCfdiHoldReason | null;
  /** Salió a crédito y el cobro completo es anterior. Solo informa; ausente en API vieja. */
  paidBeforeInvoice?: boolean;
  /** Comprobantes timbrados del cargo (I/P/E). Ausente/[] si API vieja. */
  documents?: SaasCfdiDocument[];
  /** `null` = nada lo impide. Ausente = el API no lo dice: se ofrece la acción y decide el API. */
  voidBlock?: SaasCfdiVoidBlock | null;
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
  /** Comprobantes timbrados del cargo (I/P/E). Ausente/[] si API vieja. */
  documents?: SaasCfdiDocument[];
  /** Pagado, y su complemento lo hace Boeltech a petición del cliente. */
  complementOnRequest?: boolean;
}

export interface ApiSaasCfdiArAddon {
  status_view: string;
  series: string | null;
  folio: number | null;
  uuid: string | null;
  external_uuid?: string | null;
  payment_method_sat: string | null;
  note: { code: string; since: string } | null;
  no_invoice_reason?: string | null;
  hold_reason?: string | null;
  paid_before_invoice?: boolean;
  documents?: ApiSaasCfdiDocument[] | null;
  void_block?: string | null;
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
  documents?: ApiSaasCfdiDocument[] | null;
  complement_on_request?: boolean;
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

export function parseSaasCfdiHoldReason(raw: unknown): SaasCfdiHoldReason | null {
  return raw === "account_not_enabled" || raw === "before_account_start" ? raw : null;
}

/** Un valor que la consola no conoce cuenta como ausente. */
function parseSaasCfdiVoidBlock(raw: string | null | undefined): SaasCfdiVoidBlock | null | undefined {
  if (raw === null) return null;
  return raw && SAAS_CFDI_VOID_BLOCKS.includes(raw) ? (raw as SaasCfdiVoidBlock) : undefined;
}

function parseSaasCfdiDocumentKind(raw: string | null | undefined): SaasCfdiDocumentKind | null {
  if (raw === "I" || raw === "P" || raw === "E") return raw;
  return null;
}

export function mapSaasCfdiDocument(
  raw: ApiSaasCfdiDocument | null | undefined,
): SaasCfdiDocument | null {
  if (!raw?.id) return null;
  const kind = parseSaasCfdiDocumentKind(raw.kind);
  if (!kind) return null;
  return {
    id: String(raw.id),
    kind,
    series: raw.series ?? null,
    folio: typeof raw.folio === "number" ? raw.folio : null,
    uuid: raw.uuid ?? null,
    stampedAt: raw.stamped_at ?? null,
    hasPdf: Boolean(raw.has_pdf),
    hasXml: Boolean(raw.has_xml),
  };
}

export function mapSaasCfdiDocuments(
  raw: ApiSaasCfdiDocument[] | null | undefined,
): SaasCfdiDocument[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const out: SaasCfdiDocument[] = [];
  for (const item of raw) {
    const mapped = mapSaasCfdiDocument(item);
    if (mapped) out.push(mapped);
  }
  return out;
}

export function mapSaasCfdiArAddon(raw: ApiSaasCfdiArAddon | null | undefined): SaasCfdiArAddon | null {
  if (!raw) return null;
  return {
    statusView: parseSaasCfdiStatusView(raw.status_view),
    series: raw.series ?? null,
    folio: raw.folio ?? null,
    uuid: raw.uuid ?? null,
    externalUuid: raw.external_uuid ?? null,
    paymentMethodSat: raw.payment_method_sat ?? null,
    note: raw.note ?? null,
    noInvoiceReason: parseSaasCfdiNoInvoiceReason(raw.no_invoice_reason),
    holdReason: parseSaasCfdiHoldReason(raw.hold_reason),
    paidBeforeInvoice: raw.paid_before_invoice === true,
    documents: mapSaasCfdiDocuments(raw.documents),
    voidBlock: parseSaasCfdiVoidBlock(raw.void_block),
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
    documents: mapSaasCfdiDocuments(raw.documents),
    ...(raw.complement_on_request === true ? { complementOnRequest: true } : {}),
  };
}
