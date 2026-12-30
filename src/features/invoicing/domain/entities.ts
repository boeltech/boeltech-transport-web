/**
 * Invoicing Domain Entities
 * Clean Architecture - Domain Layer
 *
 * Tipos e interfaces del módulo de facturación.
 * Sin dependencias de infraestructura.
 */

// ============================================================================
// ENUMS
// ============================================================================

export type InvoiceStatus =
  | "draft"
  | "stamping"
  | "stamped"
  | "cancellation_pending"
  | "cancelled";

/** FA10 / X12 — glosario staff: estado «Vigente» (no «Emitida» / «Timbrada»). */
export const InvoiceStatusLabels: Record<InvoiceStatus, string> = {
  draft: "Borrador",
  stamping: "Timbrando…",
  stamped: "Vigente",
  cancellation_pending: "En cancelación",
  cancelled: "Cancelada ante el SAT",
};

/**
 * F0 D.8 — fase de cobranza PUE (`pue_collection`).
 * `deadline` es el límite de la primera PUE de la cadena; `deadlineFromOriginal`, si viene de una
 * factura a la que esta sustituye (HS-51).
 */
export type PueCollectionPhase =
  | { readonly phase: "ok" }
  | {
      readonly phase: "in_term";
      /** Ausente si el API es anterior a HS-51: no se afirma plazo. */
      readonly deadline?: string;
      readonly deadlineFromOriginal?: boolean;
    }
  | {
      readonly phase: "approaching";
      readonly deadline: string;
      readonly deadlineFromOriginal?: boolean;
      readonly daysRemaining: number;
    }
  | {
      readonly phase: "overdue_unpaid";
      readonly deadline: string;
      readonly deadlineFromOriginal?: boolean;
    };

/** R4 — lugar del dato rechazado. */
export type InvoiceStampFieldRef =
  | { readonly kind: "receptor" }
  | { readonly kind: "stop"; readonly stopId: string | null }
  | { readonly kind: "issuer" };

/** F0/F1 — último rechazo de timbrado (`last_stamp_error`). */
export interface InvoiceLastStampError {
  readonly code: string | null;
  readonly message: string | null;
  readonly pacCode: string | null;
  readonly hint: string | null;
  /** ADR-0113 F1 — MensajeIncidencia sanitizado (`sat_message_safe`); nunca SOAP. */
  readonly satMessageSafe?: string | null;
  readonly at: string | null;
  readonly by?: string | null;
  readonly byName?: string | null;
  readonly stopId?: string | null;
  readonly fieldRef?: InvoiceStampFieldRef | null;
}

/** R4 — intento de timbrado. */
export type InvoiceStampAttemptOutcome =
  | "rejected"
  | "no_response"
  | "stamped";

export interface InvoiceStampAttempt {
  readonly id: string;
  readonly attemptedAt: string;
  readonly attemptedBy: string | null;
  readonly attemptedByName: string | null;
  readonly outcome: InvoiceStampAttemptOutcome;
  readonly satCode: string | null;
  readonly pacCode: string | null;
  readonly pacMessage: string | null;
  readonly fieldRef: InvoiceStampFieldRef | null;
}

/** R5 — evento de timeline del detalle. */
export type InvoiceTimelineEventType =
  | "draft_created"
  | "stamp_attempt"
  | "stamped"
  | "email_sent"
  | "email_failed"
  | "payment_registered"
  | "rep_stamped"
  | "cancellation_requested"
  | "cancelled"
  | "substituted_by"
  | "substitutes";

export interface InvoiceTimelineEvent {
  readonly type: InvoiceTimelineEventType;
  readonly at: string;
  readonly by: string | null;
  readonly byName: string | null;
  readonly detail?: Record<string, unknown> | null;
}

/** M2-0 — desenlace de consultar al PAC un timbrado colgado. */
export type ConsultPacOutcome = "stamped" | "released_to_draft" | "unresponsive";

