/**
 * APIs CFDI cobros SaaS (plataforma) — F3 contratos · F4 web.
 */
import { apiClient, type ApiSingleResponse } from "@shared/api";
import { parseSaasCfdiHoldReason, parseSaasCfdiStatusView } from "@shared/saas-cfdi";
import { parseOriginalCheckMinutes } from "../domain/saasCfdi";
import type {
  ExistingComplement,
  ExternalCloseSatResult,
  PlatformExternalClosePreview,
  PlatformExternalCloseSatCheck,
  PlatformExternalTransferNotice,
  PlatformSaasCfdiCloseExternalInput,
  PlatformSaasCfdiCloseExternalResult,
  PpdAfterPayment,
} from "../domain/externalClose";
import { mapChargeExternalComplement } from "./platformExternalComplementRead";
import type {
  PlatformAccountCfdiAttentionReason,
  PlatformAccountCfdiSummary,
  PlatformEmitterProfile,
  PlatformEmitterUpdateInput,
  PlatformFiscalReceiver,
  PlatformFiscalReceiverInput,
  PlatformFiscalReceiverSaveResult,
  PlatformSaasCfdiCancellation,
  PlatformSaasCfdiCancellationOutcome,
  PlatformSaasCfdiCancellationResult,
  PlatformSaasCfdiCancelRetryResult,
  PlatformSaasCfdiDetail,
  PlatformSaasCfdiExternalInvoice,
  PlatformSaasCfdiRelease,
  PlatformSaasCfdiReleaseInput,
  PlatformSaasCfdiReleasePreview,
  PlatformSaasInvoiceCfdis,
} from "../domain/saasCfdi";

export interface ApiFiscalReceiver {
  legal_name: string | null;
  rfc: string | null;
  postal_code: string | null;
  tax_regime: string | null;
  cfdi_use: string;
  billing_email: string | null;
  complete: boolean;
  missing: string[];
  errors?: Array<{ code: string; field: string; message: string }>;
  updated_at: string | null;
  updated_by: { kind: string | null; id: string | null };
}

export function mapFiscalReceiver(raw: ApiFiscalReceiver): PlatformFiscalReceiver {
  return {
    legalName: raw.legal_name,
    rfc: raw.rfc,
    postalCode: raw.postal_code,
    taxRegime: raw.tax_regime,
    cfdiUse: raw.cfdi_use,
    billingEmail: raw.billing_email,
    complete: raw.complete,
    missing: raw.missing ?? [],
    errors: raw.errors ?? [],
    updatedAt: raw.updated_at,
    updatedBy: {
      kind:
        raw.updated_by?.kind === "platform" || raw.updated_by?.kind === "tenant"
          ? raw.updated_by.kind
          : null,
      id: raw.updated_by?.id ?? null,
    },
  };
}

export function mapAccountCfdiSummary(raw: {
  stamped_year: number;
  waiting_receiver: number;
  in_review: number;
  rep_pending?: number;
  credit_note_retry?: number;
  charge_pending?: number;
  original_check?: number;
  cancel_waiting?: number;
  items?: Array<{
    cfdi_id: string;
    charge_folio: string | null;
    tenant_id: string;
    saas_invoice_id: string;
    kind?: string;
    reason: PlatformAccountCfdiAttentionReason;
    hold_reason?: string | null;
    last_error_kind: string | null;
    last_error_code: string | null;
  }>;
}): PlatformAccountCfdiSummary {
  return {
    stampedYear: raw.stamped_year,
    waitingReceiver: raw.waiting_receiver,
    inReview: raw.in_review,
    repPending: raw.rep_pending ?? 0,
    creditNoteRetry: raw.credit_note_retry ?? 0,
    chargePending: raw.charge_pending ?? 0,
    originalCheck: raw.original_check ?? 0,
    cancelWaiting: raw.cancel_waiting ?? 0,
    items: (raw.items ?? []).map((it) => ({
      cfdiId: it.cfdi_id,
      kind: it.kind ?? null,
      chargeFolio: it.charge_folio,
      tenantId: it.tenant_id,
      saasInvoiceId: it.saas_invoice_id,
      reason: it.reason,
      holdReason: parseSaasCfdiHoldReason(it.hold_reason),
      lastErrorKind: it.last_error_kind,
      lastErrorCode: it.last_error_code,
    })),
  };
}

