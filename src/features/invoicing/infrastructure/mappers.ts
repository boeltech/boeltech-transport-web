/**
 * Invoicing Mappers
 * Clean Architecture - Infrastructure Layer
 *
 * Convierte respuestas API (snake_case) a entidades del dominio (camelCase).
 */

import {
  parseInvoiceBillingScope,
  type Invoice,
  type TripRateOnDelete,
  type InvoiceListItem,
  type InvoiceTripRef,
  type Payment,
  type InvoicePrefill,
  type InvoiceConcept,
  type CreateInvoicePayload,
  type UpdateInvoicePayload,
  type CancelInvoicePayload,
  type CreatePaymentPayload,
  type SubstituteStampedInvoicePayload,
  type InvoiceSendRecipients,
  type SendInvoicePayload,
  type SendInvoiceBatchPayload,
  type SendInvoiceBatchResult,
  type SendInvoiceBatchGroupResult,
  type SendInvoiceBatchGroupStatus,
  type SendInvoiceBatchSummary,
  type SendBatchPollResult,
  type SendBatchPollGroup,
  type SendBatchPollStatus,
  type SendBatchPollGroupStatus,
  type DispatchDocumentItem,
  type DispatchDocumentKind,
  type DispatchShippingClientSource,
  type CartaPorteReadiness,
  type StampingReadiness,
  type PueCollectionPhase,
  type InvoiceLastStampError,
  type ConsultPacOutcome,
  type ConsultPacResult,
  type SatStatusResult,
  type SatCancellationSatState,
  type CancellationReceipt,
} from "@features/invoicing/domain";
// stampAttempts / timeline mapped inline below
import { sanitizeRepLastErrorForDisplay } from "./sanitizeRepLastErrorForDisplay";
import { mapRepCorrection } from "@shared/rep-correction";

// ============================================================================
// RAW API TYPES (snake_case — solo usados en este archivo)
// ============================================================================

interface ApiPayment {
  id: string;
  invoice_id: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  amount_mxn: number;
  payment_date: string;
  payment_time?: string;
  payment_form: string;
  payment_form_name: string | null;
  reference: string | null;
  notes: string | null;
  rep_cfdi_uuid?: string | null;
  rep_stamped_at?: string | null;
  rep_dispatch_sent_at?: string | null;
  rep_status?: string;
  rep_attempts?: number;
  rep_last_error?: string | null;
  has_rep_xml?: boolean;
  rep_num_parcialidad?: number | null;
  rep_imp_saldo_ant?: number | null;
  rep_imp_saldo_insoluto?: number | null;
  rep_imp_pagado?: number | null;
  rep_correction?: unknown;
  created_at: string;
  created_by_name: string | null;
}

interface ApiTripRef {
  trip_id: string;
  trip_code: string;
  client_name: string;
  scheduled_departure: string;
  origin_city: string;
  origin_state: string | null;
  destination_city: string;
  destination_state: string | null;
  /** Omitida para el rol cliente (HS-61). */
  base_rate?: number;
  billing_scope?: string;
  split_leg_id?: string | null;
  attach_carta_porte?: boolean;
  share_percent?: number | null;
}

interface ApiInvoiceConcept {
  id?: string;
  sort_order?: number;
  concept_type: string;
  service_concept_id?: string | null;
  clave_prod_serv: string;
  clave_unidad: string;
  unidad: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  object_imp: string;
  iva_rate?: number;
  retained_iva_rate?: number;
  iva_factor?: "Tasa" | "Exento" | null;
  iva_amount?: number;
  retained_iva_amount?: number;
}

interface ApiInvoice {
  id: string;
  tenant_id: string;
  serie: string;
  folio: number;
  cfdi_uuid: string | null;
  invoice_type?: string | null;
  parent_invoice_id?: string | null;
  issuer_rfc: string;
  issuer_name: string;
  issuer_tax_regime: string;
  issue_location: string;
  receiver_rfc: string;
  receiver_name: string;
  cfdi_usage: string;
  receiver_tax_regime: string;
  receiver_postal_code: string;
  issued_at: string;
  payment_form: string;
  payment_method: string;
  currency: string;
  exchange_rate: number;
  subtotal: number;
  discount: number;
  total_tax: number;
  retained_tax: number;
  total: number;
  status: string;
  sat_cancellation_status: string;
  sat_cancellation_message: string | null;
  sat_cancellation_updated_at: string | null;
  sat_cancellation_attempt_code?: string | null;
  cancellation_reclaim_allowed?: boolean;
  sat_cancellation_sat_state?: string | null;
  sat_cancellation_requested_at?: string | null;
  sat_cancellation_checked_at?: string | null;
  cancellation_resend_allowed?: boolean;
  pac_provider: string | null;
  xml_content: string | null;
  has_stamped_xml?: boolean;
  qr_code: string | null;
  pdf_url: string | null;
  stamped_at: string | null;
  dispatch_sent_at?: string | null;
  auto_dispatch?: {
    enabled_for_client: boolean;
    last_scheduled_run_id: string | null;
    last_item_status: string | null;
    last_error: string | null;
  } | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  cancellation_code: string | null;
  replacement_cfdi_uuid: string | null;
  notes: string | null;
  customer_notes?: string | null;
  trips: ApiTripRef[];
  concepts?: ApiInvoiceConcept[];
  payments: ApiPayment[];
  total_paid: number;
  balance_due: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  can_substitute_invoice?: boolean;
  can_cancel_invoice?: boolean;
  active_replacement?: {
    id: string;
    serie: string;
    folio: number;
    cfdi_uuid: string | null;
    status?: Invoice["status"];
  } | null;
  trip_rate_on_delete?: {
    trip_id: string;
    current_rate: number;
    previous_rate: number | null;
    will_restore: boolean;
    reason: TripRateOnDelete["reason"];
  } | null;
  pue_collection?: unknown;
  last_stamp_error?: unknown;
  stamp_attempts?: unknown;
  timeline?: unknown;
  portal_payment_status?: string | null;
  /** Cierre V5 A3 — vencimiento calendario (`YYYY-MM-DD`), misma base que el listado. */
  due_date?: string | null;
  /** A1-F3 / C.2 — meta del XML timbrado; `null` sin XML. */
  cfdi_meta?: {
    version: string | null;
    tipo_comprobante: string | null;
    complemento_carta_porte: string | null;
    id_ccp: string | null;
    no_certificado_sat: string | null;
    no_certificado_emisor: string | null;
    cfdi_relacionados?: Array<{
      tipo_relacion: string;
      uuids: string[];
    }>;
  } | null;
}