/** F0 D.2 X8 — POST /invoices/:id/consult-pac. */
export interface ConsultPacResult {
  readonly invoice: Invoice;
  readonly recovered: boolean;
  readonly pacMessage: string | null;
  /**
   * `null` con una API anterior a M2-0 (sin `outcome`): solo se sabe `recovered`.
   */
  readonly outcome: ConsultPacOutcome | null;
  /** Solo es `true` con `outcome` explícito; una API anterior nunca ofrece reintentar. */
  readonly canRetryStamp: boolean;
  readonly retryAfterSeconds: number | null;
}

/** F0 D.2 X7 — POST /invoices/:id/sat-status. */
export interface SatStatusResult {
  readonly invoice: Invoice;
  readonly satStatus: string;
  readonly cancellable: boolean | null;
  readonly cancellationStatus: string | null;
  readonly rawCode: string | null;
  readonly message: string;
  readonly syncedToCancelled: boolean;
  /** Lectura del SAT (`sat_reading`); ausente con API previa al sub-estado. */
  readonly satReading?: string | null;
  /** Estado local que quedó tras la consulta; ausente con API previa. */
  readonly outcome?: "cancelled" | "pending_receiver" | "no_change" | null;
  readonly satState?: SatCancellationSatState | null;
}

/** Sub-estado SAT de `pending_receiver` (detalle `sat_cancellation_sat_state`). */
export type SatCancellationSatState = "in_process" | "unconfirmed" | "rejected";

/** F0 D.2 X9 — GET /invoices/:id/cancellation-receipt. */
export interface CancellationReceipt {
  readonly contentType: string;
  readonly contentBase64: string;
  readonly filename: string;
}

// ============================================================================
// ENTITIES
// ============================================================================

/** GET invoice: hijo activo de sustitución (cancel original pendiente o timbre sin confirmar). */
export interface ActiveReplacementSummary {
  readonly id: string;
  readonly serie: string;
  readonly folio: number;
  readonly cfdiUuid: string | null;
  /** T-4 — estado del hijo. Reintento de cancelación solo si es `stamped`. */
  readonly status: InvoiceStatus;
}

/** A1-F3 / C.2 — grupo CfdiRelacionados del XML timbrado. */
export interface InvoiceCfdiMetaRelacionados {
  readonly tipoRelacion: string;
  readonly uuids: readonly string[];
}

/**
 * A1-F3 / C.2 — meta del CFDI timbrado para Expediente (`cfdi_meta` del detalle).
 * `null` cuando la factura no tiene XML timbrado.
 */
export interface InvoiceCfdiMeta {
  readonly version: string | null;
  readonly tipoComprobante: string | null;
  readonly complementoCartaPorte: string | null;
  readonly idCcp: string | null;
  readonly noCertificadoSat: string | null;
  readonly noCertificadoEmisor: string | null;
  readonly cfdiRelacionados: readonly InvoiceCfdiMetaRelacionados[];
}

/** HS-18: qué pasará con la tarifa del viaje si se elimina el borrador. */
export interface TripRateOnDelete {
  readonly tripId: string;
  readonly currentRate: number;
  readonly previousRate: number | null;
  readonly willRestore: boolean;
  readonly reason:
    | "restored"
    | "not_changed"
    | "trip_cancelled"
    | "changed_later"
    | "closed_with_rate";
}

