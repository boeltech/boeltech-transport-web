import {
  apiClient,
  type ApiActionResponse,
  type ApiSingleResponse,
} from "@shared/api";
import type {
  BillingAccess,
  BillingArrears,
  BillingEntitlements,
  BillingFiscalReceiver,
  BillingFiscalReceiverInput,
  BillingPaymentMethod,
  BillingSaasInvoice,
  BillingSaasInvoiceListParams,
  BillingSetupIntent,
  BillingSubscription,
  BillingUsage,
  BillingBankTransfer,
  BillingTransferNotice,
  BillingTransferNotices,
  SaasInvoicePayResult,
  TransferNoticeCorrectionInput,
  TransferNoticeInput,
  TransferNoticeWithdrawInput,
  SaasPaymentSyncResult,
} from "../domain/entities";
import type {
  PendingStamp,
  PendingStampConsultResult,
} from "../domain/pendingStamps";
import {
  mapBillingAccess,
  mapBillingArrears,
  mapBillingEntitlements,
  mapBillingPaymentMethod,
  mapBillingSaasInvoiceList,
  mapBillingSetupIntent,
  mapBillingSubscription,
  mapBillingUsage,
  mapBillingBankTransfer,
  mapBillingTransferNotice,
  mapBillingTransferNotices,
  mapPendingStamp,
  mapPendingStampConsultResult,
  mapSaasInvoicePayResult,
  mapSaasPaymentSyncResult,
  type ApiBillingAccess,
  type ApiBillingArrears,
  type ApiBillingEntitlements,
  type ApiBillingPaymentMethod,
  type ApiBillingSaasInvoice,
  type ApiBillingSetupIntent,
  type ApiBillingSubscription,
  type ApiBillingUsage,
  type ApiBillingBankTransfer,
  type ApiBillingTransferNotice,
  type ApiBillingTransferNotices,
  type ApiPendingStamp,
  type ApiPendingStampConsultResult,
  type ApiSaasInvoicePayResult,
  type ApiSaasPaymentSyncResult,
} from "./mappers";

const BASE = "/billing";
const INVOICES = "/invoices";
const TRANSFER_NOTICES = `${BASE}/transfer-notices`;

/** Un comprobante de 10 MB tarda más que el límite normal con una red lenta. */
const RECEIPT_TIMEOUT_MS = 120_000;
const MULTIPART_UPLOAD = {
  headers: { "Content-Type": "multipart/form-data" },
  timeout: RECEIPT_TIMEOUT_MS,
};

function transferNoticeFormData(input: TransferNoticeInput): FormData {
  const form = new FormData();
  form.append("invoice_ids", JSON.stringify(input.invoiceIds));
  form.append("paid_on", input.paidOn);
  if (input.trackingKey) form.append("tracking_key", input.trackingKey);
  form.append("idempotency_key", input.idempotencyKey);
  if (input.receipt) form.append("receipt", input.receipt);
  return form;
}

interface ApiBillingFiscalReceiver {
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
}

function mapBillingFiscalReceiver(
  r: ApiBillingFiscalReceiver,
): BillingFiscalReceiver {
  return {
    legalName: r.legal_name,
    rfc: r.rfc,
    postalCode: r.postal_code,
    taxRegime: r.tax_regime,
    cfdiUse: r.cfdi_use,
    billingEmail: r.billing_email,
    complete: r.complete,
    missing: r.missing ?? [],
    errors: r.errors ?? [],
    updatedAt: r.updated_at,
  };
}