interface ApiInvoiceListItem {
  id: string;
  tenant_id: string;
  serie: string;
  folio: number;
  cfdi_uuid: string | null;
  receiver_rfc: string;
  receiver_name: string;
  client_id?: string | null;
  client_name?: string | null;
  issued_at: string;
  payment_form: string;
  payment_method: string;
  currency: string;
  subtotal: number;
  total_tax: number;
  total: number;
  status: string;
  sat_cancellation_status: string;
  sat_cancellation_message: string | null;
  stamped_at: string | null;
  dispatch_sent_at?: string | null;
  auto_dispatch?: {
    enabled_for_client: boolean;
    last_scheduled_run_id: string | null;
    last_item_status: string | null;
    last_error: string | null;
  } | null;
  trip_count: number;
  trip_codes: string[];
  total_paid: number;
  balance_due: number;
  created_at: string;
  created_by_name: string | null;
}

interface ApiInvoicePrefill {
  issuer_rfc: string;
  issuer_name: string;
  issuer_tax_regime: string;
  issue_location: string;
  receiver_rfc: string;
  receiver_name: string;
  receiver_tax_regime: string;
  receiver_postal_code: string;
  cfdi_usage: string;
  serie: string;
  payment_form: string;
  payment_method: string;
  currency: string;
  subtotal: number;
  tax_rate: number;
  total_tax: number;
  retained_tax: number;
  retained_tax_rate: number;
  total: number;
  client_type: string;
  trip_id: string;
  trip_code: string;
  suggested_concepts?: ApiInvoiceConcept[];
  billing_scope?: string;
  split_leg_id?: string | null;
  attach_carta_porte?: boolean;
  share_percent?: number | null;
}

// ============================================================================
// MAPPERS — API → Domain
// ============================================================================

export function mapPayment(raw: unknown): Payment {
  const payment = raw as ApiPayment;
  return {
    id: payment.id,
    invoiceId: payment.invoice_id,
    amount: payment.amount,
    currency: payment.currency,
    exchangeRate: payment.exchange_rate,
    amountMxn: payment.amount_mxn,
    paymentDate: payment.payment_date,
    paymentTime: payment.payment_time ?? "12:00:00",
    paymentForm: payment.payment_form,
    paymentFormName: payment.payment_form_name,
    reference: payment.reference,
    notes: payment.notes,
    createdAt: payment.created_at,
    createdByName: payment.created_by_name,
    repCfdiUuid: payment.rep_cfdi_uuid ?? null,
    repStampedAt: payment.rep_stamped_at ?? null,
    repDispatchSentAt: payment.rep_dispatch_sent_at ?? null,
    repStatus: (payment.rep_status ?? "not_required") as Payment["repStatus"],
    repAttempts: payment.rep_attempts ?? 0,
    repLastError: sanitizeRepLastErrorForDisplay(payment.rep_last_error),
    hasRepXml: payment.has_rep_xml ?? false,
    repNumParcialidad: payment.rep_num_parcialidad ?? null,
    repImpSaldoAnt: payment.rep_imp_saldo_ant ?? null,
    repImpSaldoInsoluto: payment.rep_imp_saldo_insoluto ?? null,
    repImpPagado: payment.rep_imp_pagado ?? null,
    repCorrection: mapRepCorrection(payment.rep_correction),
  };
}

function mapInvoiceConcept(raw: ApiInvoiceConcept): InvoiceConcept {
  return {
    id: raw.id,
    sortOrder: raw.sort_order,
    conceptType: raw.concept_type === "service" ? "service" : "flete",
    serviceConceptId: raw.service_concept_id ?? undefined,
    claveProdServ: raw.clave_prod_serv,
    claveUnidad: raw.clave_unidad,
    unidad: raw.unidad,
    description: raw.description,
    quantity: raw.quantity,
    unitPrice: raw.unit_price,
    amount: raw.amount,
    objectImp: (raw.object_imp ?? "02") as InvoiceConcept["objectImp"],
    ivaRate: raw.iva_rate,
    retainedIvaRate: raw.retained_iva_rate,
    ...(raw.iva_factor ? { ivaFactor: raw.iva_factor } : {}),
    ivaAmount: raw.iva_amount,
    retainedIvaAmount: raw.retained_iva_amount,
  };
}

function toApiInvoiceConcept(concept: InvoiceConcept) {
  return {
    concept_type: concept.conceptType,
    service_concept_id: concept.serviceConceptId,
    clave_prod_serv: concept.claveProdServ,
    clave_unidad: concept.claveUnidad,
    unidad: concept.unidad,
    description: concept.description,
    quantity: concept.quantity,
    unit_price: concept.unitPrice,
    amount: concept.amount,
    object_imp: concept.objectImp,
    iva_rate: concept.ivaRate,
    retained_iva_rate: concept.retainedIvaRate,
    ...(concept.ivaFactor ? { iva_factor: concept.ivaFactor } : {}),
  };
}

function mapTripRef(raw: ApiTripRef): InvoiceTripRef {
  return {
    tripId: raw.trip_id,
    tripCode: raw.trip_code,
    clientName: raw.client_name,
    scheduledDeparture: raw.scheduled_departure,
    originCity: raw.origin_city,
    originState: raw.origin_state,
    destinationCity: raw.destination_city,
    destinationState: raw.destination_state,
    baseRate: raw.base_rate ?? null,
    billingScope: parseInvoiceBillingScope(raw.billing_scope),
    splitLegId: raw.split_leg_id ?? null,
    attachCartaPorte: raw.attach_carta_porte ?? false,
    sharePercent:
      raw.share_percent == null ? null : Number(raw.share_percent),
  };
}

export function mapPueCollection(raw: unknown): PueCollectionPhase | null {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const phase = String(item.phase ?? "");
  if (phase === "ok") return { phase };
  const deadline = String(item.deadline ?? "");
  const deadlineFromOriginal = item.deadline_from_original === true;
  if (phase === "in_term") {
    return deadline ? { phase, deadline, deadlineFromOriginal } : { phase };
  }
  if (phase === "approaching") {
    const daysRemaining = Number(
      item.days_remaining ?? item.daysRemaining ?? 0,
    );
    if (!deadline) return null;
    return {
      phase: "approaching",
      deadline,
      deadlineFromOriginal,
      daysRemaining: Number.isFinite(daysRemaining) ? daysRemaining : 0,
    };
  }
  if (phase === "overdue_unpaid") {
    if (!deadline) return null;
    return { phase: "overdue_unpaid", deadline, deadlineFromOriginal };
  }
  return null;
}