export interface Invoice {
  readonly id: string;
  readonly tenantId: string;
  // Foliación
  readonly serie: string;
  readonly folio: number;
  readonly cfdiUuid: string | null;
  /**
   * A1-F3 — atributos del XML timbrado (Expediente).
   * `null` sin XML; `undefined` si la API aún no envía el campo.
   */
  readonly cfdiMeta?: InvoiceCfdiMeta | null;
  readonly invoiceType: "ingreso" | "pago";
  readonly parentInvoiceId: string | null;
  /**
   * GET invoice: reemplazo activo (`status <> cancelled`) o `null`.
   * Señal de sustitución parcial (sustituta OK / original sin cancelar).
   */
  readonly activeReplacement: ActiveReplacementSummary | null;
  /** Solo en el detalle de un borrador; `null` si no aplica o el API es anterior. */
  readonly tripRateOnDelete?: TripRateOnDelete | null;
  // Emisor
  readonly issuerRfc: string;
  readonly issuerName: string;
  readonly issuerTaxRegime: string;
  readonly issueLocation: string;
  // Receptor
  readonly receiverRfc: string;
  readonly receiverName: string;
  readonly cfdiUsage: string;
  readonly receiverTaxRegime: string;
  readonly receiverPostalCode: string;
  // CFDI
  readonly issuedAt: string;
  readonly paymentForm: string;
  readonly paymentMethod: string;
  readonly currency: string;
  readonly exchangeRate: number;
  // Importes
  readonly subtotal: number;
  readonly discount: number;
  readonly totalTax: number;
  readonly retainedTax: number;
  readonly total: number;
  // Estado
  readonly status: InvoiceStatus;
  /** F0/F7 D.9 — estados de pago portal (solo actor client). */
  readonly portalPaymentStatus?:
    | "por_pagar"
    | "vencida"
    | "pagada"
    | "cancelada"
    | null;
  /** Cierre V5 A3 — vencimiento calendario `YYYY-MM-DD` (PPD); null si no aplica / API sin campo. */
  readonly dueDate?: string | null;
  readonly satCancellationStatus: string;
  readonly satCancellationMessage: string | null;
  readonly satCancellationUpdatedAt: string | null;
  /**
   * Código del último SOAP de cancelación ya terminado (`708`).
   * Ausente o null en el resto de los casos.
   */
  readonly satCancellationAttemptCode?: string | null;
  /**
   * `true` solo si el detalle permite reintentar la cancelación en `requesting`.
   * Ausente o `false` deja el CTA deshabilitado.
   */
  readonly cancellationReclaimAllowed?: boolean;
  /**
   * Sub-estado SAT en `pending_receiver`; null en otros estados o filas viejas.
   * Ausente (undefined) con API previa al sub-estado.
   */
  readonly satCancellationSatState?: SatCancellationSatState | null;
  /** Último envío de la solicitud de cancelación (ISO). */
  readonly satCancellationRequestedAt?: string | null;
  /** Última consulta del estado SAT (ISO). */
  readonly satCancellationCheckedAt?: string | null;
  /**
   * Pista del API: se puede reenviar la solicitud desde `pending_receiver`.
   * Ausente (undefined) con API previa: la UI se comporta como antes.
   */
  readonly cancellationResendAllowed?: boolean;
  readonly pacProvider: string | null;
  readonly xmlContent: string | null;
  readonly hasStampedXml: boolean;
  readonly qrCode: string | null;
  readonly pdfUrl: string | null;
  readonly stampedAt: string | null;
  /** Primera vez enviada por correo al cliente (envío unitario o corrida). */
  readonly dispatchSentAt: string | null;
  /** ADR-0083 — último ítem de corrida scheduled (detalle). */
  readonly autoDispatch?: {
    enabledForClient: boolean;
    lastScheduledRunId: string | null;
    lastItemStatus: string | null;
    lastError: string | null;
  } | null;
  // Cancelación
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
  readonly cancellationCode: string | null;
  readonly replacementCfdiUuid: string | null;
  // Notas (O8 interna · O7 cliente)
  readonly notes: string | null;
  /** Nota para el cliente (O7): PDF/portal; nunca XML. */
  readonly customerNotes: string | null;
  // Viajes vinculados
  readonly trips: InvoiceTripRef[];
  /** Partidas CFDI (ADR-0061). */
  readonly concepts: InvoiceConcept[];
  // Pagos
  readonly payments: Payment[];
  readonly totalPaid: number;
  readonly balanceDue: number;
  /** API (getById): si aplica sustitución transaccional Fase 5. */
  readonly canSubstituteInvoice?: boolean;
  /**
   * API (getById): si se puede cancelar / solicitar cancelación.
   * `false` con cobros aplicados (`INVOICE_HAS_PAYMENTS`).
   */
  readonly canCancelInvoice?: boolean;
  /** F0 D.8 — null si no PUE / no stamped. */
  readonly pueCollection: PueCollectionPhase | null;
  /** Presente cuando el PAC/SAT rechazó un intento de timbrado. */
  readonly lastStampError: InvoiceLastStampError | null;
  /** R4 — historial de intentos de timbrado. */
  readonly stampAttempts?: readonly InvoiceStampAttempt[];
  /** R5 — línea de tiempo (solo staff). */
  readonly timeline?: readonly InvoiceTimelineEvent[];
  // Auditoría
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  /** Nombre completo del usuario creador (LEFT JOIN users). */
  readonly createdByName: string | null;
  /** Nombre completo del usuario que realizó la última actualización. */
  readonly updatedByName: string | null;
}

