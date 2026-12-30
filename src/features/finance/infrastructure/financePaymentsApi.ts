import { apiClient } from "@shared/api";
import { mapRepCorrection } from "@shared/rep-correction";
import type {
  FinanceInvoiceListItem,
  FinanceInvoicePagination,
  FinanceOpenPpdSummary,
  FinancePayment,
  FinanceRepErrorKind,
  FinanceRepExceptionItem,
  FinanceRepLiveStatus,
  FinanceRepStatusItem,
  FinanceRepWaitReason,
  PaginatedFinanceInvoices,
  PaginatedFinanceRepExceptions,
} from "@features/finance/domain";

export const OPEN_PPD_INVOICES_PAGE_SIZE = 50;

export type CobrosApiBucket = "open" | "partial";

export interface GetOpenPpdInvoicesParams {
  clientId?: string | null;
  receiverRfc?: string | null;
  search?: string | null;
  cobrosBucket?: CobrosApiBucket | null;
  page?: number;
  limit?: number;
}

export interface GetOpenPpdSummaryParams {
  receiverRfc?: string | null;
  search?: string | null;
}

export interface FinancePaymentAllocationPayload {
  ingressInvoiceId: string;
  amount: number;
}

export interface RegisterFinancePaymentPayload {
  receiverRfc: string;
  amount: number;
  currency?: string;
  exchangeRate?: number;
  paymentDate: string;
  paymentTime?: string;
  paymentForm: string;
  reference?: string;
  notes?: string;
  confirmChainRepair?: boolean;
  /**
   * UUID estable por intento de captura (retry / chain-repair / doble click).
   * Hit 200 / create 201 / conflict 409 `PAYMENT_IDEMPOTENCY_CONFLICT`.
   */
  idempotencyKey?: string;
  /** Cobros iguales que la persona ya vio y decidió repetir. */
  confirmedDuplicatePaymentIds?: readonly string[];
  allocations: FinancePaymentAllocationPayload[];
}

export const PAYMENT_POSSIBLE_DUPLICATE_CODE = "PAYMENT_POSSIBLE_DUPLICATE";

export interface DuplicatePayment {
  id: string;
  /** Solo las facturas que coinciden, con el monto aplicado a cada una. */
  invoices: { invoiceId: string; label: string; amount: number }[];
  paymentDate: string;
  paymentForm: string;
  paymentFormName: string | null;
  reference: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface DuplicatePaymentNotice {
  /** Todos los iguales; `payments` describe solo los más recientes. */
  paymentIds: string[];
  total: number;
  payments: DuplicatePayment[];
}

function asRecordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          item !== null && typeof item === "object",
      )
    : [];
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** `details` del 409 `PAYMENT_POSSIBLE_DUPLICATE`; null si no trae qué confirmar. */
export function mapDuplicatePaymentNotice(
  details: Record<string, unknown> | undefined,
): DuplicatePaymentNotice | null {
  const ids = details?.duplicate_payment_ids;
  const paymentIds = Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === "string")
    : [];
  const payments = asRecordList(details?.payments).map((raw) => ({
    id: String(raw.id ?? ""),
    invoices: asRecordList(raw.invoices).map((invoice) => ({
      invoiceId: String(invoice.invoice_id ?? ""),
      label: String(invoice.label ?? ""),
      amount: asFiniteNumber(invoice.amount, 0),
    })),
    paymentDate: String(raw.payment_date ?? ""),
    paymentForm: String(raw.payment_form ?? ""),
    paymentFormName: asText(raw.payment_form_name),
    reference: asText(raw.reference),
    createdByName: asText(raw.created_by_name),
    createdAt: String(raw.created_at ?? ""),
  }));
  if (paymentIds.length === 0 || payments.length === 0) return null;
  return { paymentIds, total: paymentIds.length, payments };
}

function asFiniteNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function mapOpenPpdPagination(
  raw: Record<string, unknown> | undefined,
): FinanceInvoicePagination {
  const page = Math.max(1, asFiniteNumber(raw?.page, 1));
  const limit = Math.max(
    1,
    asFiniteNumber(raw?.limit, OPEN_PPD_INVOICES_PAGE_SIZE),
  );
  const total = Math.max(0, asFiniteNumber(raw?.total, 0));
  const totalPages = Math.max(
    1,
    asFiniteNumber(raw?.totalPages ?? raw?.total_pages, Math.ceil(total / limit) || 1),
  );
  return { page, limit, total, totalPages };
}

function mapOpenPpdItem(raw: Record<string, unknown>): FinanceInvoiceListItem {
  const total = Number(raw.total ?? 0);
  const balanceDue = Number(raw.balance_due ?? 0);
  const totalPaidRaw = raw.total_paid;
  const totalPaid =
    totalPaidRaw == null
      ? Math.max(0, Number((total - balanceDue).toFixed(2)))
      : Number(totalPaidRaw);
  return {
    id: String(raw.id ?? ""),
    serie: String(raw.serie ?? ""),
    folio: Number(raw.folio ?? 0),
    receiverRfc: String(raw.receiver_rfc ?? ""),
    receiverName: String(raw.receiver_name ?? ""),
    clientId:
      raw.client_id == null || raw.client_id === ""
        ? null
        : String(raw.client_id),
    issuedAt: String(raw.issued_at ?? ""),
    parentInvoiceId:
      raw.parent_invoice_id == null || raw.parent_invoice_id === ""
        ? null
        : String(raw.parent_invoice_id),
    dueDate:
      raw.due_date == null || raw.due_date === ""
        ? null
        : String(raw.due_date),
    paymentMethod: String(raw.payment_method ?? ""),
    total,
    balanceDue,
    totalPaid: Number.isFinite(totalPaid) ? totalPaid : 0,
    tripCodes: Array.isArray(raw.trip_codes)
      ? raw.trip_codes.map((code) => String(code))
      : [],
    status: String(raw.status ?? "stamped") as FinanceInvoiceListItem["status"],
    dispatchSentAt:
      raw.dispatch_sent_at == null || raw.dispatch_sent_at === ""
        ? null
        : String(raw.dispatch_sent_at),
  };
}

function mapFinancePayment(raw: unknown): FinancePayment {
  const payment = raw as Record<string, unknown>;
  return {
    id: String(payment.id ?? ""),
    invoiceId: String(payment.invoice_id ?? ""),
    amount: Number(payment.amount ?? 0),
    currency: String(payment.currency ?? "MXN"),
    exchangeRate: Number(payment.exchange_rate ?? 1),
    amountMxn: Number(payment.amount_mxn ?? payment.amount ?? 0),
    paymentDate: String(payment.payment_date ?? ""),
    paymentTime: String(payment.payment_time ?? "12:00:00"),
    paymentForm: String(payment.payment_form ?? ""),
    paymentFormName:
      payment.payment_form_name == null ? null : String(payment.payment_form_name),
    reference: payment.reference == null ? null : String(payment.reference),
    notes: payment.notes == null ? null : String(payment.notes),
    createdAt: String(payment.created_at ?? ""),
    createdByName:
      payment.created_by_name == null ? null : String(payment.created_by_name),
    repCfdiUuid:
      payment.rep_cfdi_uuid == null ? null : String(payment.rep_cfdi_uuid),
    repStampedAt:
      payment.rep_stamped_at == null ? null : String(payment.rep_stamped_at),
    repStatus: String(payment.rep_status ?? "not_required"),
    repAttempts: Number(payment.rep_attempts ?? 0),
    repLastError:
      payment.rep_last_error == null ? null : String(payment.rep_last_error),
    hasRepXml: Boolean(payment.has_rep_xml ?? false),
    repNumParcialidad:
      payment.rep_num_parcialidad == null
        ? null
        : Number(payment.rep_num_parcialidad),
    repImpSaldoAnt:
      payment.rep_imp_saldo_ant == null ? null : Number(payment.rep_imp_saldo_ant),
    repImpSaldoInsoluto:
      payment.rep_imp_saldo_insoluto == null
        ? null
        : Number(payment.rep_imp_saldo_insoluto),
    repImpPagado:
      payment.rep_imp_pagado == null ? null : Number(payment.rep_imp_pagado),
  };
}

