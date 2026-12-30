export { invoiceQueryKeys } from "@features/invoicing/domain";
export { invalidateInvoiceQueries } from "./invalidateInvoiceQueries";
export {
  buildInvoiceCreateHref,
  type InvoiceCreateHrefParams,
} from "./invoiceCreateHref";
export {
  evictInvoicePrefillQueries,
  useInvoices,
  useInvoice,
  useInvoicePayments,
  useInvoicePrefill,
  useCreateInvoice,
  useUpdateInvoice,
  useUpdateInternalNotes,
  useDeleteInvoice,
  useTripRateOnDelete,
  useStampInvoice,
  useCancelInvoice,
  useRegisterPayment,
  useRetryRepStamp,
  useSubstituteStampedInvoice,
  useResumeSubstitutionCancel,
  useOpenInvoicePdf,
  downloadInvoiceXml,
  downloadRepXml,
  useOpenRepPdf,
  useDownloadInvoiceXml,
  useDownloadRepXml,
  useInvoiceSendRecipients,
  usePaymentSendRecipients,
  useSendInvoice,
} from "./hooks/useInvoices";

export { useDispatchDocuments } from "./hooks/useDispatchDocuments";

export { useInvoiceReceiverClientType } from "./hooks/useInvoiceReceiverClientType";

export { useSendInvoicesBatch } from "./hooks/useSendInvoicesBatch";
export type {
  SendInvoiceBatchGroupItem,
  SendInvoiceBatchResultItem,
} from "./hooks/useSendInvoicesBatch";

export { useStampingReadiness } from "./hooks/useStampingReadiness";

export { useCartaPorteReadiness } from "./hooks/useCartaPorteReadiness";
export type { UseCartaPorteReadinessParams } from "./hooks/useCartaPorteReadiness";
export { useDraftCartaPorteCheck } from "./hooks/useDraftCartaPorteCheck";
export {
  armCartaPorteReadinessRefreshOnReturn,
  isCartaPorteReadinessRefreshArmed,
  useRefreshCartaPorteReadinessOnReturn,
  invalidateCartaPorteReadinessQueries,
} from "./hooks/useRefreshCartaPorteReadinessOnReturn";

export {
  useConsultPac,
  useConsultSatStatus,
  useDownloadCancellationReceipt,
  downloadCancellationReceiptFile,
} from "./hooks/useInvoicePacSat";

export {
  invalidateDispatchLists,
  pollSendBatchUntilSettled,
} from "./hooks/sendBatchPoll";

export {
  prefetchInvoiceLinkedTrips,
  buildStopsByIdFromCache,
  buildTripsByIdFromCache,
  findMissingTripCorrectionStopIds,
  useInvoiceLinkedTripsLoading,
  fetchTripDetailForSubstitution,
  tripDetailQueryOptions,
} from "./substitutionTripPrefetch";

export {
  useInvoiceBulkDownloadPreview,
  useCreateInvoiceBulkDownload,
  getBulkDownloadInProgressActiveId,
  useInvoiceBulkDownload,
  invalidateNotificationsAfterBulkDownloadTerminal,
  useMyInvoiceBulkDownloads,
  useDownloadInvoiceBulkDownloadPart,
} from "./hooks/useInvoiceBulkDownload";