export const billingApi = {
  getAccess: async (): Promise<BillingAccess> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingAccess>>(
      `${BASE}/access`,
    );
    return mapBillingAccess(response.data);
  },

  getSubscription: async (): Promise<BillingSubscription | null> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingSubscription | null>
    >(`${BASE}/subscription`);
    if (response.data == null) {
      return null;
    }
    return mapBillingSubscription(response.data);
  },

  getUsage: async (): Promise<BillingUsage> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingUsage>>(
      `${BASE}/usage`,
    );
    return mapBillingUsage(response.data);
  },

  getEntitlements: async (): Promise<BillingEntitlements> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingEntitlements>
    >(`${BASE}/entitlements`);
    return mapBillingEntitlements(response.data);
  },

  getArrears: async (): Promise<BillingArrears> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingArrears>>(
      `${BASE}/arrears`,
    );
    return mapBillingArrears(response.data);
  },

  getBankTransfer: async (): Promise<BillingBankTransfer> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingBankTransfer>
    >(`${BASE}/bank-transfer`);
    return mapBillingBankTransfer(response.data);
  },

  getTransferNotices: async (): Promise<BillingTransferNotices> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingTransferNotices>
    >(TRANSFER_NOTICES);
    return mapBillingTransferNotices(response.data);
  },

  createTransferNotice: async (
    input: TransferNoticeInput,
  ): Promise<BillingTransferNotice | null> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiBillingTransferNotice>
    >(TRANSFER_NOTICES, transferNoticeFormData(input), MULTIPART_UPLOAD);
    return mapBillingTransferNotice(response.data);
  },

  correctTransferNotice: async (
    input: TransferNoticeCorrectionInput,
  ): Promise<BillingTransferNotice | null> => {
    const form = transferNoticeFormData(input);
    form.append("expected_version", String(input.expectedVersion));
    form.append("receipt_action", input.receiptAction);
    const response = await apiClient.post<
      ApiSingleResponse<ApiBillingTransferNotice>
    >(
      `${TRANSFER_NOTICES}/${encodeURIComponent(input.noticeId)}/corrections`,
      form,
      MULTIPART_UPLOAD,
    );
    return mapBillingTransferNotice(response.data);
  },

  withdrawTransferNotice: async (
    input: TransferNoticeWithdrawInput,
  ): Promise<void> => {
    await apiClient.post(
      `${TRANSFER_NOTICES}/${encodeURIComponent(input.noticeId)}/withdraw`,
      { expectedVersion: input.expectedVersion },
    );
  },

  /** La API lo manda como adjunto, con su propio nombre. */
  downloadTransferReceipt: async (noticeId: string): Promise<void> => {
    await apiClient.downloadFile(
      `${TRANSFER_NOTICES}/${encodeURIComponent(noticeId)}/receipt`,
      "comprobante",
      { timeout: RECEIPT_TIMEOUT_MS },
    );
  },

  listPaymentMethods: async (): Promise<BillingPaymentMethod[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingPaymentMethod[]>
    >(`${BASE}/payment-methods`);
    return (response.data ?? []).map(mapBillingPaymentMethod);
  },

  createSetupIntent: async (): Promise<BillingSetupIntent> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiBillingSetupIntent>
    >(`${BASE}/payment-methods/setup-intent`);
    return mapBillingSetupIntent(response.data);
  },

  confirmSetupIntent: async (
    setupIntentId: string,
  ): Promise<BillingPaymentMethod> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiBillingPaymentMethod>
    >(`${BASE}/payment-methods/confirm`, { setupIntentId });
    return mapBillingPaymentMethod(response.data);
  },

  setDefaultPaymentMethod: async (
    paymentMethodId: string,
  ): Promise<BillingPaymentMethod> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiBillingPaymentMethod>
    >(`${BASE}/payment-methods/${paymentMethodId}/default`);
    return mapBillingPaymentMethod(response.data);
  },

  deletePaymentMethod: async (paymentMethodId: string): Promise<void> => {
    await apiClient.delete<ApiActionResponse>(
      `${BASE}/payment-methods/${paymentMethodId}`,
    );
  },

  paySaasInvoice: async (invoiceId: string): Promise<SaasInvoicePayResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiSaasInvoicePayResult>
    >(`${BASE}/saas-invoices/${invoiceId}/pay`);
    return mapSaasInvoicePayResult(response.data);
  },

  syncSaasInvoicePayment: async (
    invoiceId: string,
  ): Promise<SaasPaymentSyncResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiSaasPaymentSyncResult>
    >(`${BASE}/saas-invoices/${invoiceId}/payment-sync`);
    return mapSaasPaymentSyncResult(response.data);
  },

  listSaasInvoices: async (
    params: BillingSaasInvoiceListParams,
  ): Promise<BillingSaasInvoice[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingSaasInvoice[]>
    >(`${BASE}/saas-invoices`, { params });
    return mapBillingSaasInvoiceList(response.data);
  },

  getFiscalReceiver: async (): Promise<BillingFiscalReceiver> => {
    const response = await apiClient.get<
      ApiSingleResponse<{
        fiscal_receiver: ApiBillingFiscalReceiver;
      }>
    >(`${BASE}/fiscal-receiver`);
    return mapBillingFiscalReceiver(response.data.fiscal_receiver);
  },

  putFiscalReceiver: async (
    input: BillingFiscalReceiverInput,
  ): Promise<BillingFiscalReceiver> => {
    const response = await apiClient.put<
      ApiSingleResponse<{
        fiscal_receiver: ApiBillingFiscalReceiver;
      }>
    >(`${BASE}/fiscal-receiver`, {
      legal_name: input.legalName,
      rfc: input.rfc,
      postal_code: input.postalCode,
      tax_regime: input.taxRegime,
      ...(input.cfdiUse ? { cfdi_use: input.cfdiUse } : {}),
      ...(input.billingEmail !== undefined
        ? { billing_email: input.billingEmail }
        : {}),
    });
    return mapBillingFiscalReceiver(response.data.fiscal_receiver);
  },

  /** HS-47 — facturas propias ya enviadas; la API las entrega también sin plan. */
  listPendingStamps: async (): Promise<PendingStamp[]> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPendingStamp[]>>(
      `${INVOICES}/pending-stamps`,
    );
    return response.data.map(mapPendingStamp);
  },

  /** Pregunta al PAC por un envío ya hecho. No timbra. */
  consultPendingStamp: async (
    invoiceId: string,
  ): Promise<PendingStampConsultResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPendingStampConsultResult>
    >(`${INVOICES}/${encodeURIComponent(invoiceId)}/consult-pac`);
    return mapPendingStampConsultResult(response.data);
  },

  downloadPendingStamp: async (
    invoiceId: string,
    kind: "pdf" | "xml",
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${INVOICES}/${encodeURIComponent(invoiceId)}/${kind}`,
      `cfdi.${kind}`,
    );
  },

  /**
   * Descarga XML SaaS. Basename = Content-Disposition del API
   * (`cfdi-{Serie}-{Folio}.xml`); `filename` solo si falta el header.
   */
  downloadSaasCfdiXml: async (
    invoiceId: string,
    cfdiId: string,
    filename = "cfdi.xml",
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${BASE}/saas-invoices/${encodeURIComponent(invoiceId)}/cfdis/${encodeURIComponent(cfdiId)}/xml`,
      filename,
    );
  },

  /**
   * Descarga PDF SaaS. Basename = Content-Disposition del API
   * (`cfdi-{Serie}-{Folio}.pdf`); `filename` solo si falta el header.
   */
  downloadSaasCfdiPdf: async (
    invoiceId: string,
    cfdiId: string,
    filename = "cfdi.pdf",
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${BASE}/saas-invoices/${encodeURIComponent(invoiceId)}/cfdis/${encodeURIComponent(cfdiId)}/pdf`,
      filename,
    );
  },
};