function mapStampFieldRef(raw: unknown): InvoiceLastStampError["fieldRef"] {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const kind = String(item.kind ?? "");
  if (kind === "receptor" || kind === "issuer") {
    return { kind };
  }
  if (kind === "stop") {
    const stopId =
      item.stop_id == null && item.stopId == null
        ? null
        : String(item.stop_id ?? item.stopId);
    return { kind: "stop", stopId };
  }
  return null;
}

export function mapLastStampError(raw: unknown): InvoiceLastStampError | null {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const message = item.message == null ? null : String(item.message);
  const code = item.code == null ? null : String(item.code);
  const pacCode =
    item.pac_code == null && item.pacCode == null
      ? null
      : String(item.pac_code ?? item.pacCode);
  const hint = item.hint == null ? null : String(item.hint);
  const satMessageSafeRaw = item.sat_message_safe ?? item.satMessageSafe;
  const satMessageSafe =
    satMessageSafeRaw == null || String(satMessageSafeRaw).trim() === ""
      ? null
      : String(satMessageSafeRaw).trim();
  const at =
    item.at == null && item.error_at == null
      ? null
      : String(item.at ?? item.error_at);
  if (!message && !code && !pacCode && !hint && !satMessageSafe && !at) {
    return null;
  }
  return {
    code,
    message,
    pacCode,
    hint,
    satMessageSafe,
    at,
    by: item.by == null ? null : String(item.by),
    byName:
      item.by_name == null && item.byName == null
        ? null
        : String(item.by_name ?? item.byName),
    stopId:
      item.stop_id == null && item.stopId == null
        ? null
        : String(item.stop_id ?? item.stopId),
    fieldRef: mapStampFieldRef(item.field_ref ?? item.fieldRef),
  };
}

function mapStampAttempts(raw: unknown): Invoice["stampAttempts"] {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((row) => {
    const item = row as Record<string, unknown>;
    const outcomeRaw = String(item.outcome ?? "rejected");
    const outcome =
      outcomeRaw === "no_response" || outcomeRaw === "stamped"
        ? outcomeRaw
        : "rejected";
    return {
      id: String(item.id ?? ""),
      attemptedAt: String(item.attempted_at ?? item.attemptedAt ?? ""),
      attemptedBy:
        item.attempted_by == null && item.attemptedBy == null
          ? null
          : String(item.attempted_by ?? item.attemptedBy),
      attemptedByName:
        item.attempted_by_name == null && item.attemptedByName == null
          ? null
          : String(item.attempted_by_name ?? item.attemptedByName),
      outcome,
      satCode:
        item.sat_code == null && item.satCode == null
          ? null
          : String(item.sat_code ?? item.satCode),
      pacCode:
        item.pac_code == null && item.pacCode == null
          ? null
          : String(item.pac_code ?? item.pacCode),
      pacMessage:
        item.pac_message == null && item.pacMessage == null
          ? null
          : String(item.pac_message ?? item.pacMessage),
      fieldRef: mapStampFieldRef(item.field_ref ?? item.fieldRef) ?? null,
    };
  });
}

function mapTimeline(raw: unknown): Invoice["timeline"] {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((row) => {
    const item = row as Record<string, unknown>;
    return {
      type: String(item.type ?? "draft_created") as NonNullable<
        Invoice["timeline"]
      >[number]["type"],
      at: String(item.at ?? ""),
      by: item.by == null ? null : String(item.by),
      byName:
        item.by_name == null && item.byName == null
          ? null
          : String(item.by_name ?? item.byName),
      detail:
        item.detail == null || typeof item.detail !== "object"
          ? null
          : (item.detail as Record<string, unknown>),
    };
  });
}

function mapCfdiMeta(
  raw: ApiInvoice["cfdi_meta"],
): Invoice["cfdiMeta"] {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  return {
    version: raw.version ?? null,
    tipoComprobante: raw.tipo_comprobante ?? null,
    complementoCartaPorte: raw.complemento_carta_porte ?? null,
    idCcp: raw.id_ccp ?? null,
    noCertificadoSat: raw.no_certificado_sat ?? null,
    noCertificadoEmisor: raw.no_certificado_emisor ?? null,
    cfdiRelacionados: (raw.cfdi_relacionados ?? []).map((group) => ({
      tipoRelacion: group.tipo_relacion,
      uuids: group.uuids ?? [],
    })),
  };
}

