import {
  apiClient,
  mapPaginatedResponse,
  mapSingleResponse,
  type ApiPaginatedResponse,
  type ApiSingleResponse,
  type DeepCamelCase,
} from "@shared/api";
import type {
  BillingDispatchClientReceipt,
  BillingDispatchPeriodPreview,
  BillingDispatchRun,
  BillingDispatchRunItem,
  BillingDispatchRunDocuments,
  BillingDispatchRunListItem,
  BillingDispatchRunSummary,
  ConfirmSendDispatchRunPayload,
  CreateBillingDispatchRunPayload,
  CreateBillingDispatchRunResult,
  DispatchCadenceKind,
  DispatchDocumentKind,
  DispatchItemKind,
  DispatchPeriodWindowFields,
  DispatchRecipient,
  DispatchRecipientKind,
  DispatchRunOrigin,
  DispatchRunStatus,
  DispatchWindowKind,
  RecipientsByClient,
} from "../domain/billingDispatchRun.types";

const BASE = "/billing-dispatch-runs";

type ApiRecipientRaw = {
  key: string;
  kind: string;
  contact_id?: string;
  label: string;
  email: string;
};

type ApiRecipientsByClientRaw = {
  client_id: string;
  client_name: string;
  recipients: ApiRecipientRaw[];
};

