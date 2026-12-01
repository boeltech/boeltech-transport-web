import type {
  ExpensesByCategoryFilters,
  ExpensesByDimensionFilters,
  FinanceInvoiceListFilters,
  IncomeByMonthFilters,
  InvoicesByStatusMonthFilters,
  ProfitabilityAggregateFilters,
  ProfitabilityTripsFilters,
} from "./entities";

/**
 * Query keys de finance — contrato de invalidación (approvals hub + invoicing).
 */
export const financeQueryKeys = {
  all: ["finance"] as const,
  summary: () => [...financeQueryKeys.all, "summary"] as const,
  statement: () => [...financeQueryKeys.all, "statement"] as const,
  pendingRelationCount: (clientRfc: string) =>
    [...financeQueryKeys.all, "pending-relation-count", clientRfc] as const,
  agingSummary: () => [...financeQueryKeys.all, "aging-summary"] as const,
  agingByClient: (clientRfc?: string) =>
    [...financeQueryKeys.all, "aging-by-client", clientRfc ?? "all"] as const,
  agingClientInvoices: (clientRfc: string) =>
    [...financeQueryKeys.all, "aging-client-invoices", clientRfc] as const,
  profitabilityTrips: (filters: ProfitabilityTripsFilters) =>
    [...financeQueryKeys.all, "profitability-trips", filters] as const,
  profitabilityAggregate: (filters: ProfitabilityAggregateFilters) =>
    [...financeQueryKeys.all, "profitability-aggregate", filters] as const,
  expensesByCategory: (filters: ExpensesByCategoryFilters) =>
    [...financeQueryKeys.all, "expenses-by-category", filters] as const,
  expensesByDimension: (filters: ExpensesByDimensionFilters) =>
    [...financeQueryKeys.all, "expenses-by-dimension", filters] as const,
  invoicesList: (filters?: FinanceInvoiceListFilters) =>
    [...financeQueryKeys.all, "invoices-list", filters] as const,
  clientInvoicePayments: (clientId: string, page: number, limit: number) =>
    [
      ...financeQueryKeys.all,
      "client-invoice-payments",
      clientId,
      page,
      limit,
    ] as const,
  incomeByMonth: (filters: IncomeByMonthFilters) =>
    [...financeQueryKeys.all, "income-by-month", filters] as const,
  invoicesByStatusMonth: (filters: InvoicesByStatusMonthFilters) =>
    [...financeQueryKeys.all, "invoices-by-status-month", filters] as const,
  monthlyPerformance: (months: number) =>
    [...financeQueryKeys.all, "monthly-performance", months] as const,
  /** Prefijo de invalidación del tab Excepciones REP (poll live). */
  repExceptionsRoot: () =>
    [...financeQueryKeys.all, "rep-exceptions"] as const,
  repExceptions: (
    receiverRfc: string | null,
    page: number,
    limit: number,
  ) =>
    [...financeQueryKeys.repExceptionsRoot(), receiverRfc, page, limit] as const,
  repStatusByIds: (idsKey: string) =>
    [...financeQueryKeys.all, "rep-status", idsKey] as const,
  openPpdInvoices: (filters: {
    clientId?: string | null;
    receiverRfc: string | null;
    search: string | null;
    cobrosBucket: string | null;
    page: number;
    limit: number;
  }) => [...financeQueryKeys.all, "open-ppd", filters] as const,
  /** Prefijo de invalidación del KPI open-ppd-summary (poll live). */
  openPpdSummaryRoot: () =>
    [...financeQueryKeys.all, "open-ppd-summary"] as const,
  openPpdSummary: (receiverRfc: string | null, search: string | null) =>
    [...financeQueryKeys.openPpdSummaryRoot(), receiverRfc, search] as const,
  /** Prefijo de invalidación bandeja Efectivo por cobrar. */
  operationalCashPendingRoot: () =>
    [...financeQueryKeys.all, "operational-cash-pending"] as const,
  operationalCashPending: (filters: {
    clientId: string | null;
    page: number;
    limit: number;
    cobrosBucket: string | null;
  }) =>
    [...financeQueryKeys.operationalCashPendingRoot(), filters] as const,
  /** Prefijo cobro por lote (candidatos, detalle, lista por cliente). */
  operationalReceiptBatchesRoot: () =>
    [...financeQueryKeys.all, "operational-receipt-batches"] as const,
  operationalReceiptBatchCandidates: (clientId: string) =>
    [
      ...financeQueryKeys.operationalReceiptBatchesRoot(),
      "candidates",
      clientId,
    ] as const,
  operationalReceiptBatch: (batchId: string) =>
    [...financeQueryKeys.operationalReceiptBatchesRoot(), "detail", batchId] as const,
  clientOperationalReceiptBatches: (
    clientId: string,
    filters: { page: number; limit: number; includeVoided: boolean },
  ) =>
    [
      ...financeQueryKeys.operationalReceiptBatchesRoot(),
      "by-client",
      clientId,
      filters,
    ] as const,
  /** Prefijo detalle unificado del cobro (F3). */
  collectionDetailRoot: () =>
    [...financeQueryKeys.all, "collection-detail"] as const,
  paymentCollectionDetail: (paymentId: string) =>
    [...financeQueryKeys.collectionDetailRoot(), "payment", paymentId] as const,
  receiptCollectionDetail: (receiptId: string) =>
    [...financeQueryKeys.collectionDetailRoot(), "receipt", receiptId] as const,
  /** GET /finance/collections-week — Cobrado esta semana. */
  collectionsWeek: () =>
    [...financeQueryKeys.all, "collections-week"] as const,
};