export function mapInvoice(raw: unknown): Invoice {
  const invoice = raw as ApiInvoice;
  return {
    id: invoice.id,
    tenantId: invoice.tenant_id,
    serie: invoice.serie,
    folio: invoice.folio,
    cfdiUuid: invoice.cfdi_uuid,
    cfdiMeta: mapCfdiMeta(invoice.cfdi_meta),
    invoiceType:
      invoice.invoice_type === "pago" ? "pago" : "ingreso",
    parentInvoiceId: invoice.parent_invoice_id ?? null,
    activeReplacement: invoice.active_replacement
      ? {
          id: invoice.active_replacement.id,
          serie: invoice.active_replacement.serie,
          folio: invoice.active_replacement.folio,
          cfdiUuid: invoice.active_replacement.cfdi_uuid,
          // Sin `status` no se asume timbrada: un hijo en `stamping` no es cancelación fallida.
          status: (invoice.active_replacement.status ?? "stamping") as Invoice["status"],
        }
      : null,
    tripRateOnDelete: invoice.trip_rate_on_delete
      ? {
          tripId: invoice.trip_rate_on_delete.trip_id,
          currentRate: invoice.trip_rate_on_delete.current_rate,
          previousRate: invoice.trip_rate_on_delete.previous_rate,
          willRestore: invoice.trip_rate_on_delete.will_restore,
          reason: invoice.trip_rate_on_delete.reason,
        }
      : null,
    issuerRfc: invoice.issuer_rfc,
    issuerName: invoice.issuer_name,
    issuerTaxRegime: invoice.issuer_tax_regime,
    issueLocation: invoice.issue_location,
    receiverRfc: invoice.receiver_rfc ?? "",
    receiverName: invoice.receiver_name ?? "",
    cfdiUsage: invoice.cfdi_usage ?? "S01",
    receiverTaxRegime: invoice.receiver_tax_regime ?? "",
    receiverPostalCode: invoice.receiver_postal_code ?? "",
    issuedAt: invoice.issued_at,
    paymentForm: invoice.payment_form ?? "99",
    paymentMethod: invoice.payment_method ?? "PUE",
    currency: invoice.currency ?? "MXN",
    exchangeRate: invoice.exchange_rate ?? 1,
    subtotal: invoice.subtotal ?? 0,
    discount: invoice.discount ?? 0,
    totalTax: invoice.total_tax ?? 0,
    retainedTax: invoice.retained_tax ?? 0,
    total: invoice.total ?? 0,
    status: invoice.status as Invoice["status"],
    portalPaymentStatus: (() => {
      const raw = invoice.portal_payment_status;
      if (
        raw === "por_pagar" ||
        raw === "vencida" ||
        raw === "pagada" ||
        raw === "cancelada"
      ) {
        return raw;
      }
      return null;
    })(),
    // A3 — PUNTO DE MAPEO: `due_date` del detalle; ausente → null («—»).
    dueDate:
      typeof invoice.due_date === "string" && invoice.due_date.trim()
        ? invoice.due_date.trim().slice(0, 10)
        : null,
    satCancellationStatus: invoice.sat_cancellation_status ?? "none",
    satCancellationMessage: invoice.sat_cancellation_message,
    satCancellationUpdatedAt: invoice.sat_cancellation_updated_at,
    satCancellationAttemptCode:
      typeof invoice.sat_cancellation_attempt_code === "string" &&
      invoice.sat_cancellation_attempt_code.length > 0
        ? invoice.sat_cancellation_attempt_code
        : null,
    cancellationReclaimAllowed: invoice.cancellation_reclaim_allowed === true,
    satCancellationSatState:
      invoice.sat_cancellation_sat_state === undefined
        ? undefined
        : mapSatCancellationSatState(invoice.sat_cancellation_sat_state),
    satCancellationRequestedAt: invoice.sat_cancellation_requested_at,
    satCancellationCheckedAt: invoice.sat_cancellation_checked_at,
    cancellationResendAllowed:
      typeof invoice.cancellation_resend_allowed === "boolean"
        ? invoice.cancellation_resend_allowed
        : undefined,
    pacProvider: invoice.pac_provider,
    xmlContent: null,
    hasStampedXml:
      invoice.has_stamped_xml ?? Boolean(invoice.xml_content),
    qrCode: invoice.qr_code,
    pdfUrl: invoice.pdf_url,
    stampedAt: invoice.stamped_at,
    dispatchSentAt: invoice.dispatch_sent_at ?? null,
    autoDispatch: invoice.auto_dispatch
      ? {
          enabledForClient: Boolean(invoice.auto_dispatch.enabled_for_client),
          lastScheduledRunId: invoice.auto_dispatch.last_scheduled_run_id,
          lastItemStatus: invoice.auto_dispatch.last_item_status,
          lastError: invoice.auto_dispatch.last_error,
        }
      : invoice.auto_dispatch === null
        ? null
        : undefined,
    cancelledAt: invoice.cancelled_at,
    cancellationReason: invoice.cancellation_reason,
    cancellationCode: invoice.cancellation_code,
    replacementCfdiUuid: invoice.replacement_cfdi_uuid,
    notes: invoice.notes,
    customerNotes: invoice.customer_notes ?? null,
    trips: (invoice.trips ?? []).map(mapTripRef),
    concepts: (invoice.concepts ?? []).map(mapInvoiceConcept),
    payments: (invoice.payments ?? []).map(mapPayment),
    totalPaid: invoice.total_paid,
    balanceDue: invoice.balance_due,
    canSubstituteInvoice: invoice.can_substitute_invoice ?? false,
    canCancelInvoice:
      typeof invoice.can_cancel_invoice === "boolean"
        ? invoice.can_cancel_invoice
        : undefined,
    pueCollection: mapPueCollection(invoice.pue_collection),
    lastStampError: mapLastStampError(invoice.last_stamp_error),
    stampAttempts: mapStampAttempts(invoice.stamp_attempts),
    timeline: mapTimeline(invoice.timeline),
    createdAt: invoice.created_at,
    updatedAt: invoice.updated_at,
    createdBy: invoice.created_by,
    updatedBy: invoice.updated_by ?? null,
    createdByName: invoice.created_by_name ?? null,
    updatedByName: invoice.updated_by_name ?? null,
  };
}

function parseExplicitConsultPacOutcome(
  value: unknown,
): ConsultPacOutcome | null {
  return value === "stamped" ||
    value === "released_to_draft" ||
    value === "unresponsive"
    ? value
    : null;
}

export function mapConsultPacResult(raw: unknown): ConsultPacResult {
  const data = raw as Record<string, unknown>;
  const recovered = Boolean(data.recovered);
  const explicitOutcome = parseExplicitConsultPacOutcome(data.outcome);
  const retryAfter = Number(data.retry_after_seconds);
  return {
    invoice: mapInvoice(data.invoice),
    recovered,
    pacMessage:
      data.pac_message == null || data.pac_message === ""
        ? null
        : String(data.pac_message),
    outcome: explicitOutcome ?? (recovered ? "stamped" : null),
    canRetryStamp: explicitOutcome !== null && data.can_retry_stamp === true,
    retryAfterSeconds:
      data.retry_after_seconds != null &&
      Number.isFinite(retryAfter) &&
      retryAfter > 0
        ? retryAfter
        : null,
  };
}

export function mapSatStatusResult(raw: unknown): SatStatusResult {
  const data = raw as Record<string, unknown>;
  return {
    invoice: mapInvoice(data.invoice),
    satStatus: String(data.sat_status ?? ""),
    cancellable:
      typeof data.cancellable === "boolean" ? data.cancellable : null,
    cancellationStatus:
      data.cancellation_status == null
        ? null
        : String(data.cancellation_status),
    rawCode: data.raw_code == null ? null : String(data.raw_code),
    message: String(data.message ?? ""),
    syncedToCancelled: Boolean(data.synced_to_cancelled),
    satReading:
      data.sat_reading === undefined
        ? undefined
        : data.sat_reading == null
          ? null
          : String(data.sat_reading),
    outcome:
      data.outcome === undefined
        ? undefined
        : data.outcome === "cancelled" ||
            data.outcome === "pending_receiver" ||
            data.outcome === "no_change"
          ? data.outcome
          : null,
    satState:
      data.sat_state === undefined
        ? undefined
        : mapSatCancellationSatState(data.sat_state),
  };
}

function mapSatCancellationSatState(
  raw: unknown,
): SatCancellationSatState | null {
  return raw === "in_process" || raw === "unconfirmed" || raw === "rejected"
    ? raw
    : null;
}

export function mapCancellationReceipt(raw: unknown): CancellationReceipt {
  const data = raw as Record<string, unknown>;
  return {
    contentType: String(data.content_type ?? "application/xml"),
    contentBase64: String(data.content_base64 ?? ""),
    filename: String(data.filename ?? "acuse-cancelacion.xml"),
  };
}