type ApiClientReceiptRaw = {
  client_id: string;
  recipients: ApiRecipientRaw[];
  email_message_id: string | null;
  status: string;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

type ApiRunItemRaw = {
  id: string;
  item_kind: string;
  document_kind?: string | null;
  trip_id: string | null;
  invoice_id: string | null;
  payment_id?: string | null;
  billing_scope: string | null;
  client_id: string;
  client_name?: string | null;
  client_rfc?: string | null;
  /** P9 (contrato C.1): opcionales; ausentes con API previa. */
  receiver_rfc?: string | null;
  receiver_name?: string | null;
  origin_city?: string | null;
  destination_city?: string | null;
  invoice_dispatch_sent_at?: string | null;
  payment_rep_dispatch_sent_at?: string | null;
  status: string;
  folio?: string | null;
  rep_serie_folio?: string | null;
  email_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

type ApiRunRaw = {
  id: string;
  tenant_id: string;
  billing_scheme_id: string | null;
  period_start: string;
  period_end: string;
  anchor_kind: string;
  origin?: string;
  status: string;
  previewed_at: string | null;
  send_confirmed_at: string | null;
  send_confirmed_by: string | null;
  completed_at: string | null;
  failed_at: string | null;
  error_summary: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  window_kind?: string | null;
  cadence_kind?: string | null;
  inclusive_start?: string | null;
  inclusive_end?: string | null;
  cut_date?: string | null;
  window_hours?: number | null;
  /** A1-F4 — presente en listado; ausente en detalle/payload viejo. */
  documents?: {
    invoices?: number;
    reps?: number;
    clients?: number;
  } | null;
  needs_action?: boolean | null;
  summary?: {
    pending_stamp_count: number;
    ready_to_send_count: number;
    already_sent_skipped: number;
    ready_to_send_rep_count?: number;
    already_sent_skipped_rep?: number;
  };
  items?: ApiRunItemRaw[];
  recipients_by_client?: ApiRecipientsByClientRaw[];
  client_receipts?: ApiClientReceiptRaw[] | null;
};

type ApiPeriodPreviewRaw = {
  billing_scheme_id: string;
  cadence_kind: string;
  window_kind: string;
  timezone: string;
  period_start: string;
  period_end: string;
  inclusive_start: string | null;
  inclusive_end: string | null;
  cut_date: string | null;
  window_hours: number | null;
  /** A6: próximo corte ≥ hoy (CDMX). `cut_date` es el corte de la ventana cerrada. */
  next_cut_at?: string | null;
};

function mapPeriodWindow(
  raw: Partial<{
    windowKind: string | null;
    cadenceKind: string | null;
    inclusiveStart: string | null;
    inclusiveEnd: string | null;
    cutDate: string | null;
    windowHours: number | null;
  }>,
): DispatchPeriodWindowFields {
  return {
    windowKind: (raw.windowKind ?? null) as DispatchWindowKind | null,
    cadenceKind: (raw.cadenceKind ?? null) as DispatchCadenceKind | null,
    inclusiveStart: raw.inclusiveStart ?? null,
    inclusiveEnd: raw.inclusiveEnd ?? null,
    cutDate: raw.cutDate ?? null,
    windowHours: raw.windowHours ?? null,
  };
}

function mapRecipient(
  raw: DeepCamelCase<ApiRecipientRaw>,
): DispatchRecipient {
  return {
    key: raw.key,
    kind: raw.kind as DispatchRecipientKind,
    contactId: raw.contactId,
    label: raw.label,
    email: raw.email,
  };
}

function mapRecipientsByClient(
  raw: DeepCamelCase<ApiRecipientsByClientRaw>,
): RecipientsByClient {
  return {
    clientId: raw.clientId,
    clientName: raw.clientName,
    recipients: (raw.recipients ?? []).map((r) =>
      mapRecipient(r as DeepCamelCase<ApiRecipientRaw>),
    ),
  };
}

function mapClientReceipt(
  raw: DeepCamelCase<ApiClientReceiptRaw>,
): BillingDispatchClientReceipt {
  return {
    clientId: raw.clientId,
    recipients: (raw.recipients ?? []).map((r) =>
      mapRecipient(r as DeepCamelCase<ApiRecipientRaw>),
    ),
    emailMessageId: raw.emailMessageId,
    status: raw.status === "failed" ? "failed" : "sent",
    errorMessage: raw.errorMessage,
    sentAt: raw.sentAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function mapSummary(
  raw: DeepCamelCase<NonNullable<ApiRunRaw["summary"]>>,
): BillingDispatchRunSummary {
  return {
    pendingStampCount: raw.pendingStampCount,
    readyToSendCount: raw.readyToSendCount,
    alreadySentSkipped: raw.alreadySentSkipped,
    readyToSendRepCount: raw.readyToSendRepCount ?? 0,
    alreadySentSkippedRep: raw.alreadySentSkippedRep ?? 0,
  };
}

function mapDocumentKind(
  value: string | null | undefined,
): DispatchDocumentKind {
  return value === "rep" ? "rep" : "invoice";
}

/** `undefined` se conserva (API previa); texto vacío o no string → null. */
function mapOptionalTrimmed(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function mapItem(
  raw: DeepCamelCase<ApiRunItemRaw>,
): BillingDispatchRunItem {
  return {
    id: raw.id,
    itemKind: raw.itemKind as DispatchItemKind,
    documentKind: mapDocumentKind(raw.documentKind),
    tripId: raw.tripId,
    invoiceId: raw.invoiceId,
    paymentId: raw.paymentId ?? null,
    billingScope: raw.billingScope,
    clientId: raw.clientId,
    clientName: raw.clientName ?? undefined,
    clientRfc: raw.clientRfc ?? undefined,
    // P9 PUNTO DE MAPEO: ausente → undefined (sin aviso); vacío → null.
    receiverRfc: mapOptionalTrimmed(raw.receiverRfc),
    receiverName: mapOptionalTrimmed(raw.receiverName),
    originCity: raw.originCity ?? undefined,
    destinationCity: raw.destinationCity ?? undefined,
    invoiceDispatchSentAt: raw.invoiceDispatchSentAt ?? undefined,
    paymentRepDispatchSentAt: raw.paymentRepDispatchSentAt ?? undefined,
    status: raw.status,
    folio: raw.folio ?? undefined,
    // A4 PUNTO DE MAPEO (corridas): `items[].rep_serie_folio`; vacío → null.
    repSerieFolio:
      typeof raw.repSerieFolio === "string" && raw.repSerieFolio.trim()
        ? raw.repSerieFolio.trim()
        : null,
    emailMessageId: raw.emailMessageId,
    errorMessage: raw.errorMessage,
    sentAt: raw.sentAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function mapBillingDispatchRun(
  raw: DeepCamelCase<ApiRunRaw>,
): BillingDispatchRun {
  return {
    id: raw.id,
    tenantId: raw.tenantId,
    billingSchemeId: raw.billingSchemeId,
    periodStart: raw.periodStart,
    periodEnd: raw.periodEnd,
    anchorKind: raw.anchorKind,
    origin: (raw.origin ?? "manual") as DispatchRunOrigin,
    status: raw.status as DispatchRunStatus,
    previewedAt: raw.previewedAt,
    sendConfirmedAt: raw.sendConfirmedAt,
    sendConfirmedBy: raw.sendConfirmedBy,
    completedAt: raw.completedAt,
    failedAt: raw.failedAt,
    errorSummary: raw.errorSummary,
    createdBy: raw.createdBy,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...mapPeriodWindow(raw),
    summary: raw.summary ? mapSummary(raw.summary) : undefined,
    items: raw.items?.map((item) =>
      mapItem(item as DeepCamelCase<ApiRunItemRaw>),
    ),
    recipientsByClient: raw.recipientsByClient?.map((group) =>
      mapRecipientsByClient(group as DeepCamelCase<ApiRecipientsByClientRaw>),
    ),
    clientReceipts:
      raw.clientReceipts == null
        ? raw.clientReceipts
        : raw.clientReceipts.map((row) =>
            mapClientReceipt(row as DeepCamelCase<ApiClientReceiptRaw>),
          ),
  };
}

function mapRunDocuments(
  raw: DeepCamelCase<NonNullable<ApiRunRaw["documents"]>> | null | undefined,
): BillingDispatchRunDocuments {
  return {
    invoices: Number(raw?.invoices ?? 0),
    reps: Number(raw?.reps ?? 0),
    clients: Number(raw?.clients ?? 0),
  };
}

function mapNeedsAction(
  status: DispatchRunStatus,
  raw: boolean | null | undefined,
): boolean {
  if (typeof raw === "boolean") return raw;
  return status === "draft" || status === "previewed" || status === "failed";
}

function mapListItem(
  raw: DeepCamelCase<Omit<ApiRunRaw, "summary" | "items">>,
): BillingDispatchRunListItem {
  const status = raw.status as DispatchRunStatus;
  return {
    id: raw.id,
    billingSchemeId: raw.billingSchemeId,
    periodStart: raw.periodStart,
    periodEnd: raw.periodEnd,
    origin: (raw.origin ?? "manual") as DispatchRunOrigin,
    status,
    previewedAt: raw.previewedAt,
    sendConfirmedAt: raw.sendConfirmedAt,
    completedAt: raw.completedAt,
    createdAt: raw.createdAt,
    ...mapPeriodWindow(raw),
    documents: mapRunDocuments(raw.documents),
    needsAction: mapNeedsAction(status, raw.needsAction),
  };
}

export function mapBillingDispatchPeriodPreview(
  raw: DeepCamelCase<ApiPeriodPreviewRaw>,
): BillingDispatchPeriodPreview {
  const window = mapPeriodWindow(raw);
  return {
    billingSchemeId: raw.billingSchemeId,
    timezone: raw.timezone,
    periodStart: raw.periodStart,
    periodEnd: raw.periodEnd,
    ...window,
    // A6 PUNTO DE MAPEO: `next_cut_at`; ausente → null (la UI cae a `cut_date`).
    nextCutAt:
      typeof raw.nextCutAt === "string" && raw.nextCutAt.trim()
        ? raw.nextCutAt.trim().slice(0, 10)
        : null,
  };
}

export async function fetchBillingDispatchRuns(params?: {
  status?: DispatchRunStatus;
  billingSchemeId?: string;
  /** UI default on: excludes scheduled+cancelled empty evaluations (API opt-in). */
  excludeEmptyScheduled?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  data: BillingDispatchRunListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const response = await apiClient.get<ApiPaginatedResponse<ApiRunRaw>>(BASE, {
    params: {
      status: params?.status,
      billing_scheme_id: params?.billingSchemeId,
      ...(params?.excludeEmptyScheduled === true
        ? { exclude_empty_scheduled: true }
        : {}),
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
    },
  });
  const { data, pagination } = mapPaginatedResponse(response);
  return {
    data: data.map((row) =>
      mapListItem(row as DeepCamelCase<Omit<ApiRunRaw, "summary" | "items">>),
    ),
    pagination,
  };
}

export async function fetchBillingDispatchRunById(
  id: string,
): Promise<BillingDispatchRun> {
  const response = await apiClient.get<ApiSingleResponse<ApiRunRaw>>(
    `${BASE}/${id}`,
  );
  const { data } = mapSingleResponse(response);
  return mapBillingDispatchRun(data as DeepCamelCase<ApiRunRaw>);
}

export async function fetchBillingDispatchPeriodPreview(
  billingSchemeId: string,
): Promise<BillingDispatchPeriodPreview> {
  const response = await apiClient.get<ApiSingleResponse<ApiPeriodPreviewRaw>>(
    `${BASE}/period-preview`,
    { params: { billing_scheme_id: billingSchemeId } },
  );
  const { data } = mapSingleResponse(response);
  return mapBillingDispatchPeriodPreview(
    data as DeepCamelCase<ApiPeriodPreviewRaw>,
  );
}

export async function createBillingDispatchRun(
  payload: CreateBillingDispatchRunPayload,
): Promise<CreateBillingDispatchRunResult> {
  const response = await apiClient.getAxiosInstance().post<
    ApiSingleResponse<ApiRunRaw>
  >(BASE, {
    billing_scheme_id: payload.billingSchemeId,
    auto_preview: payload.autoPreview ?? true,
  });
  const { data } = mapSingleResponse(response.data);
  return {
    run: mapBillingDispatchRun(data as DeepCamelCase<ApiRunRaw>),
    reused: response.status === 200,
  };
}

export async function previewBillingDispatchRun(
  id: string,
): Promise<BillingDispatchRun> {
  const response = await apiClient.post<ApiSingleResponse<ApiRunRaw>>(
    `${BASE}/${id}/preview`,
  );
  const { data } = mapSingleResponse(response);
  return mapBillingDispatchRun(data as DeepCamelCase<ApiRunRaw>);
}

export async function confirmSendBillingDispatchRun(
  id: string,
  payload?: ConfirmSendDispatchRunPayload,
): Promise<BillingDispatchRun> {
  const body: Record<string, unknown> = {};
  if (payload?.forceResend === true) {
    body.force_resend = true;
    if (payload.invoiceIds?.length) {
      body.invoice_ids = payload.invoiceIds;
    }
    if (payload.paymentIds?.length) {
      body.payment_ids = payload.paymentIds;
    }
  } else {
    if (payload?.invoiceIds?.length) {
      body.invoice_ids = payload.invoiceIds;
    }
    if (payload?.paymentIds?.length) {
      body.payment_ids = payload.paymentIds;
    }
  }
  if (payload?.recipientOverrides?.length) {
    body.recipient_overrides = payload.recipientOverrides.map((entry) => ({
      client_id: entry.clientId,
      recipient_keys: entry.recipientKeys,
    }));
  }
  const response = await apiClient.post<ApiSingleResponse<ApiRunRaw>>(
    `${BASE}/${id}/confirm-send`,
    body,
  );
  const { data } = mapSingleResponse(response);
  return mapBillingDispatchRun(data as DeepCamelCase<ApiRunRaw>);
}

export async function cancelBillingDispatchRun(
  id: string,
): Promise<BillingDispatchRun> {
  const response = await apiClient.post<ApiSingleResponse<ApiRunRaw>>(
    `${BASE}/${id}/cancel`,
  );
  const { data } = mapSingleResponse(response);
  return mapBillingDispatchRun(data as DeepCamelCase<ApiRunRaw>);
}