export interface InvoiceListItem {
  readonly id: string;
  readonly tenantId: string;
  readonly serie: string;
  readonly folio: number;
  readonly cfdiUuid: string | null;
  readonly receiverRfc: string;
  readonly receiverName: string;
  /** Cliente comercial vinculado (listados de envío / filtros). */
  readonly clientId: string | null;
  readonly clientName: string | null;
  readonly issuedAt: string;
  readonly paymentForm: string;
  readonly paymentMethod: string;
  readonly currency: string;
  readonly subtotal: number;
  readonly totalTax: number;
  readonly total: number;
  readonly status: InvoiceStatus;
  readonly satCancellationStatus: string;
  readonly satCancellationMessage: string | null;
  readonly stampedAt: string | null;
  /** Primera vez enviada por correo (solo facturas timbradas). */
  readonly dispatchSentAt: string | null;
  /** ADR-0083 — último ítem de corrida scheduled (listado). */
  readonly autoDispatch?: {
    enabledForClient: boolean;
    lastScheduledRunId: string | null;
    lastItemStatus: string | null;
    lastError: string | null;
  } | null;
  readonly tripCount: number;
  readonly tripCodes: string[];
  readonly totalPaid: number;
  readonly balanceDue: number;
  readonly createdAt: string;
  readonly createdByName: string | null;
}

export type InvoiceBillingScope =
  | "primary_transport"
  | "accessory"
  | "false_trip"
  | "split_share";

/** ADR-0079: accesoria y falso no llevan flete ni Carta Porte. `split_share` SÍ lleva flete. */
export function isServiceOnlyBillingScope(
  scope: InvoiceBillingScope | null | undefined,
): boolean {
  return scope === "accessory" || scope === "false_trip";
}

export function parseInvoiceBillingScope(
  raw: string | null | undefined,
): InvoiceBillingScope {
  if (
    raw === "accessory" ||
    raw === "false_trip" ||
    raw === "split_share"
  ) {
    return raw;
  }
  return "primary_transport";
}

export interface InvoiceTripRef {
  readonly tripId: string;
  readonly tripCode: string;
  readonly clientName: string;
  readonly scheduledDeparture: string;
  /** Resumen de ruta (alineado al listado de viajes). */
  readonly originCity: string;
  readonly originState: string | null;
  readonly destinationCity: string;
  readonly destinationState: string | null;
  /** Tarifa base del viaje (`trips.base_rate`); null si el API no la entrega al rol. */
  readonly baseRate: number | null;
  /** ADR-0068 / ADR-0081: rol del vínculo viaje↔factura. */
  readonly billingScope: InvoiceBillingScope;
  /** ADR-0081: porción del reparto (solo split_share). */
  readonly splitLegId?: string | null;
  /** ADR-0081: esta factura porta Carta Porte. */
  readonly attachCartaPorte?: boolean;
  /** ADR-0081: % de la porción en el acuerdo (si el API lo envía). */
  readonly sharePercent?: number | null;
}

export type InvoiceLineConceptType = "flete" | "service";

export interface InvoiceConcept {
  readonly id?: string;
  readonly sortOrder?: number;
  readonly conceptType: InvoiceLineConceptType;
  readonly serviceConceptId?: string;
  readonly claveProdServ: string;
  readonly claveUnidad: string;
  readonly unidad: string;
  readonly description: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly amount: number;
  readonly objectImp: "01" | "02" | "03" | "04";
  readonly ivaRate?: number;
  readonly retainedIvaRate?: number;
  readonly ivaFactor?: "Tasa" | "Exento";
  readonly ivaAmount?: number;
  readonly retainedIvaAmount?: number;
}