const CANCELLATION_RESULTS: readonly string[] = [
  "pending",
  "rejected",
  "timeout",
  "failed",
  "cancelled",
] satisfies PlatformSaasCfdiCancellationResult[];

interface ApiSaasCfdiCancellation {
  reason_sat?: string | null;
  requires_explicit_acceptance?: boolean;
  requests?: Array<{
    requested_at?: string | null;
    result?: string | null;
    resolved_at?: string | null;
  }>;
  substitute?: {
    id: string;
    series?: string | null;
    folio?: number | null;
    status_view?: string | null;
    charge_folio?: string | null;
  } | null;
}

function mapCancellation(
  raw: ApiSaasCfdiCancellation | null | undefined,
): PlatformSaasCfdiCancellation | null {
  if (!raw) return null;
  const sub = raw.substitute;
  return {
    reasonSat: raw.reason_sat ?? null,
    requiresExplicitAcceptance: raw.requires_explicit_acceptance === true,
    requests: (raw.requests ?? []).map((r) => ({
      requestedAt: r.requested_at ?? null,
      result:
        r.result && CANCELLATION_RESULTS.includes(r.result)
          ? (r.result as PlatformSaasCfdiCancellationResult)
          : null,
      resolvedAt: r.resolved_at ?? null,
    })),
    substitute: sub
      ? {
          id: sub.id,
          series: sub.series ?? null,
          folio: sub.folio ?? null,
          statusView: parseSaasCfdiStatusView(sub.status_view ?? undefined),
          chargeFolio: sub.charge_folio ?? null,
        }
      : null,
  };
}

function mapRelease(raw: unknown): PlatformSaasCfdiRelease | null {
  const release = raw as
    | { status?: string; released_at: string; released_by_name?: string | null }
    | null
    | undefined;
  if (release?.status !== "active" && release?.status !== "expired") return null;
  return {
    status: release.status,
    releasedAt: release.released_at,
    releasedByName: release.released_by_name ?? null,
  };
}

function mapReleasePreview(raw: unknown): PlatformSaasCfdiReleasePreview | null {
  const preview = raw as
    | {
        legal_name?: string | null;
        rfc?: string | null;
        total_cents?: number | null;
        payment_method?: string | null;
        year_crossing?: {
          source: "original" | "payment";
          year: number;
          issue_year: number;
        } | null;
        full_refund?: { registered_on: string; credit_notes: "queued" | "missing" } | null;
      }
    | null
    | undefined;
  if (!preview) return null;
  const { payment_method: method, year_crossing: crossing, full_refund: refund } = preview;
  return {
    legalName: preview.legal_name ?? null,
    rfc: preview.rfc ?? null,
    totalCents: preview.total_cents ?? null,
    paymentMethod: method === "PUE" || method === "PPD" ? method : null,
    yearCrossing: crossing
      ? { source: crossing.source, year: crossing.year, issueYear: crossing.issue_year }
      : null,
    fullRefund: refund
      ? { registeredOn: refund.registered_on, creditNotes: refund.credit_notes }
      : null,
  };
}

function mapExternalInvoice(raw: unknown): PlatformSaasCfdiExternalInvoice | null {
  const invoice = raw as
    | {
        uuid: string;
        reason: string;
        closed_at: string;
        payment_method?: string | null;
        responsible_name?: string | null;
        ppd_after_payment_case?: string | null;
        replaced_pue_uuid?: string | null;
        closed_by_name?: string | null;
      }
    | null
    | undefined;
  if (!invoice) return null;
  const { payment_method: method } = invoice;
  return {
    uuid: invoice.uuid,
    reason: invoice.reason,
    closedAt: invoice.closed_at,
    paymentMethod: method === "PUE" || method === "PPD" ? method : null,
    responsibleName: invoice.responsible_name ?? null,
    ppdAfterPaymentCase: invoice.ppd_after_payment_case ?? null,
    replacedPueUuid: invoice.replaced_pue_uuid ?? null,
    closedByName: invoice.closed_by_name ?? null,
  };
}

const mapCancelledComplements = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.map((item: { uuid: string }) => item.uuid) : [];