function mapRepExceptionAllocation(
  raw: Record<string, unknown>,
): FinanceRepExceptionItem["allocations"][number] {
  return {
    ingressInvoiceId: String(raw.ingress_invoice_id ?? ""),
    amount: Number(raw.amount ?? 0),
    serie: String(raw.serie ?? ""),
    folio: Number(raw.folio ?? 0),
  };
}

const REP_WAIT_REASONS = new Set<FinanceRepWaitReason>([
  "queued",
  "retry_scheduled",
  "blocked_by_prior",
  "pac_clock",
  "quota",
  "payment_time",
  "manual_review",
]);

const REP_ERROR_KINDS = new Set<FinanceRepErrorKind>([
  "permanent",
  "temporary",
  "manual_review",
  "auth",
  "quota",
]);

const REP_LIVE_STATUSES = new Set<FinanceRepLiveStatus>([
  "not_required",
  "pending",
  "stamped",
  "failed",
  "restamp_pending",
  "cancelling",
  "cancelled",
]);

function mapRepWaitReason(raw: unknown): FinanceRepWaitReason | null {
  if (raw == null || raw === "") return null;
  const value = String(raw) as FinanceRepWaitReason;
  return REP_WAIT_REASONS.has(value) ? value : null;
}

function mapRepErrorKind(raw: unknown): FinanceRepErrorKind | null {
  if (raw == null || raw === "") return null;
  const value = String(raw) as FinanceRepErrorKind;
  return REP_ERROR_KINDS.has(value) ? value : null;
}

function mapRepLiveStatus(raw: unknown): FinanceRepLiveStatus {
  const value = String(raw ?? "pending") as FinanceRepLiveStatus;
  return REP_LIVE_STATUSES.has(value) ? value : "pending";
}

export function mapRepStatusItem(
  raw: Record<string, unknown>,
): FinanceRepStatusItem {
  const invoices = Array.isArray(raw.invoices)
    ? raw.invoices.map((item) => {
        const row = item as Record<string, unknown>;
        return {
          id: String(row.id ?? ""),
          serie: String(row.serie ?? ""),
          folio: Number(row.folio ?? 0),
          amount: Number(row.amount ?? 0),
        };
      })
    : [];
  return {
    paymentId: String(raw.payment_id ?? ""),
    repStatus: mapRepLiveStatus(raw.rep_status),
    repAttempts: Number(raw.rep_attempts ?? 0),
    repLastError: raw.rep_last_error == null ? null : String(raw.rep_last_error),
    repCfdiUuid: raw.rep_cfdi_uuid == null ? null : String(raw.rep_cfdi_uuid),
    repStampedAt:
      raw.rep_stamped_at == null ? null : String(raw.rep_stamped_at),
    repNextAttemptAt:
      raw.rep_next_attempt_at == null ? null : String(raw.rep_next_attempt_at),
    waitReason: mapRepWaitReason(raw.wait_reason),
    paymentTime: raw.payment_time == null ? null : String(raw.payment_time),
    repCorrection: mapRepCorrection(raw.rep_correction),
    repSatCheckAvailable: raw.rep_sat_check_available === true,
    repErrorKind: mapRepErrorKind(raw.rep_error_kind),
    invoices,
  };
}