// ============================================================================
// PAYMENTS
// ============================================================================

export type RepStatus =
  | "not_required"
  | "pending"
  | "stamped"
  | "failed"
  | "restamp_pending"
  | "cancelling"
  | "cancelled";

export interface Payment {
  readonly id: string;
  readonly invoiceId: string;
  readonly amount: number;
  readonly currency: string;
  readonly exchangeRate: number;
  readonly amountMxn: number;
  readonly paymentDate: string;
  readonly paymentTime: string;
  readonly paymentForm: string;
  readonly paymentFormName: string | null;
  readonly reference: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly createdByName: string | null;
  /** UUID del CFDI complemento REP (tipo P), si se timbró. */
  readonly repCfdiUuid: string | null;
  readonly repStampedAt: string | null;
  /** Primer envío por correo del REP (`payments.rep_dispatch_sent_at`). */
  readonly repDispatchSentAt: string | null;
  readonly repStatus: RepStatus;
  readonly repAttempts: number;
  readonly repLastError: string | null;
  readonly hasRepXml: boolean;
  readonly repNumParcialidad: number | null;
  readonly repImpSaldoAnt: number | null;
  readonly repImpSaldoInsoluto: number | null;
  readonly repImpPagado: number | null;
  /** Última corrección del complemento. Ausente en respuestas anteriores. */
  readonly repCorrection?: RepCorrection | null;
}

// ============================================================================
// INVOICE PREFILL
// ============================================================================

export interface InvoicePrefill {
  readonly issuerRfc: string;
  readonly issuerName: string;
  readonly issuerTaxRegime: string;
  readonly issueLocation: string;
  readonly receiverRfc: string;
  readonly receiverName: string;
  readonly receiverTaxRegime: string;
  readonly receiverPostalCode: string;
  readonly cfdiUsage: string;
  readonly serie: string;
  readonly paymentForm: string;
  readonly paymentMethod: string;
  readonly currency: string;
  readonly subtotal: number;
  readonly taxRate: number;
  readonly totalTax: number;
  readonly retainedTax: number;
  readonly retainedTaxRate: number;
  readonly total: number;
  readonly clientType: string;
  readonly tripId: string;
  readonly tripCode: string;
  readonly suggestedConcepts: InvoiceConcept[];
  /** ADR-0081 */
  readonly billingScope?: InvoiceBillingScope;
  readonly splitLegId?: string | null;
  readonly attachCartaPorte?: boolean;
  readonly sharePercent?: number | null;
}

// ============================================================================
// PAGINATION
// ============================================================================