interface ApiExternalClosePreview {
  charge: {
    status: string;
    amount_cents: number;
    amount_due_cents: number;
    paid_on: string | null;
  };
  deadline: string | null;
  days_left: number | null;
  original_issuer_rfc: string | null;
  original_issued_on: string | null;
  account_rfc: string | null;
  deposit_groups: Array<{
    receiver_rfc: string | null;
    other_credit_folios: string[];
    other_credit_latest_issued_on: string | null;
    credit_paid_cents: number;
    ours: {
      cfdi_id: string;
      state: string;
      uuid: string | null;
      amount_cents: number;
      covered_folios: string[];
      can_coexist: boolean;
      blocks_close?: boolean;
    } | null;
    external: {
      responsible_name: string | null;
      responsible_assumed: boolean;
      folio: { uuid: string } | null;
    } | null;
  }>;
  possible_same_deposit: Array<{ folio: string }>;
  transfer_notice?: {
    id: string;
    version: number;
    status: PlatformExternalTransferNotice["status"];
    paid_on: string;
    amount_cents: number;
    payment_form: string;
  } | null;
}

function mapExternalClosePreview(raw: ApiExternalClosePreview): PlatformExternalClosePreview {
  const { transfer_notice: notice } = raw;
  return {
    charge: {
      status: raw.charge.status,
      amountCents: raw.charge.amount_cents,
      amountDueCents: raw.charge.amount_due_cents,
      paidOn: raw.charge.paid_on,
    },
    deadline: raw.deadline,
    daysLeft: raw.days_left,
    originalIssuerRfc: raw.original_issuer_rfc,
    originalIssuedOn: raw.original_issued_on,
    accountRfc: raw.account_rfc,
    depositGroups: raw.deposit_groups.map(({ ours, external, ...group }) => ({
      receiverRfc: group.receiver_rfc,
      otherCreditFolios: group.other_credit_folios,
      otherCreditLatestIssuedOn: group.other_credit_latest_issued_on,
      creditPaidCents: group.credit_paid_cents,
      ours: ours
        ? {
            cfdiId: ours.cfdi_id,
            state: ours.state,
            uuid: ours.uuid,
            amountCents: ours.amount_cents,
            coveredFolios: ours.covered_folios,
            canCoexist: ours.can_coexist,
            ...(ours.blocks_close === undefined ? {} : { blocksClose: ours.blocks_close }),
          }
        : null,
      external: external
        ? {
            responsibleName: external.responsible_name,
            responsibleAssumed: external.responsible_assumed,
            folioUuid: external.folio?.uuid ?? null,
          }
        : null,
    })),
    possibleSameDepositFolios: raw.possible_same_deposit.map((charge) => charge.folio),
    ...(notice === undefined
      ? {}
      : {
          transferNotice: notice && {
            id: notice.id,
            version: notice.version,
            status: notice.status,
            paidOn: notice.paid_on,
            amountCents: notice.amount_cents,
            paymentForm: notice.payment_form,
          },
        }),
  };
}

function existingComplementBody(complement: ExistingComplement) {
  if (complement.answer === "not_done") {
    return { answer: complement.answer, ours_cfdi_id: complement.oursCfdiId };
  }
  return {
    answer: complement.answer,
    ours_cfdi_id: complement.oursCfdiId,
    uuid: complement.uuid,
    issued_on: complement.issuedOn,
    ...(complement.amountCents === undefined ? {} : { amount_cents: complement.amountCents }),
    issued_by_name: complement.issuedByName,
    files_location: complement.filesLocation,
    confirmed: true,
  };
}

function ppdAfterPaymentBody(answer: PpdAfterPayment) {
  switch (answer.case) {
    case "replaces_unpaid_pue":
      return {
        case: answer.case,
        replaced_pue_uuid: answer.replacedPueUuid,
        replaced_pue_issued_on: answer.replacedPueIssuedOn,
        pue_cancel_receipt_confirmed: true,
      };
    case "other":
      return { case: answer.case, conserve_confirmed: true };
    case "issued_before_payment":
      return { case: answer.case };
  }
}