export function mapInvoiceListItem(raw: unknown): InvoiceListItem {
  const item = raw as ApiInvoiceListItem;
  return {
    id: item.id,
    tenantId: item.tenant_id,
    serie: item.serie,
    folio: item.folio,
    cfdiUuid: item.cfdi_uuid,
    receiverRfc: item.receiver_rfc,
    receiverName: item.receiver_name,
    clientId: item.client_id ?? null,
    clientName: item.client_name ?? null,
    issuedAt: item.issued_at,
    paymentForm: item.payment_form,
    paymentMethod: item.payment_method,
    currency: item.currency,
    subtotal: item.subtotal,
    totalTax: item.total_tax,
    total: item.total,
    status: item.status as InvoiceListItem["status"],
    satCancellationStatus: item.sat_cancellation_status ?? "none",
    satCancellationMessage: item.sat_cancellation_message,
    stampedAt: item.stamped_at,
    dispatchSentAt: item.dispatch_sent_at ?? null,
    autoDispatch: item.auto_dispatch
      ? {
          enabledForClient: Boolean(item.auto_dispatch.enabled_for_client),
          lastScheduledRunId: item.auto_dispatch.last_scheduled_run_id,
          lastItemStatus: item.auto_dispatch.last_item_status,
          lastError: item.auto_dispatch.last_error,
        }
      : item.auto_dispatch === null
        ? null
        : undefined,
    tripCount: item.trip_count,
    tripCodes: item.trip_codes ?? [],
    totalPaid: item.total_paid,
    balanceDue: item.balance_due,
    createdAt: item.created_at,
    createdByName: item.created_by_name,
  };
}

export function mapInvoicePrefill(raw: unknown): InvoicePrefill {
  const prefill = raw as ApiInvoicePrefill;
  return {
    issuerRfc: prefill.issuer_rfc,
    issuerName: prefill.issuer_name,
    issuerTaxRegime: prefill.issuer_tax_regime,
    issueLocation: prefill.issue_location,
    receiverRfc: prefill.receiver_rfc,
    receiverName: prefill.receiver_name,
    receiverTaxRegime: prefill.receiver_tax_regime,
    receiverPostalCode: prefill.receiver_postal_code,
    cfdiUsage: prefill.cfdi_usage,
    serie: prefill.serie,
    paymentForm: prefill.payment_form,
    paymentMethod: prefill.payment_method,
    currency: prefill.currency,
    subtotal: prefill.subtotal,
    taxRate: prefill.tax_rate,
    totalTax: prefill.total_tax,
    retainedTax: prefill.retained_tax ?? 0,
    retainedTaxRate: prefill.retained_tax_rate ?? 0,
    total: prefill.total,
    clientType: prefill.client_type ?? "individual",
    tripId: prefill.trip_id,
    tripCode: prefill.trip_code,
    suggestedConcepts: (prefill.suggested_concepts ?? []).map(mapInvoiceConcept),
    billingScope: prefill.billing_scope
      ? parseInvoiceBillingScope(prefill.billing_scope)
      : undefined,
    splitLegId: prefill.split_leg_id ?? null,
    attachCartaPorte: prefill.attach_carta_porte ?? false,
    sharePercent:
      prefill.share_percent == null ? null : Number(prefill.share_percent),
  };
}

// ============================================================================
// MAPPERS — Domain → API payload (snake_case)
// ============================================================================

export function toApiCreateInvoice(payload: CreateInvoicePayload) {
  return {
    trip_ids: payload.tripIds,
    billing_scope: payload.billingScope ?? "primary_transport",
    ...(payload.splitLegId ? { split_leg_id: payload.splitLegId } : {}),
    ...(payload.attachCartaPorte != null
      ? { attach_carta_porte: payload.attachCartaPorte }
      : {}),
    receiver_rfc: payload.receiverRfc,
    receiver_name: payload.receiverName,
    cfdi_usage: payload.cfdiUsage,
    receiver_tax_regime: payload.receiverTaxRegime,
    receiver_postal_code: payload.receiverPostalCode,
    payment_form: payload.paymentForm,
    payment_method: payload.paymentMethod,
    currency: payload.currency,
    exchange_rate: payload.exchangeRate,
    concepts: payload.concepts?.map(toApiInvoiceConcept),
    subtotal: payload.subtotal,
    discount: payload.discount,
    total_tax: payload.totalTax,
    retained_tax: payload.retainedTax ?? 0,
    total: payload.total,
    notes: payload.notes,
    customer_notes: payload.customerNotes,
    ...(payload.stamp === true ? { stamp: true } : {}),
    ...(payload.propagateReceiverToClient === true
      ? { propagate_receiver_to_client: true }
      : {}),
  };
}

export function toApiUpdateInvoice(payload: UpdateInvoicePayload) {
  return {
    receiver_rfc: payload.receiverRfc,
    receiver_name: payload.receiverName,
    cfdi_usage: payload.cfdiUsage,
    receiver_tax_regime: payload.receiverTaxRegime,
    receiver_postal_code: payload.receiverPostalCode,
    payment_form: payload.paymentForm,
    payment_method: payload.paymentMethod,
    currency: payload.currency,
    exchange_rate: payload.exchangeRate,
    concepts: payload.concepts?.map(toApiInvoiceConcept),
    subtotal: payload.subtotal,
    discount: payload.discount,
    total_tax: payload.totalTax,
    retained_tax: payload.retainedTax,
    total: payload.total,
    notes: payload.notes,
    customer_notes: payload.customerNotes,
    ...(payload.propagateReceiverToClient === true
      ? { propagate_receiver_to_client: true }
      : {}),
  };
}

export function toApiCancelInvoice(payload: CancelInvoicePayload) {
  return {
    cancellation_reason: payload.cancellationReason,
    cancellation_code: payload.cancellationCode,
    replacement_cfdi_uuid: payload.replacementCfdiUuid,
  };
}

type ApiSubstitutionCorrectionsBody = Record<
  string,
  string | number | boolean | ReturnType<typeof toApiInvoiceConcept>[]
> & {
  concepts?: ReturnType<typeof toApiInvoiceConcept>[];
  trip_corrections?: Array<{
    trip_id: string;
    stop_id?: string;
    rfc_remitente_destinatario?: string;
    nombre_remitente_destinatario?: string;
    driver_id?: string;
    vehicle_id?: string;
    address_id?: string;
    stop_address?: Record<string, unknown>;
    reason: string;
    propagate_to_client?: boolean;
  }>;
};