export function mapRepExceptionItem(
  raw: Record<string, unknown>,
): FinanceRepExceptionItem {
  const allocations = Array.isArray(raw.allocations)
    ? raw.allocations.map((item) =>
        mapRepExceptionAllocation(item as Record<string, unknown>),
      )
    : [];
  return {
    paymentId: String(raw.payment_id ?? ""),
    paymentDate: String(raw.payment_date ?? ""),
    amount: Number(raw.amount ?? 0),
    amountMxn: Number(raw.amount_mxn ?? raw.amount ?? 0),
    paymentForm: String(raw.payment_form ?? ""),
    receiverRfc: String(raw.receiver_rfc ?? ""),
    receiverName: String(raw.receiver_name ?? ""),
    repStatus: String(
      raw.rep_status ?? "pending",
    ) as FinanceRepExceptionItem["repStatus"],
    repCfdiUuid: raw.rep_cfdi_uuid == null ? null : String(raw.rep_cfdi_uuid),
    repLastError: raw.rep_last_error == null ? null : String(raw.rep_last_error),
    repCorrection: mapRepCorrection(raw.rep_correction),
    canRetryRep: typeof raw.can_retry_rep === "boolean" ? raw.can_retry_rep : null,
    repRetryBlockCode:
      raw.rep_retry_block_code == null ? null : String(raw.rep_retry_block_code),
    allocations,
    deadlineDate: String(raw.deadline_date ?? ""),
    deadlineStatus: String(
      raw.deadline_status ?? "ok",
    ) as FinanceRepExceptionItem["deadlineStatus"],
    daysUntilDeadline: Number(raw.days_until_deadline ?? 0),
  };
}

export function mapOpenPpdSummary(
  raw: Record<string, unknown> | undefined,
): FinanceOpenPpdSummary {
  return {
    open: Math.max(0, asFiniteNumber(raw?.open, 0)),
    partial: Math.max(0, asFiniteNumber(raw?.partial, 0)),
    repExceptions: Math.max(
      0,
      asFiniteNumber(raw?.rep_exceptions ?? raw?.repExceptions, 0),
    ),
    totalBalance: asFiniteNumber(
      raw?.total_balance ?? raw?.totalBalance,
      0,
    ),
  };
}