export interface InvoicePagination {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface PaginatedInvoices {
  readonly data: InvoiceListItem[];
  readonly pagination: InvoicePagination;
}

// ============================================================================
// PAYLOADS (for API calls)
// ============================================================================

export interface CreateInvoicePayload {
  tripIds: string[];
  /** ADR-0068: default primary_transport. */
  billingScope?: InvoiceBillingScope;
  /** ADR-0081: requerido si billingScope=split_share. */
  splitLegId?: string;
  /** ADR-0081: adjuntar Carta Porte en esta factura (split_share). */
  attachCartaPorte?: boolean;
  receiverRfc: string;
  receiverName: string;
  cfdiUsage: string;
  receiverTaxRegime: string;
  receiverPostalCode: string;
  paymentForm: string;
  paymentMethod: string;
  currency: string;
  exchangeRate?: number;
  concepts?: InvoiceConcept[];
  subtotal: number;
  discount?: number;
  totalTax: number;
  retainedTax?: number;
  total: number;
  notes?: string;
  /** Nota para el cliente (O7). */
  customerNotes?: string;
  /** F0 D.10 / X4=A — create+stamp atómico. Omit/`false` = borrador. */
  stamp?: boolean;
  /** F0 D.6 / X18 — actualizar ficha del cliente con el receptor. */
  propagateReceiverToClient?: boolean;
}

export interface UpdateInvoicePayload {
  receiverRfc?: string;
  receiverName?: string;
  cfdiUsage?: string;
  receiverTaxRegime?: string;
  receiverPostalCode?: string;
  paymentForm?: string;
  paymentMethod?: string;
  currency?: string;
  exchangeRate?: number;
  concepts?: InvoiceConcept[];
  subtotal?: number;
  discount?: number;
  totalTax?: number;
  retainedTax?: number;
  total?: number;
  notes?: string | null;
  /** Nota para el cliente (O7); null limpia. */
  customerNotes?: string | null;
  /** F0 D.6 / X18 — actualizar ficha del cliente con el receptor. */
  propagateReceiverToClient?: boolean;
}

export interface CancelInvoicePayload {
  cancellationReason: string;
  cancellationCode: string;
  replacementCfdiUuid?: string;
}

export interface PaymentAllocationPayload {
  readonly ingressInvoiceId: string;
  readonly amount: number;
}

import type { CreateTripStopAddressInput } from "@boeltech/cfdi-domain/validadores/address";
import type { RepCorrection } from "@shared/rep-correction";

export interface TripCorrectionEntry {
  readonly tripId: string;
  readonly stopId?: string;
  readonly rfcRemitenteDestinatario?: string;
  readonly nombreRemitenteDestinatario?: string;
  readonly driverId?: string;
  readonly vehicleId?: string;
  readonly addressId?: string;
  readonly stopAddress?: CreateTripStopAddressInput;
  /** C2 — entrada `cargo` snake_case del paquete (alta o patch). */
  readonly cargo?: Record<string, unknown>;
  readonly reason: string;
  readonly propagateToClient?: boolean;
}

export interface SubstituteStampedInvoiceCorrections {
  readonly receiverRfc?: string;
  readonly receiverName?: string;
  readonly receiverTaxRegime?: string;
  readonly receiverPostalCode?: string;
  readonly cfdiUsage?: string;
  readonly paymentForm?: string;
  readonly paymentMethod?: "PUE" | "PPD";
  readonly subtotal?: number;
  readonly discount?: number;
  readonly totalTax?: number;
  readonly retainedTax?: number;
  readonly total?: number;
  /** Snapshot completo de partidas del sustituto (ADR-0061 x ADR-0051 §6.1). */
  readonly concepts?: InvoiceConcept[];
  readonly tripCorrections?: TripCorrectionEntry[];
  readonly propagateReceiverToClient?: boolean;
}

export interface SubstituteStampedInvoicePayload {
  readonly cancellationReason: string;
  readonly notes?: string;
  /** Nota para el cliente (O7) de la factura de reemplazo. */
  readonly customerNotes?: string;
  readonly corrections?: SubstituteStampedInvoiceCorrections;
}

/** Body PATCH `/invoices/:id/internal-notes` (post-timbre, solo O8). */
export interface UpdateInternalNotesPayload {
  readonly notes: string | null;
}

export interface SubstituteStampedInvoiceResult {
  readonly replacement: Invoice;
  readonly original: Invoice;
}

export type InvoiceSendRecipientKind = "billing_email" | "contact";

export interface InvoiceSendRecipient {
  readonly key: string;
  readonly kind: InvoiceSendRecipientKind;
  readonly contactId?: string;
  readonly label: string;
  readonly email: string;
}

export interface InvoiceSendRecipients {
  readonly clientId: string;
  readonly clientName: string;
  readonly recipients: InvoiceSendRecipient[];
  /**
   * Factura global a público en general (api `is_global_invoice`). Sin
   * destinatarios no queda pendiente de envío (D9, pedido
   * 2026-12-05-enviar-cliente-sin-destinatarios). REP: siempre `false`.
   */
  readonly isGlobalInvoice: boolean;
}

export interface SendInvoicePayload {
  readonly recipientKeys?: string[];
}

/** Un grupo-cliente para POST /invoices/send-batch (digest ADR-0082 / P1 tipado). */
export interface SendInvoiceBatchGroupPayload {
  readonly invoiceIds?: string[];
  readonly paymentIds?: string[];
  readonly recipientKeys?: string[];
}

export interface SendInvoiceBatchPayload {
  readonly groups: SendInvoiceBatchGroupPayload[];
}

/** Ack 202 sync outcome per group — no `sent` until post-process (F2′/F4′). */
export type SendInvoiceBatchGroupStatus = "queued" | "failed" | "skipped";

export interface SendInvoiceBatchGroupResult {
  readonly groupKey: string;
  readonly clientId: string | null;
  readonly status: SendInvoiceBatchGroupStatus;
  readonly errorMessage: string | null;
  readonly errorCode: string | null;
  readonly invoiceIds: string[];
  readonly paymentIds: string[];
}

export interface SendInvoiceBatchSummary {
  readonly clientsQueued: number;
  readonly clientsSkipped: number;
  readonly clientsFailed: number;
  readonly invoicesQueued: number;
  readonly paymentsQueued: number;
}

/** POST /invoices/send-batch and unitario send — 202 Accepted (TEC §E.1/E.2). */
export interface SendInvoiceBatchResult {
  readonly batchId: string;
  readonly status: "queued";
  readonly groups: SendInvoiceBatchGroupResult[];
  readonly summary: SendInvoiceBatchSummary;
}

/** GET /invoices/send-batches/:batchId — poll status (TEC §E.3). */
export type SendBatchPollStatus =
  | "queued"
  | "processing"
  | "completed"
  | "completed_with_errors";

export type SendBatchPollGroupStatus =
  | "queued"
  | "processing"
  | "sent"
  | "failed"
  | "skipped";

export interface SendBatchPollGroup {
  readonly groupKey: string;
  readonly clientId: string | null;
  readonly status: SendBatchPollGroupStatus;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly invoiceIds: string[];
  readonly paymentIds: string[];
}

export interface SendBatchPollResult {
  readonly batchId: string;
  readonly status: SendBatchPollStatus;
  readonly groups: SendBatchPollGroup[];
}

// ============================================================================
// DISPATCH DOCUMENTS (P1 workbench tipado — GET /invoices/dispatch-documents)
// ============================================================================

export type DispatchDocumentKindFilter = "all" | "invoice" | "rep";
export type DispatchDocumentBucket = "pending" | "sent";
export type DispatchDocumentKind = "invoice" | "rep";
/** F0 D.4 — «Cómo sale» por tipo de documento. */
export type DispatchHowItSends = "auto" | "confirm" | "none";

/** A1-F4 / handoff-tec-a1 §C.3 — origen del último envío. */
export type DispatchLastOrigin = "period_run" | "invoice" | "pending_tab";

/** A1-F4 — resultado del último envío. */
export type DispatchLastResult = "sent" | "partial" | "failed";

/** A1-F4 — bloque aditivo en filas del bucket `sent`. */
export interface DispatchLastDispatch {
  readonly recipients: readonly string[];
  readonly failedRecipients: readonly string[];
  readonly origin: DispatchLastOrigin;
  readonly actorName: string | null;
  readonly result: DispatchLastResult;
  readonly errorMessage: string | null;
}

/**
 * R1 = A — de dónde sale el «cliente de envío» del documento:
 * pierna del prorrateo, cliente del padrón con RFC = receptor, o respaldo al
 * cliente del viaje (receptor fuera del padrón o RFC genérico).
 */
export type DispatchShippingClientSource =
  | "split_leg"
  | "receiver"
  | "trip_fallback";

/** Factura de ingreso ligada a un REP (G1 / F1 UI). */
export interface DispatchRelatedInvoice {
  readonly id: string;
  readonly folioLabel: string;
}

/** Fila tipada del listado unificado Por enviar · Enviados. */
export interface DispatchDocumentItem {
  readonly documentKind: DispatchDocumentKind;
  /** invoice_id | payment_id según documentKind */
  readonly id: string;
  /** Cliente de envío (R1 = A); no necesariamente el cliente del viaje. */
  readonly clientId: string | null;
  readonly clientName: string | null;
  readonly receiverRfc: string;
  /**
   * Razón social del receptor (`receiver_name`), si el API la manda.
   * Ausente → null; el grupo de respaldo muestra solo el RFC.
   */
  readonly receiverName?: string | null;
  /** Origen del cliente de envío; null/ausente = respuesta previa (como hasta hoy). */
  readonly shippingClientSource?: DispatchShippingClientSource | null;
  /** Nombre del cliente del viaje (informativo para el aviso de respaldo). */
  readonly tripClientName?: string | null;
  readonly folioLabel: string;
  /** A4: serie-folio legible del REP timbrado; null → usar `folioLabel`. */
  readonly repSerieFolio?: string | null;
  readonly amount: number;
  readonly currency: string;
  readonly stampedAt: string | null;
  /** invoices.dispatch_sent_at | payments.rep_dispatch_sent_at */
  readonly dispatchSentAt: string | null;
  /**
   * client UUID, `fallback:{clientId}:{RFC}` (respaldo con receptor fuera del
   * padrón) o `rfc:{RFC}` (paridad send-batch).
   */
  readonly groupKey: string;
  /**
   * Ingresos ligados al REP (`related_invoices` API). Invoice → `[]`.
   * Ausente en payload viejo → mapper default `[]`. UI F1 no inventa vínculo.
   */
  readonly relatedInvoices: ReadonlyArray<DispatchRelatedInvoice>;
  /** F0 D.4 — «Cómo sale». */
  readonly howItSends: DispatchHowItSends;
  readonly billingSchemeId: string | null;
  readonly billingSchemeName: string | null;
  /** Día civil CDMX del próximo corte (YYYY-MM-DD) o null. */
  readonly nextCutAt: string | null;
  /** Causa de rebote; fallidos vuelven a Por enviar. */
  readonly lastDispatchError: string | null;
  /**
   * A1-F4 — último envío (destinatarios, origen, resultado). Solo en `bucket=sent`;
   * `null` si no hay rastro.
   */
  readonly lastDispatch: DispatchLastDispatch | null;
}

export interface DispatchDocumentsFilters {
  readonly bucket: DispatchDocumentBucket;
  readonly documentKind?: DispatchDocumentKindFilter;
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly search?: string;
  readonly page?: number;
  readonly limit?: number;
  /**
   * A1-F4 — mes civil CDMX `YYYY-MM` sobre `dispatch_sent_at` (solo bucket `sent`).
   */
  readonly month?: string;
  /** F0 D.4 — filtro opcional por modo de salida. */
  readonly howItSends?: DispatchHowItSends;
}

export interface PaginatedDispatchDocuments {
  readonly data: DispatchDocumentItem[];
  readonly pagination: InvoicePagination;
}

export interface CreatePaymentPayload {
  amount: number;
  currency?: string;
  exchangeRate?: number;
  paymentDate: string;
  paymentTime?: string;
  paymentForm: string;
  reference?: string;
  notes?: string;
  /** Opcional; si se omite y hay REP, la API aplica el monto a la factura actual. */
  allocations?: PaymentAllocationPayload[];
  confirmChainRepair?: boolean;
}

export type InvoiceEmailDispatchFilter = "unsent" | "sent";

export type InvoiceCobroFilter = "pue_sin_cobro";

export interface InvoiceFilters {
  status?: InvoiceStatus;
  /** Staff: facturas cuyos viajes tienen este client_id (wizard Enviar facturas). */
  clientId?: string;
  /**
   * Filtro de envío por correo (GET /invoices?email_dispatch=).
   * `unsent` = timbradas sin dispatch_sent_at; `sent` = ya enviadas.
   */
  emailDispatch?: InvoiceEmailDispatchFilter;
  /** F0 D.8 — GET /invoices?cobro=pue_sin_cobro */
  cobro?: InvoiceCobroFilter;
  receiverRfc?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}