function toApiSubstitutionCorrections(
  corrections: NonNullable<SubstituteStampedInvoicePayload["corrections"]>,
): ApiSubstitutionCorrectionsBody {
  const body: ApiSubstitutionCorrectionsBody = {};
  if (corrections.receiverRfc !== undefined) {
    body.receiver_rfc = corrections.receiverRfc;
  }
  if (corrections.receiverName !== undefined) {
    body.receiver_name = corrections.receiverName;
  }
  if (corrections.receiverTaxRegime !== undefined) {
    body.receiver_tax_regime = corrections.receiverTaxRegime;
  }
  if (corrections.receiverPostalCode !== undefined) {
    body.receiver_postal_code = corrections.receiverPostalCode;
  }
  if (corrections.cfdiUsage !== undefined) {
    body.cfdi_usage = corrections.cfdiUsage;
  }
  if (corrections.paymentForm !== undefined) {
    body.payment_form = corrections.paymentForm;
  }
  if (corrections.paymentMethod !== undefined) {
    body.payment_method = corrections.paymentMethod;
  }
  if (corrections.subtotal !== undefined) {
    body.subtotal = corrections.subtotal;
  }
  if (corrections.discount !== undefined) {
    body.discount = corrections.discount;
  }
  if (corrections.totalTax !== undefined) {
    body.total_tax = corrections.totalTax;
  }
  if (corrections.retainedTax !== undefined) {
    body.retained_tax = corrections.retainedTax;
  }
  if (corrections.total !== undefined) {
    body.total = corrections.total;
  }
  if (corrections.concepts?.length) {
    body.concepts = corrections.concepts.map(toApiInvoiceConcept);
  }
  if (corrections.tripCorrections?.length) {
    body.trip_corrections = corrections.tripCorrections.map((entry) => ({
      trip_id: entry.tripId,
      ...(entry.stopId ? { stop_id: entry.stopId } : {}),
      ...(entry.rfcRemitenteDestinatario !== undefined
        ? { rfc_remitente_destinatario: entry.rfcRemitenteDestinatario }
        : {}),
      ...(entry.nombreRemitenteDestinatario !== undefined
        ? { nombre_remitente_destinatario: entry.nombreRemitenteDestinatario }
        : {}),
      ...(entry.driverId ? { driver_id: entry.driverId } : {}),
      ...(entry.vehicleId ? { vehicle_id: entry.vehicleId } : {}),
      ...(entry.addressId ? { address_id: entry.addressId } : {}),
      ...(entry.stopAddress ? { stop_address: entry.stopAddress } : {}),
      ...(entry.cargo ? { cargo: entry.cargo } : {}),
      reason: entry.reason,
      ...(entry.propagateToClient !== undefined
        ? { propagate_to_client: entry.propagateToClient }
        : {}),
    }));
  }
  if (corrections.propagateReceiverToClient) {
    body.propagate_receiver_to_client = true;
  }
  return body;
}

export function toApiSubstituteStampedInvoice(
  payload: SubstituteStampedInvoicePayload,
) {
  const body: Record<string, unknown> = {
    cancellation_reason: payload.cancellationReason,
    notes: payload.notes,
    customer_notes: payload.customerNotes,
  };
  if (payload.corrections) {
    const mapped = toApiSubstitutionCorrections(payload.corrections);
    if (Object.keys(mapped).length > 0) {
      body.corrections = mapped;
    }
  }
  return body;
}

export function toApiUpdateInternalNotes(payload: {
  notes: string | null;
}) {
  return {
    notes: payload.notes,
  };
}

export function toApiCreatePayment(payload: CreatePaymentPayload) {
  const body: Record<string, unknown> = {
    amount: payload.amount,
    currency: payload.currency,
    exchange_rate: payload.exchangeRate,
    payment_date: payload.paymentDate,
    payment_form: payload.paymentForm,
    reference: payload.reference,
    notes: payload.notes,
  };
  if (payload.paymentTime) {
    body.payment_time = payload.paymentTime;
  }
  if (payload.allocations?.length) {
    body.allocations = payload.allocations.map((a) => ({
      ingress_invoice_id: a.ingressInvoiceId,
      amount: a.amount,
    }));
  }
  if (payload.confirmChainRepair) {
    body.confirm_chain_repair = true;
  }
  return body;
}

interface ApiInvoiceSendRecipient {
  key: string;
  kind: string;
  contact_id?: string;
  label: string;
  email: string;
}

export function mapInvoiceSendRecipients(raw: unknown): InvoiceSendRecipients {
  const data = raw as {
    client_id: string;
    client_name: string;
    recipients?: ApiInvoiceSendRecipient[];
    is_global_invoice?: boolean;
  };
  return {
    clientId: data.client_id,
    clientName: data.client_name,
    isGlobalInvoice: data.is_global_invoice === true,
    recipients: (data.recipients ?? []).map((recipient) => ({
      key: recipient.key,
      kind: recipient.kind === "contact" ? "contact" : "billing_email",
      contactId: recipient.contact_id,
      label: recipient.label,
      email: recipient.email,
    })),
  };
}

export function toApiSendInvoice(payload: SendInvoicePayload) {
  // undefined = all eligible (API default). [] must stay [] → API 422, not "all".
  if (payload.recipientKeys === undefined) {
    return {};
  }
  return { recipient_keys: payload.recipientKeys };
}

export function toApiSendInvoiceBatch(payload: SendInvoiceBatchPayload) {
  return {
    groups: payload.groups.map((group) => {
      const body: {
        invoice_ids: string[];
        payment_ids: string[];
        recipient_keys?: string[];
      } = {
        invoice_ids: group.invoiceIds ?? [],
        payment_ids: group.paymentIds ?? [],
      };
      if (group.recipientKeys !== undefined) {
        body.recipient_keys = group.recipientKeys;
      }
      return body;
    }),
  };
}

interface ApiSendInvoiceBatchGroupResult {
  group_key: string;
  client_id: string | null;
  status: string;
  error_message: string | null;
  error_code: string | null;
  invoice_ids: string[];
  payment_ids?: string[];
}

interface ApiSendInvoiceBatchSummary {
  clients_queued: number;
  clients_skipped: number;
  clients_failed: number;
  invoices_queued: number;
  payments_queued?: number;
}

interface ApiSendInvoiceBatchResult {
  batch_id: string;
  status: string;
  groups: ApiSendInvoiceBatchGroupResult[];
  summary: ApiSendInvoiceBatchSummary;
}

function mapSendInvoiceBatchGroupStatus(
  status: string,
): SendInvoiceBatchGroupStatus {
  if (status === "queued" || status === "failed" || status === "skipped") {
    return status;
  }
  return "failed";
}