export const financePaymentsApi = {
  getOpenPpdInvoices: async (
    options: GetOpenPpdInvoicesParams = {},
  ): Promise<PaginatedFinanceInvoices> => {
    const page = options.page ?? 1;
    const limit = options.limit ?? OPEN_PPD_INVOICES_PAGE_SIZE;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    const clientId = options.clientId?.trim();
    if (clientId) {
      params.set("client_id", clientId);
    }
    const receiverRfc = options.receiverRfc?.trim();
    if (receiverRfc) {
      params.set("receiver_rfc", receiverRfc.toUpperCase());
    }
    const search = options.search?.trim();
    if (search) {
      params.set("search", search);
    }
    if (options.cobrosBucket) {
      params.set("cobros_bucket", options.cobrosBucket);
    }
    const response = await apiClient.get<{
      data: unknown[];
      pagination: Record<string, unknown>;
      meta?: Record<string, unknown>;
    }>(`/finance/open-ppd-invoices?${params.toString()}`);
    const rawMeta = response.meta as Record<string, unknown> | undefined;
    const byClientRaw = Array.isArray(rawMeta?.by_client)
      ? (rawMeta.by_client as Record<string, unknown>[])
      : [];
    return {
      data: (response.data as unknown[]).map((item) =>
        mapOpenPpdItem(item as Record<string, unknown>),
      ),
      pagination: mapOpenPpdPagination(
        response.pagination as Record<string, unknown> | undefined,
      ),
      meta: rawMeta
        ? {
            total: Math.max(
              0,
              asFiniteNumber(rawMeta.total, 0),
            ),
            byClient: byClientRaw.map((row) => ({
              clientId:
                row.client_id == null || row.client_id === ""
                  ? null
                  : String(row.client_id),
              clientName: String(row.client_name ?? ""),
              receiverRfc: String(row.receiver_rfc ?? ""),
              invoiceCount: Math.max(
                0,
                asFiniteNumber(row.invoice_count, 0),
              ),
              totalBalance: asFiniteNumber(row.total_balance, 0),
            })),
          }
        : undefined,
    };
  },

  getOpenPpdSummary: async (
    options: GetOpenPpdSummaryParams = {},
  ): Promise<FinanceOpenPpdSummary> => {
    const params = new URLSearchParams();
    const receiverRfc = options.receiverRfc?.trim();
    if (receiverRfc) {
      params.set("receiver_rfc", receiverRfc.toUpperCase());
    }
    const search = options.search?.trim();
    if (search) {
      params.set("search", search);
    }
    const query = params.toString();
    const response = await apiClient.get<{ data: Record<string, unknown> }>(
      query
        ? `/finance/open-ppd-summary?${query}`
        : "/finance/open-ppd-summary",
    );
    return mapOpenPpdSummary(response.data as Record<string, unknown>);
  },

  getRepStatusByIds: async (
    paymentIds: readonly string[],
  ): Promise<FinanceRepStatusItem[]> => {
    const ids = paymentIds
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .slice(0, 50);
    if (ids.length === 0) return [];
    const params = new URLSearchParams({ ids: ids.join(",") });
    const response = await apiClient.get<{ data: unknown[] }>(
      `/finance/payments/rep-status?${params.toString()}`,
    );
    return (response.data as unknown[]).map((item) =>
      mapRepStatusItem(item as Record<string, unknown>),
    );
  },

  getRepExceptions: async (options?: {
    page?: number;
    limit?: number;
    receiverRfc?: string | null;
  }): Promise<PaginatedFinanceRepExceptions> => {
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 25;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (options?.receiverRfc) {
      params.set("receiver_rfc", options.receiverRfc);
    }
    const response = await apiClient.get<{
      data: unknown[];
      pagination: Record<string, unknown>;
    }>(`/finance/payments/rep-exceptions?${params.toString()}`);
    return {
      data: (response.data as unknown[]).map((item) =>
        mapRepExceptionItem(item as Record<string, unknown>),
      ),
      pagination: mapOpenPpdPagination(
        response.pagination as Record<string, unknown> | undefined,
      ),
    };
  },

  /**
   * Reencola timbrado REP (mismo endpoint que detalle de factura).
   * Vive en financePaymentsApi para no violar el muro FSD finance↛invoicing.
   */
  retryRepStamp: async (
    invoiceId: string,
    paymentId: string,
  ): Promise<void> => {
    await apiClient.post(
      `/invoices/${invoiceId}/payments/${paymentId}/retry-rep`,
    );
  },

  registerPayment: async (
    payload: RegisterFinancePaymentPayload,
  ): Promise<FinancePayment> => {
    const body: Record<string, unknown> = {
      receiver_rfc: payload.receiverRfc,
      amount: payload.amount,
      currency: payload.currency ?? "MXN",
      exchange_rate: payload.exchangeRate ?? 1,
      payment_date: payload.paymentDate,
      payment_time: payload.paymentTime ?? "12:00:00",
      payment_form: payload.paymentForm,
      reference: payload.reference,
      notes: payload.notes,
      allocations: payload.allocations.map((a) => ({
        ingress_invoice_id: a.ingressInvoiceId,
        amount: a.amount,
      })),
      // Siempre va: su presencia le dice al api que esta pantalla conoce el aviso.
      confirmed_duplicate_payment_ids: payload.confirmedDuplicatePaymentIds ?? [],
    };
    if (payload.confirmChainRepair) {
      body.confirm_chain_repair = true;
    }
    if (payload.idempotencyKey) {
      body.idempotency_key = payload.idempotencyKey;
    }
    const response = await apiClient.post<{ data: unknown }>(
      "/finance/payments",
      body,
    );
    return mapFinancePayment(response.data);
  },
};