function mapCfdiDetail(raw: Record<string, unknown>): PlatformSaasCfdiDetail {
  const last = raw.last_error as
    | { kind: string; code: string | null; message: string | null }
    | null
    | undefined;
  const charge = raw.charge as { folio?: string | null; status?: string } | null | undefined;
  const attempts = Array.isArray(raw.attempts) ? raw.attempts : [];
  const original = raw.original as
    | { series?: string | null; folio?: number | null; cancelled?: boolean }
    | null
    | undefined;
  return {
    id: String(raw.id),
    kind: String(raw.kind ?? ""),
    status: String(raw.status ?? ""),
    statusView: parseSaasCfdiStatusView(
      typeof raw.status_view === "string" ? raw.status_view : undefined,
    ),
    holdReason: parseSaasCfdiHoldReason(raw.hold_reason),
    series: (raw.series as string | null) ?? null,
    folio: typeof raw.folio === "number" ? raw.folio : null,
    uuid: (raw.uuid as string | null) ?? null,
    paymentMethodSat: (raw.payment_method_sat as string | null) ?? null,
    paymentFormSat: (raw.payment_form_sat as string | null) ?? null,
    relatedCfdiId: (raw.related_cfdi_id as string | null) ?? null,
    relationType: (raw.relation_type as string | null) ?? null,
    repDeadline: typeof raw.rep_deadline === "string" ? raw.rep_deadline : null,
    stampedAt: (raw.stamped_at as string | null) ?? null,
    paidBeforeInvoice: raw.paid_before_invoice === true,
    hasXml: Boolean(raw.has_xml),
    hasPdf: Boolean(raw.has_pdf),
    receiverSnapshot: (raw.receiver_snapshot as Record<string, unknown> | null) ?? null,
    lastError: last
      ? { kind: last.kind, code: last.code, message: last.message }
      : null,
    originalCheckMinutes: parseOriginalCheckMinutes(raw.original_check_minutes),
    reviewKind:
      raw.review_kind === "stamp" || raw.review_kind === "cancel" ? raw.review_kind : null,
    totalCents: typeof raw.total_cents === "number" ? raw.total_cents : null,
    charge: charge ? { folio: charge.folio ?? null, status: charge.status ?? "" } : null,
    cancellation: mapCancellation(raw.cancellation as ApiSaasCfdiCancellation | null | undefined),
    canCloseExternal: raw.can_close_external === true,
    canRelease: raw.can_release === true,
    releaseBlockedCode:
      typeof raw.release_blocked_code === "string" ? raw.release_blocked_code : null,
    release: mapRelease(raw.release),
    releasePreview: mapReleasePreview(raw.release_preview),
    original: original
      ? {
          series: original.series ?? null,
          folio: original.folio ?? null,
          cancelled: original.cancelled === true,
        }
      : null,
    externalInvoice: mapExternalInvoice(raw.external_invoice),
    externalComplement: mapChargeExternalComplement(raw.external_complement),
    cancelledComplementUuids: mapCancelledComplements(raw.cancelled_complements),
    attempts: attempts.map((a) => {
      const row = a as Record<string, unknown>;
      return {
        id: String(row.id),
        attemptedAt: String(row.attempted_at ?? ""),
        outcome: String(row.outcome ?? ""),
        errorKind: (row.error_kind as string | null) ?? null,
        satCode: (row.sat_code as string | null) ?? null,
        pacCode: (row.pac_code as string | null) ?? null,
        message: (row.message as string | null) ?? null,
      };
    }),
    createdAt: String(raw.created_at ?? ""),
    updatedAt: String(raw.updated_at ?? ""),
  };
}

function mapEmitter(raw: Record<string, unknown>): PlatformEmitterProfile {
  const csd = (raw.csd as Record<string, unknown>) ?? {};
  const pac = (raw.pac as Record<string, unknown>) ?? {};
  const series = Array.isArray(raw.series) ? raw.series : [];
  return {
    enabled: Boolean(raw.enabled),
    rfc: (raw.rfc as string | null) ?? null,
    legalName: (raw.legal_name as string | null) ?? null,
    taxRegime: (raw.tax_regime as string | null) ?? null,
    expeditionPostalCode: (raw.expedition_postal_code as string | null) ?? null,
    csd: {
      number: (csd.number as string | null) ?? null,
      validFrom: (csd.valid_from as string | null) ?? null,
      validTo: (csd.valid_to as string | null) ?? null,
      daysLeft: typeof csd.days_left === "number" ? csd.days_left : null,
      uploadedAt: (csd.uploaded_at as string | null) ?? null,
    },
    attention: Array.isArray(raw.attention) ? (raw.attention as string[]) : [],
    updatedAt: (raw.updated_at as string | null) ?? null,
    pac: {
      provider: String(pac.provider ?? "finkok"),
      lastStampAt: (pac.last_stamp_at as string | null) ?? null,
    },
    series: series.map((s) => {
      const row = s as Record<string, unknown>;
      return {
        productCode: String(row.product_code ?? ""),
        kind: String(row.kind ?? ""),
        series: String(row.series ?? ""),
      };
    }),
  };
}