function mapSendInvoiceBatchGroupResult(
  raw: ApiSendInvoiceBatchGroupResult,
): SendInvoiceBatchGroupResult {
  return {
    groupKey: raw.group_key,
    clientId: raw.client_id,
    status: mapSendInvoiceBatchGroupStatus(raw.status),
    errorMessage: raw.error_message,
    errorCode: raw.error_code,
    invoiceIds: raw.invoice_ids ?? [],
    paymentIds: raw.payment_ids ?? [],
  };
}

function mapSendInvoiceBatchSummary(
  raw: ApiSendInvoiceBatchSummary,
): SendInvoiceBatchSummary {
  return {
    clientsQueued: raw.clients_queued,
    clientsSkipped: raw.clients_skipped,
    clientsFailed: raw.clients_failed,
    invoicesQueued: raw.invoices_queued,
    paymentsQueued: raw.payments_queued ?? 0,
  };
}

export function mapSendInvoiceBatchResult(
  raw: unknown,
): SendInvoiceBatchResult {
  const data = raw as ApiSendInvoiceBatchResult;
  return {
    batchId: data.batch_id,
    status: "queued",
    groups: (data.groups ?? []).map(mapSendInvoiceBatchGroupResult),
    summary: mapSendInvoiceBatchSummary(
      data.summary ?? {
        clients_queued: 0,
        clients_skipped: 0,
        clients_failed: 0,
        invoices_queued: 0,
        payments_queued: 0,
      },
    ),
  };
}

interface ApiSendBatchPollGroup {
  group_key: string;
  client_id: string | null;
  status: string;
  error_code: string | null;
  error_message: string | null;
  invoice_ids: string[];
  payment_ids?: string[];
}

interface ApiSendBatchPollResult {
  batch_id: string;
  status: string;
  groups: ApiSendBatchPollGroup[];
}

function mapSendBatchPollStatus(status: string): SendBatchPollStatus {
  if (
    status === "queued" ||
    status === "processing" ||
    status === "completed" ||
    status === "completed_with_errors"
  ) {
    return status;
  }
  return "completed_with_errors";
}

function mapSendBatchPollGroupStatus(
  status: string,
): SendBatchPollGroupStatus {
  if (
    status === "queued" ||
    status === "processing" ||
    status === "sent" ||
    status === "failed" ||
    status === "skipped"
  ) {
    return status;
  }
  return "failed";
}

function mapSendBatchPollGroup(raw: ApiSendBatchPollGroup): SendBatchPollGroup {
  return {
    groupKey: raw.group_key,
    clientId: raw.client_id,
    status: mapSendBatchPollGroupStatus(raw.status),
    errorCode: raw.error_code,
    errorMessage: raw.error_message,
    invoiceIds: raw.invoice_ids ?? [],
    paymentIds: raw.payment_ids ?? [],
  };
}

export function mapSendBatchPollResult(raw: unknown): SendBatchPollResult {
  const data = raw as ApiSendBatchPollResult;
  return {
    batchId: data.batch_id,
    status: mapSendBatchPollStatus(data.status),
    groups: (data.groups ?? []).map(mapSendBatchPollGroup),
  };
}

interface ApiDispatchRelatedInvoice {
  id?: string;
  folio_label?: string;
}

interface ApiDispatchDocumentItem {
  document_kind: string;
  id: string;
  client_id: string | null;
  client_name: string | null;
  receiver_rfc: string;
  /** Opcional: razón social del receptor (título del grupo de respaldo). */
  receiver_name?: string | null;
  /** R1 = A — ausente en respuestas previas al criterio común. */
  shipping_client_source?: string | null;
  trip_client_name?: string | null;
  folio_label: string;
  amount: number | string;
  currency: string;
  stamped_at: string | null;
  dispatch_sent_at: string | null;
  group_key: string;
  related_invoices?: ApiDispatchRelatedInvoice[] | null;
  /** A4: serie-folio del REP timbrado («REP-30»); null → cae a `folio_label`. */
  rep_serie_folio?: string | null;
  how_it_sends?: string | null;
  billing_scheme_id?: string | null;
  billing_scheme_name?: string | null;
  next_cut_at?: string | null;
  last_dispatch_error?: string | null;
  last_dispatch?: {
    recipients?: unknown;
    failed_recipients?: unknown;
    origin?: unknown;
    actor_name?: unknown;
    result?: unknown;
    error_message?: unknown;
  } | null;
}

/** Valor desconocido o ausente → null (se trata como respuesta previa). */
export function mapShippingClientSource(
  raw: unknown,
): DispatchShippingClientSource | null {
  if (raw === "split_leg" || raw === "receiver" || raw === "trip_fallback") {
    return raw;
  }
  return null;
}

function mapOptionalTrimmedString(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function mapDispatchDocumentKind(raw: string): DispatchDocumentKind {
  return raw === "rep" ? "rep" : "invoice";
}

function mapHowItSends(
  raw: string | null | undefined,
): DispatchDocumentItem["howItSends"] {
  if (raw === "auto" || raw === "confirm") return raw;
  return "none";
}

function mapDispatchRelatedInvoices(
  raw: ApiDispatchRelatedInvoice[] | null | undefined,
): DispatchDocumentItem["relatedInvoices"] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw
    .filter((item): item is ApiDispatchRelatedInvoice & { id: string } =>
      Boolean(item?.id),
    )
    .map((item) => ({
      id: item.id,
      folioLabel: typeof item.folio_label === "string" ? item.folio_label : "",
    }));
}

/** A4 PUNTO DE MAPEO: `rep_serie_folio` tolerante (ausente/vacío → null). */
export function mapRepSerieFolio(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function mapEmailList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string") continue;
    const email = value.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

/** A1-F4 PUNTO DE MAPEO: `last_dispatch` (ausente/null → null). */
export function mapDispatchLastDispatch(
  raw: ApiDispatchDocumentItem["last_dispatch"],
): DispatchDocumentItem["lastDispatch"] {
  if (raw == null || typeof raw !== "object") return null;
  const origin =
    raw.origin === "period_run" ||
    raw.origin === "invoice" ||
    raw.origin === "pending_tab"
      ? raw.origin
      : "pending_tab";
  const result =
    raw.result === "sent" ||
    raw.result === "partial" ||
    raw.result === "failed"
      ? raw.result
      : "failed";
  return {
    recipients: mapEmailList(raw.recipients),
    failedRecipients: mapEmailList(raw.failed_recipients),
    origin,
    actorName: mapOptionalTrimmedString(raw.actor_name),
    result,
    errorMessage: mapOptionalTrimmedString(raw.error_message),
  };
}

export function mapDispatchDocumentItem(
  raw: unknown,
): DispatchDocumentItem {
  const data = raw as ApiDispatchDocumentItem;
  return {
    documentKind: mapDispatchDocumentKind(data.document_kind),
    id: data.id,
    clientId: data.client_id ?? null,
    clientName: data.client_name ?? null,
    receiverRfc: data.receiver_rfc,
    receiverName: mapOptionalTrimmedString(data.receiver_name),
    shippingClientSource: mapShippingClientSource(data.shipping_client_source),
    tripClientName: mapOptionalTrimmedString(data.trip_client_name),
    folioLabel: data.folio_label,
    repSerieFolio: mapRepSerieFolio(data.rep_serie_folio),
    amount: Number(data.amount ?? 0),
    currency: data.currency || "MXN",
    stampedAt: data.stamped_at ?? null,
    dispatchSentAt: data.dispatch_sent_at ?? null,
    groupKey: data.group_key,
    relatedInvoices: mapDispatchRelatedInvoices(data.related_invoices),
    howItSends: mapHowItSends(data.how_it_sends),
    billingSchemeId: data.billing_scheme_id ?? null,
    billingSchemeName: data.billing_scheme_name ?? null,
    nextCutAt: data.next_cut_at ?? null,
    lastDispatchError: data.last_dispatch_error ?? null,
    lastDispatch: mapDispatchLastDispatch(data.last_dispatch),
  };
}

export function mapCartaPorteReadiness(raw: unknown): CartaPorteReadiness {
  const data = (raw ?? {}) as Record<string, unknown>;
  const summaryRaw =
    (data.summary as Record<string, unknown> | undefined) ?? {};
  const issuesRaw = Array.isArray(data.issues) ? data.issues : [];

  return {
    applies: Boolean(data.applies),
    ready: Boolean(data.ready),
    summary: {
      stopsTotal: Number(
        summaryRaw.stops_total ?? summaryRaw.stopsTotal ?? 0,
      ),
      stopsReady: Number(
        summaryRaw.stops_ready ?? summaryRaw.stopsReady ?? 0,
      ),
      cargosTotal: Number(
        summaryRaw.cargos_total ?? summaryRaw.cargosTotal ?? 0,
      ),
      cargosReady: Number(
        summaryRaw.cargos_ready ?? summaryRaw.cargosReady ?? 0,
      ),
    },
    issues: issuesRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      const targetRaw =
        (row.target as Record<string, unknown> | undefined) ?? {};
      const kindRaw = String(targetRaw.kind ?? "route");
      const kind: CartaPorteReadiness["issues"][number]["target"]["kind"] =
        kindRaw === "stop" ||
        kindRaw === "cargo" ||
        kindRaw === "vehicle" ||
        kindRaw === "driver" ||
        kindRaw === "route"
          ? kindRaw
          : "route";
      const actionRaw = row.action;
      // K-1: aliases form_stop_fiscal / open_stop_fiscal → fix_stop_fiscal.
      const normalizedActionRaw =
        actionRaw === "form_stop_fiscal" || actionRaw === "open_stop_fiscal"
          ? "fix_stop_fiscal"
          : actionRaw;
      const action: CartaPorteReadiness["issues"][number]["action"] =
        normalizedActionRaw === undefined
          ? undefined
          : normalizedActionRaw === null
            ? null
            : normalizedActionRaw === "open_trip_tab" ||
                normalizedActionRaw === "fix_stop_fiscal" ||
                normalizedActionRaw === "form_cargo_fiscal" ||
                normalizedActionRaw === "form_fleet_fiscal" ||
                normalizedActionRaw === "form_amount_fiscal"
              ? normalizedActionRaw
              : // Desconocido: null (sin CTA). No mapear a undefined (= open_trip_tab).
                null;
      return {
        code: String(row.code ?? ""),
        message: String(row.message ?? ""),
        target: {
          kind,
          id:
            targetRaw.id == null || targetRaw.id === ""
              ? null
              : String(targetRaw.id),
          label:
            targetRaw.label == null || targetRaw.label === ""
              ? null
              : String(targetRaw.label),
        },
        ...(action !== undefined ? { action } : {}),
      };
    }),
  };
}

export function mapStampingReadiness(raw: unknown): StampingReadiness {
  const data = (raw ?? {}) as Record<string, unknown>;
  const preparationRaw =
    (data.preparation as Record<string, unknown> | undefined) ?? {};
  const stampsRaw = data.stamps as Record<string, unknown> | null | undefined;

  return {
    preparation: {
      identity: String(preparationRaw.identity ?? "pending") as StampingReadiness["preparation"]["identity"],
      certificate: String(
        preparationRaw.certificate ?? "missing",
      ) as StampingReadiness["preparation"]["certificate"],
      certificateDaysRemaining:
        preparationRaw.certificate_days_remaining == null &&
        preparationRaw.certificateDaysRemaining == null
          ? null
          : Number(
              preparationRaw.certificate_days_remaining ??
                preparationRaw.certificateDaysRemaining,
            ),
      numbering: String(
        preparationRaw.numbering ?? "pending",
      ) as StampingReadiness["preparation"]["numbering"],
      finkokEmitter: String(
        preparationRaw.finkok_emitter ?? preparationRaw.finkokEmitter ?? "n/a",
      ) as StampingReadiness["preparation"]["finkokEmitter"],
      pacPing: String(
        preparationRaw.pac_ping ?? preparationRaw.pacPing ?? "unknown",
      ) as StampingReadiness["preparation"]["pacPing"],
    },
    stamps:
      stampsRaw == null
        ? null
        : {
            included: Number(stampsRaw.included ?? 0),
            used: Number(stampsRaw.used ?? 0),
            overage: Number(stampsRaw.overage ?? 0),
            prepaidRemaining: Number(
              stampsRaw.prepaid_remaining ?? stampsRaw.prepaidRemaining ?? 0,
            ),
            periodEnd: String(stampsRaw.period_end ?? stampsRaw.periodEnd ?? ""),
            blocksStamping: Boolean(
              stampsRaw.blocks_stamping ?? stampsRaw.blocksStamping,
            ),
          },
    canStamp: Boolean(data.can_stamp ?? data.canStamp),
    testMode: Boolean(data.test_mode ?? data.testMode),
    blockReasons: Array.isArray(data.block_reasons)
      ? data.block_reasons.map((r) => String(r))
      : Array.isArray(data.blockReasons)
        ? data.blockReasons.map((r) => String(r))
        : [],
  };
}