async function downloadBlob(path: string, filenameHint: string): Promise<void> {
  await apiClient.downloadFile(path, filenameHint, { authScope: "platform" });
}

export const platformSaasCfdiApi = {
  getInvoiceCfdis: async (
    tenantId: string,
    invoiceId: string,
  ): Promise<PlatformSaasInvoiceCfdis> => {
    const response = await apiClient.get<
      ApiSingleResponse<{
        invoice_id?: string;
        tenant_id?: string;
        cfdis: Record<string, unknown>[];
      }>
    >(
      `/platform/tenants/${encodeURIComponent(tenantId)}/saas-invoices/${encodeURIComponent(invoiceId)}/cfdis`,
      { authScope: "platform" },
    );
    const data = response.data;
    return {
      invoiceId: data.invoice_id ?? invoiceId,
      tenantId: data.tenant_id ?? tenantId,
      cfdis: (data.cfdis ?? []).map(mapCfdiDetail),
    };
  },

  downloadXml: (cfdiId: string, filename = "cfdi.xml") =>
    downloadBlob(`/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/xml`, filename),

  downloadPdf: (cfdiId: string, filename = "cfdi.pdf") =>
    downloadBlob(`/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/pdf`, filename),

  retry: async (cfdiId: string): Promise<void> => {
    await apiClient.post(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/retry`,
      {},
      { authScope: "platform" },
    );
  },

  retryCancellation: async (cfdiId: string): Promise<PlatformSaasCfdiCancelRetryResult> => {
    const response = await apiClient.post<{
      data: {
        id: string;
        status: string;
        cancellation_outcome: PlatformSaasCfdiCancellationOutcome;
      };
      message: string;
    }>(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/cancel-retry`,
      {},
      { authScope: "platform" },
    );
    return {
      id: response.data.id,
      status: response.data.status,
      cancellationOutcome: response.data.cancellation_outcome,
      message: response.message,
    };
  },

  requeueAfterOps: async (cfdiId: string): Promise<void> => {
    await apiClient.post(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/requeue-after-ops`,
      {},
      { authScope: "platform" },
    );
  },

  getExternalClose: async (cfdiId: string): Promise<PlatformExternalClosePreview> => {
    const response = await apiClient.get<ApiSingleResponse<ApiExternalClosePreview>>(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/close-external`,
      { authScope: "platform" },
    );
    return mapExternalClosePreview(response.data);
  },

  /** Pregunta al SAT por el complemento de la consola. Guarda solo si ya está cancelado. */
  checkExternalClose: async (
    cfdiId: string,
    receiverRfc: string,
  ): Promise<PlatformExternalCloseSatCheck> => {
    const { data } = await apiClient.post<
      ApiSingleResponse<
        ApiExternalClosePreview & {
          sat_check: { result: ExternalCloseSatResult; uuid?: string | null };
        }
      >
    >(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/close-external/check-sat`,
      { receiver_rfc: receiverRfc },
      { authScope: "platform" },
    );
    return {
      preview: mapExternalClosePreview(data),
      result: data.sat_check.result,
      uuid: data.sat_check.uuid ?? null,
    };
  },

  closeExternal: async (
    cfdiId: string,
    input: PlatformSaasCfdiCloseExternalInput,
  ): Promise<PlatformSaasCfdiCloseExternalResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<{
        credit_notes_discarded?: number;
        external_complement?: unknown;
        cancelled_complements?: unknown;
      }>
    >(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/close-external`,
      {
        external_uuid: input.externalUuid,
        reason: input.reason,
        issued_on: input.issuedOn,
        confirmed_issuer_rfc: input.confirmedIssuerRfc,
        sat_valid_confirmed: true,
        files_ref: input.filesRef,
        ...(input.transferNotice === undefined ? {} : { transfer_notice: input.transferNotice }),
        payment_method: input.paymentMethod,
        ...(input.paymentMethod === "PUE"
          ? { payment_form: input.paymentForm }
          : {
              receiver_rfc: input.receiverRfc,
              responsible_name: input.responsibleName,
              ppd_after_payment: input.ppdAfterPayment
                ? ppdAfterPaymentBody(input.ppdAfterPayment)
                : null,
              ...(input.existingComplement
                ? { existing_complement: existingComplementBody(input.existingComplement) }
                : {}),
            }),
      },
      { authScope: "platform" },
    );
    return {
      creditNotesDiscarded: response.data.credit_notes_discarded ?? 0,
      externalComplement: mapChargeExternalComplement(response.data.external_complement),
      cancelledComplementUuids: mapCancelledComplements(response.data.cancelled_complements),
    };
  },

  release: async (cfdiId: string, input: PlatformSaasCfdiReleaseInput): Promise<void> => {
    const { serviceProof, confirmations } = input;
    await apiClient.post(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/release`,
      {
        cancel_reason_sat: input.cancelReason,
        cancel_ack_ref: input.cancelAckRef,
        search_result: input.searchResult,
        search_ref: input.searchRef,
        search_date: input.searchDate,
        ...(serviceProof === undefined ? {} : { service_proof: serviceProof }),
        confirmations: {
          no_other_in_progress: confirmations.noOtherInProgress,
          service_given: confirmations.serviceGiven,
          data_correct: confirmations.dataCorrect,
          ...(confirmations.accountantNotified ? { accountant_notified: true } : {}),
        },
      },
      { authScope: "platform" },
    );
  },

  resend: async (cfdiId: string): Promise<void> => {
    await apiClient.post(
      `/platform/saas-cfdis/${encodeURIComponent(cfdiId)}/resend`,
      {},
      { authScope: "platform" },
    );
  },

  requestFiscalReceiver: async (accountId: string): Promise<{ sentAt: string }> => {
    const response = await apiClient.post<ApiSingleResponse<{ sent_at: string }>>(
      `/platform/accounts/${encodeURIComponent(accountId)}/fiscal-receiver/request`,
      {},
      { authScope: "platform" },
    );
    return { sentAt: response.data.sent_at };
  },

  putFiscalReceiver: async (
    accountId: string,
    input: PlatformFiscalReceiverInput,
  ): Promise<PlatformFiscalReceiverSaveResult> => {
    const response = await apiClient.put<
      ApiSingleResponse<{
        fiscal_receiver: ApiFiscalReceiver;
        cfdi_effects?: { substitutes_held?: number; substitutes_resumed?: number };
      }>
    >(
      `/platform/accounts/${encodeURIComponent(accountId)}/fiscal-receiver`,
      {
        legal_name: input.legalName,
        rfc: input.rfc,
        postal_code: input.postalCode,
        tax_regime: input.taxRegime,
        ...(input.cfdiUse ? { cfdi_use: input.cfdiUse } : {}),
        ...(input.billingEmail !== undefined
          ? { billing_email: input.billingEmail }
          : {}),
      },
      { authScope: "platform" },
    );
    const effects = response.data.cfdi_effects;
    return {
      fiscalReceiver: mapFiscalReceiver(response.data.fiscal_receiver),
      substitutesHeld: effects?.substitutes_held ?? 0,
      substitutesResumed: effects?.substitutes_resumed ?? 0,
    };
  },

  getEmitter: async (): Promise<PlatformEmitterProfile> => {
    const response = await apiClient.get<ApiSingleResponse<Record<string, unknown>>>(
      "/platform/billing/emitter",
      { authScope: "platform" },
    );
    return mapEmitter(response.data);
  },

  putEmitter: async (input: PlatformEmitterUpdateInput): Promise<PlatformEmitterProfile> => {
    const response = await apiClient.put<ApiSingleResponse<Record<string, unknown>>>(
      "/platform/billing/emitter",
      {
        rfc: input.rfc,
        legal_name: input.legalName,
        tax_regime: input.taxRegime,
        expedition_postal_code: input.expeditionPostalCode,
      },
      { authScope: "platform" },
    );
    return mapEmitter(response.data);
  },

  uploadCsd: async (files: {
    certificate: File;
    privateKey: File;
    password: string;
  }): Promise<{ number: string | null; validTo: string | null; daysLeft: number | null }> => {
    const body = new FormData();
    body.append("certificate", files.certificate);
    body.append("private_key", files.privateKey);
    body.append("password", files.password);
    const response = await apiClient.put<
      ApiSingleResponse<{
        number?: string | null;
        valid_to?: string | null;
        days_left?: number | null;
        csd?: { number?: string | null; valid_to?: string | null; days_left?: number | null };
      }>
    >("/platform/billing/emitter/csd", body, {
      authScope: "platform",
      headers: { "Content-Type": "multipart/form-data" },
    });
    const data = response.data;
    const csd = data.csd ?? data;
    return {
      number: csd.number ?? null,
      validTo: csd.valid_to ?? null,
      daysLeft: csd.days_left ?? null,
    };
  },
};
