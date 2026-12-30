import type { FinancialBucket, TripFinancialScope } from "@boeltech/cfdi-domain";
import type { CollectionChannel } from "./collectionDetail";
import type { RepCorrection } from "@shared/rep-correction";

export type { CollectionChannel };

export type ProfitabilityStatus =
  | "high"
  | "medium"
  | "low"
  | "breakeven"
  | "loss";

export type {
  TripFinancialScope as ProfitabilityScope,
  FinancialBucket,
} from "@boeltech/cfdi-domain";

export type ProfitabilityDimension =
  | "client"
  | "vehicle"
  | "driver"
  | "route"
  | "month";

export interface ChannelMoneySnapshot {
  receivable: number;
  collectedThisMonth: number;
  overdue: number;
}

export interface FinanceSummary {
  totalReceivable: number;
  collectedThisMonth: number;
  totalOverdue: number;
  expensesThisMonth: number;
  invoicesByStatus: {
    draft: number;
    stamped: number;
    cancellationPending: number;
    cancelled: number;
  };
  /** Q21 — desglose con / sin factura. */
  byChannel?: {
    withInvoice: ChannelMoneySnapshot;
    withoutInvoice: ChannelMoneySnapshot;
  };
}

/** Cliente de un Estado de cuenta descargable: por RFC o por id, no ambos. */
export type AccountStatementTarget =
  | { clientRfc: string }
  | { clientId: string; clientName: string };

export interface AccountStatementItem {
  clientId?: string | null;
  clientRfc: string;
  clientName: string;
  totalInvoiced: number;
  totalPaid: number;
  /**
   * Por cobrar total (con + sin factura) tras merge F0b.
   * Con factura sola = saldo factura; sin factura sola = saldo operativo.
   */
  balanceDue: number;
  /** Saldo operativo sin factura (Q17). */
  operationalBalance: number;
  /** Todas las facturas stamped del cliente (histórico). */
  invoiceCount: number;
  /** Facturas PPD con saldo (mismo predicado que cola Cobros). */
  openInvoiceCount: number;
  /** Facturas con saldo, PUE y PPD: las que lista el Estado de cuenta. */
  invoicesWithBalanceCount: number;
  /** Viajes con saldo operativo pendiente. */
  operationalTripCount: number;
  overdueAmount: number;
  /** K6 — último cobro cross-canal. */
  lastCollectionAt: string | null;
  lastCollectionChannel: CollectionChannel | null;
}

/** Conteo de la relación de pendientes al corte (`format=count`). */
export interface PendingRelationCount {
  invoiceCount: number;
  /** Día de corte `YYYY-MM-DD` (CDMX). Vacío si el API no lo trae así. */
  generatedOn: string;
}

export type PendingRelationFileFormat = "pdf" | "csv";

export type ProfitabilityRevenueSource = "trip_base_rate" | "invoice_subtotal";

/** ADR-0108 — base de margen reportada en `meta.margin_basis` (opcional). */
export type MarginBasis = "trip_expenses" | "operational";

export interface ProfitabilityTripItem {
  tripId: string;
  tripCode: string;
  clientName: string | null;
  vehicleId: string;
  driverId: string;
  originCity: string;
  destinationCity: string;
  scheduledDeparture: string;
  revenue: number;
  actualTotal: number;
  grossMargin: number | null;
  grossMarginPct: number | null;
  profitabilityStatus: ProfitabilityStatus | null;
  /** ADR-0108 — comisión liquidación approved|disbursed. */
  tripCommissionTotal?: number;
  /** ADR-0108 — gasto de viaje + comisión. */
  operationalCost?: number;
  operationalMargin?: number | null;
  operationalMarginPct?: number | null;
  operationalProfitabilityStatus?: ProfitabilityStatus | null;
  hasPendingExpenses: boolean;
  tripStatus?: string;
  financialBucket?: FinancialBucket;
  projectedRevenue?: number;
  recognizedRevenue?: number;
  revenueSource?: ProfitabilityRevenueSource | null;
  cancelledInvoiceRevenue?: number;
  /** ISO timestamp when mv_trip_financial_snapshot was last refreshed (optional; future UX). */
  snapshotRefreshedAt?: string;
  /** ADR-0116 — ausentes en API anterior. */
  vehicleUnitNumber?: string | null;
  isFalseTrip?: boolean;
  route?: ProfitabilityTripRoute | null;
  /** `null` si el viaje no está completado o la bandera está apagada. */
  km?: ProfitabilityTripKm | null;
}

export interface ProfitabilityTripRoute {
  key: string;
  label: string;
  shortLabel: string;
  intermediateStops: number;
}

export interface ProfitabilityTripKm {
  /** `null` si `status` es `excluded`. */
  value: number | null;
  status: "measured" | "estimated" | "to_review" | "excluded";
  exclusionReason: CostExclusionReason | null;
}

export interface ProfitabilityTripsResponse {
  data: ProfitabilityTripItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  aggregates: {
    totalRevenue: number;
    totalActual: number;
    blendedMargin: number;
    blendedMarginPct: number | null;
    /** ADR-0108 */
    totalTripCommission?: number;
    totalOperationalCost?: number;
    blendedOperationalMargin?: number;
    blendedOperationalMarginPct?: number | null;
    totalProjectedRevenue: number;
    totalCancellationLoss: number;
    totalCancelledInvoiceRevenue: number;
    byProfitabilityStatus: Record<ProfitabilityStatus, number>;
    /** Conteo por estado con base operativa; ausente en API anterior. */
    byOperationalProfitabilityStatus?: Record<ProfitabilityStatus, number>;
    /** Gasto aprobado de viajes sin completar (no se resta del margen). */
    unrealizedActualTotal?: number;
    /** Lo mismo más comisión. */
    unrealizedOperationalCost?: number;
  };
  /** ADR-0108 — si el API lo envía. */
  marginBasis?: MarginBasis;
  /** ISO de la última actualización de las cifras (`meta.snapshot_refreshed_at`). */
  snapshotRefreshedAt?: string;
}

/** ADR-0116 — por qué un viaje completado no cuenta por km (o por viaje, en ruta). */
export type CostExclusionReason =
  | "vehicle_changed"
  | "missing_reading"
  | "zero_km"
  | "over_limit"
  | "no_approved_expense"
  | "false_trip";

export interface CostTotals {
  revenue: number;
  operationalCost: number;
  operationalMargin: number;
}

export interface CostTripRef {
  tripId: string;
  tripCode: string;
}

/** Km e importes de los viajes que cuentan por km. */
export interface CostKmBlock extends CostTotals {
  /** `null` si ningún viaje cuenta; nunca 0. */
  totalKm: number | null;
  avgKm: number | null;
  tripsCounted: number;
  /** Viajes completados del grupo. */
  tripsTotal: number;
  tripsEstimated: number;
  tripsToReview: number;
  lowCoverage: boolean;
}

export interface CostPerTripBlock extends CostTotals {
  tripsCounted: number;
  typicalCost: number | null;
  mostExpensive: (CostTripRef & { operationalCost: number }) | null;
  cheapest: (CostTripRef & { operationalCost: number }) | null;
}

export interface CostBreakdownItem {
  category: "fuel" | "tolls" | "commission" | "other";
  total: number;
  perUnit: number;
  pct: number;
}

export interface CostExclusionItem extends CostTotals {
  reason: CostExclusionReason;
  trips: number;
  sample: CostTripRef[];
}

export interface CostPendingBlock {
  tripsWithoutCommission: number;
  tripsWithPendingExpenses: number;
  tripsProvisional: number;
}

export interface ProfitabilityVehicleInfo {
  unitNumber: string;
  licensePlate: string | null;
  type: string | null;
}

export interface ProfitabilityRouteInfo {
  kind: "municipality" | "address" | "local" | "unidentified";
  origin: string | null;
  destination: string | null;
  isFrequent: boolean;
  frequencyTrips: number;
}

/** Totales de la agrupación (`meta.totals`). */
export interface ProfitabilityCostTotals {
  groups: number;
  tripCount: number;
  totalRevenue: number;
  totalOperationalCost: number;
  blendedOperationalMargin: number;
  blendedOperationalMarginPct: number | null;
  km: CostKmBlock | null;
  perKm: CostTotals | null;
  pending: CostPendingBlock | null;
}

export interface ProfitabilityAggregateItem {
  key: string;
  label: string;
  tripCount: number;
  totalRevenue: number;
  totalActual: number;
  blendedMargin: number;
  blendedMarginPct: number | null;
  /** ADR-0108 */
  totalTripCommission?: number;
  totalOperationalCost?: number;
  blendedOperationalMargin?: number;
  blendedOperationalMarginPct?: number | null;
  /**
   * ADR-0116 — ausentes en API anterior. Los bloques de costo son `null` con la
   * bandera apagada o si la dimensión no es unidad ni ruta.
   */
  vehicle?: ProfitabilityVehicleInfo | null;
  route?: ProfitabilityRouteInfo | null;
  completed?: (CostTotals & { trips: number }) | null;
  km?: CostKmBlock | null;
  perKm?: CostTotals | null;
  perTrip?: CostPerTripBlock | null;
  costBreakdown?: CostBreakdownItem[] | null;
  exclusions?: CostExclusionItem[] | null;
  pending?: CostPendingBlock | null;
}

export interface ProfitabilityAggregateResponse {
  items: ProfitabilityAggregateItem[];
  /** Ausente en API anterior. */
  marginBasis?: MarginBasis;
  /** `true`: hay cifras por km y por viaje. Ausente en API anterior. */
  costAnalysis?: boolean;
  frequentMinTrips?: number;
  totals?: ProfitabilityCostTotals | null;
  /** Solo en ruta. */
  frequentTotals?: ProfitabilityCostTotals | null;
  otherTotals?: ProfitabilityCostTotals | null;
}

export type AgingBucket = "0-30" | "31-60" | "61-90" | "90+";

/** Tramo operacional «Por salir» (Q18). */
export type OperationalAgingBucket = AgingBucket | "upcoming";

export interface AgingBucketTotals {
  invoiceCount: number;
  totalBalance: number;
}

/** Q19 — DSO por canal; `blended` ponderado por monto cobrado 30 d. */
export interface DsoByChannel {
  invoiced: number | null;
  operational: number | null;
  blended: number | null;
}

export interface AgingSummary {
  totalReceivable: number;
  /** Siempre objeto; API legacy número → se normaliza en el mapper. */
  dso30d: DsoByChannel;
  buckets: Record<AgingBucket, AgingBucketTotals>;
  byChannel?: {
    withInvoice: {
      totalReceivable: number;
      buckets: Record<AgingBucket, AgingBucketTotals>;
    };
    withoutInvoice: {
      totalReceivable: number;
      buckets: Record<OperationalAgingBucket, AgingBucketTotals>;
    };
  };
}

export interface AgingByClientItem {
  clientRfc: string;
  clientName: string;
  totalBalance: number;
  invoiceCount: number;
  operationalTripCount?: number;
  bucket030: number;
  bucket3160: number;
  bucket6190: number;
  bucket90Plus: number;
  /** Presente si el API lo expone (F0b+). */
  bucketUpcoming?: number;
}

export interface AgingClientInvoiceItem {
  invoiceId: string;
  receiverRfc: string;
  receiverName: string;
  total: number;
  balanceDue: number;
  issuedDate: string;
  dueDate: string;
  agingBucket: AgingBucket;
}

export interface ExpensesByCategory {
  periods: string[];
  series: Record<string, number[]>;
  total: number[];
}

export interface ExpensesByDimensionItem {
  key: string;
  label: string;
  tripCount: number;
  totalExpenses: number;
  avgExpensePerTrip: number;
}

export interface ProfitabilityTripsFilters {
  from?: string;
  to?: string;
  clientId?: string;
  vehicleId?: string;
  driverId?: string;
  origin?: string;
  destination?: string;
  /** `key` de la agrupación por ruta, sin interpretar; el API ignora origin/destination si viene. */
  routeKey?: string;
  /** Solo viajes sin cliente; no se combina con `clientId`. */
  clientUnassigned?: boolean;
  profitabilityStatus?: ProfitabilityStatus[];
  /** Si viene, el API la usa en lugar de `profitabilityStatus`. */
  operationalProfitabilityStatus?: ProfitabilityStatus[];
  sortBy?:
    | "scheduledDeparture"
    | "revenue"
    | "actualTotal"
    | "grossMarginPct"
    | "operationalMarginPct";
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
  scope?: TripFinancialScope;
}

export interface ProfitabilityAggregateFilters {
  dimension: ProfitabilityDimension;
  /** Solo los viajes de esa unidad; un API anterior lo ignora. */
  vehicleId?: string;
  from?: string;
  to?: string;
  sortBy?:
    | "tripCount"
    | "totalRevenue"
    | "totalActual"
    | "blendedMargin"
    | "blendedMarginPct";
  sortOrder?: "asc" | "desc";
  scope?: TripFinancialScope;
}

export interface ExpensesByCategoryFilters {
  from?: string;
  to?: string;
  granularity?: "day" | "week" | "month";
  vehicleId?: string;
  driverId?: string;
}

export interface ExpensesByDimensionFilters {
  dimension: "vehicle" | "driver" | "client" | "route";
  from?: string;
  to?: string;
  category?: string;
  vehicleId?: string;
  sortBy?: "total" | "tripCount" | "avgExpensePerTrip";
  sortOrder?: "asc" | "desc";
}

import type { InvoiceBillingScope } from "@features/invoicing";

export type FinanceInvoiceStatus =
  | "draft"
  | "stamping"
  | "stamped"
  | "cancellation_pending"
  | "cancelled";

/**
 * F0 D.8 — fase de cobranza PUE en listado (`pue_collection`).
 * `deadline` es el límite de la primera PUE de la cadena; `deadlineFromOriginal`, si viene de una
 * factura a la que esta sustituye (HS-51).
 */
export type FinancePueCollectionPhase =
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

/** F0 — diagnóstico de último rechazo de timbrado en listado. */
export interface FinanceLastStampError {
  readonly code: string | null;
  readonly message: string | null;
  readonly pacCode: string | null;
  readonly hint: string | null;
  readonly at: string | null;
}

/** R1 — motivo único de «Requieren atención» (prioridad FA2). */
export type FinanceAttentionReason =
  | "stamp_failed"
  | "stamp_no_response"
  | "substitution_cancel_pending"
  | "pue_sin_cobro"
  | "fiscal_attention";

/** F0/F7 D.9 — estados de pago del portal (X22=A). */
export type FinancePortalPaymentStatus =
  | "por_pagar"
  | "vencida"
  | "pagada"
  | "cancelada";

/** R1 — `meta.bucket_counts` (opt-in `include_bucket_counts=true`). */
export interface FinanceInvoiceBucketCounts {
  readonly requiresAttention: number;
  readonly drafts: number;
  readonly unsent: number;
  readonly vigentes: number;
  readonly cancellationPending: number;
  readonly cancelled: number;
}

/**
 * Cierre V5 A2 — `meta.portal_bucket_counts` (actor client): conteo por bucket
 * sobre todas las facturas del cliente. `porPagar` incluye vencidas.
 */
export interface FinancePortalBucketCounts {
  readonly porPagar: number;
  readonly pagada: number;
  readonly cancelada: number;
}

/** Cierre V5 A2 — `GET /invoices?portal_payment_status=` (bucket del portal en servidor). */
export type FinancePortalPaymentStatusFilter = "por_pagar" | "pagada" | "cancelada";

/** R3 — `meta.portal_summary` (actor client). */
export interface FinancePortalSummary {
  readonly porPagar: { readonly amount: number; readonly count: number };
  readonly vencido: { readonly amount: number; readonly count: number };
  readonly proximoVencimiento: {
    readonly date: string;
    readonly invoiceId: string;
    readonly serie: string;
    readonly folio: number;
    readonly balance: number;
  } | null;
}

export interface FinanceInvoiceListItem {
  readonly id: string;
  readonly serie: string;
  readonly folio: number;
  readonly receiverRfc: string;
  readonly receiverName: string;
  /** Cliente comercial del listado (`client_id`); portal usa para invoice-payments. */
  readonly clientId: string | null;
  readonly issuedAt: string;
  /** Origen de sustitución (relación 04), si la API lo manda. */
  readonly parentInvoiceId?: string | null;
  /** R3 — vencimiento calendario (`YYYY-MM-DD`); PUE → null. */
  readonly dueDate: string | null;
  readonly paymentMethod: string;
  /** Clave SAT de la forma de pago; «99» es por definir. */
  readonly paymentForm?: string | null;
  readonly total: number;
  readonly balanceDue: number;
  /** Pagos registrados (API total_paid); base para Por cobrar / PUE. */
  readonly totalPaid: number;
  readonly tripCodes: string[];
  readonly status: FinanceInvoiceStatus;
  /** Último envío por correo al cliente (`dispatch_sent_at`). */
  readonly dispatchSentAt: string | null;
  /** ADR-0083 — último ítem de corrida scheduled (listado Finanzas). */
  readonly autoDispatch?: {
    lastItemStatus: string | null;
  } | null;
  /** ADR-0081 / ADR-0068: alcance fiscal en listado Finanzas. */
  readonly billingScope?: InvoiceBillingScope;
  readonly sharePercent?: number | null;
  /** F0 D.8 — null si no PUE / no stamped. */
  readonly pueCollection?: FinancePueCollectionPhase | null;
  /** Presente cuando el PAC/SAT rechazó un intento de timbrado. */
  readonly lastStampError?: FinanceLastStampError | null;
  /** F0/F7 D.9 — solo actor client; staff → null/undefined. */
  readonly portalPaymentStatus?: FinancePortalPaymentStatus | null;
  /** R1 — motivo de atención cuando el listado lo proyecta. */
  readonly attentionReason?: FinanceAttentionReason | null;
  /** W21 — `sat_cancellation_status` (p. ej. `pending_receiver`: cancelación pedida). */
  readonly satCancellationStatus?: string | null;
}

export interface FinanceInvoicePagination {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface FinanceOpenPpdByClient {
  readonly clientId: string | null;
  readonly clientName: string;
  readonly receiverRfc: string;
  readonly invoiceCount: number;
  readonly totalBalance: number;
}

export interface FinanceOpenPpdMeta {
  readonly total: number;
  readonly byClient: readonly FinanceOpenPpdByClient[];
}

export interface PaginatedFinanceInvoices {
  readonly data: FinanceInvoiceListItem[];
  readonly pagination: FinanceInvoicePagination;
  /**
   * open-ppd F0b (`total` / `byClient`) y/o R1/R3
   * (`bucketCounts` / `portalSummary`).
   */
  readonly meta?: {
    readonly total?: number;
    readonly byClient?: FinanceOpenPpdMeta["byClient"];
    readonly bucketCounts?: FinanceInvoiceBucketCounts;
    readonly portalSummary?: FinancePortalSummary;
    /** A2 — presente solo si el API ya filtra el bucket del portal en servidor. */
    readonly portalBucketCounts?: FinancePortalBucketCounts;
  };
}

export interface FinancePayment {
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
  readonly repCfdiUuid: string | null;
  readonly repStampedAt: string | null;
  readonly repStatus: string;
  readonly repAttempts: number;
  readonly repLastError: string | null;
  readonly hasRepXml: boolean;
  readonly repNumParcialidad: number | null;
  readonly repImpSaldoAnt: number | null;
  readonly repImpSaldoInsoluto: number | null;
  readonly repImpPagado: number | null;
}

export type FinanceInvoiceEmailDispatchFilter = "unsent" | "sent";

/** F0 D.8 — filtro «Cómo se cobra › PUE sin cobro». */
export type FinanceInvoiceCobroFilter = "pue_sin_cobro";

/** R7 — «Cómo se cobra» Contado / Crédito (además de cobro=pue_sin_cobro). */
export type FinanceInvoicePaymentMethodFilter = "PUE" | "PPD";

export interface FinanceInvoiceListFilters {
  status?: FinanceInvoiceStatus;
  search?: string;
  page?: number;
  limit?: number;
  /** GET /invoices?email_dispatch= — Sin enviar / enviadas. */
  emailDispatch?: FinanceInvoiceEmailDispatchFilter;
  /** GET /invoices?cobro=pue_sin_cobro — Enmienda PUE PU5. */
  cobro?: FinanceInvoiceCobroFilter;
  /** F0/F7 D.9 — portal: excluir borradores (`exclude_drafts`). */
  excludeDrafts?: boolean;
  /** R1 — unión FA2 «Requieren atención». */
  attention?: boolean;
  /** R1 — adjunta `meta.bucket_counts`. */
  includeBucketCounts?: boolean;
  /** R7 — tipo / alcance fiscal. */
  billingScope?: InvoiceBillingScope;
  /** R3/R7 — periodo de emisión (`date_from` / aliases `issued_from`). */
  dateFrom?: string;
  dateTo?: string;
  /**
   * R7 — Contado/Crédito. API cierre aún no filtra por `payment_method`
   * (anotar en reporte); se envía aditivo por si el contrato lo acepta.
   */
  paymentMethod?: FinanceInvoicePaymentMethodFilter;
  /** A2 — portal: bucket por estado de pago filtrado y paginado en servidor. */
  portalPaymentStatus?: FinancePortalPaymentStatusFilter;
}

/** F0/F7 D.9 — fila de `GET /clients/:id/invoice-payments`. */
export interface ClientInvoicePaymentListItem {
  readonly id: string;
  readonly invoiceId: string;
  readonly invoiceFolioLabel: string;
  readonly amount: number;
  readonly currency: string;
  readonly paymentDate: string;
  readonly paymentForm: string;
  readonly reference: string | null;
  readonly repStatus: string | null;
  readonly repCfdiUuid: string | null;
  readonly createdAt: string;
}

export interface PaginatedClientInvoicePayments {
  readonly data: ClientInvoicePaymentListItem[];
  readonly pagination: FinanceInvoicePagination;
}

export interface IncomeByMonth {
  periods: string[];
  collected: number[];
}

export interface InvoicesByStatusMonth {
  periods: string[];
  series: {
    draft: number[];
    stamped: number[];
    cancellationPending: number[];
    cancelled: number[];
  };
}

export interface IncomeByMonthFilters {
  months?: number;
}

/** Totales de un mes calendario (`YYYY-MM`) de viajes completados. */
export interface PeriodFinancials {
  period: string;
  actualRevenue: number;
  /**
   * Primario de costo del mes (API): legacy `actual_total` o `operational_cost`
   * según `FINANCE_OPERATIONAL_MARGIN_ENABLED`.
   */
  actualCost: number;
  actualMargin: number;
  /** ADR-0108 — siempre aditivo cuando el API lo envía. */
  operationalCost?: number;
  operationalMargin?: number;
  /** Gasto de viaje aprobado del mes (`trip_expenses_cost`); con la comisión suma `operationalCost`. */
  tripExpensesCost?: number;
  /** Comisión a operador autorizada del mes (`trip_commission_cost`). */
  tripCommissionCost?: number;
  /** ADR-0108 — personal de periodo aparte (no resta del costo de viajes). */
  periodPersonnelCost?: number;
  tripCount: number;
  /** Viajes con salida en el mes que aún no están `completed`. */
  incompleteTripCount: number;
  /** Viajes del mes con gastos en cola de aprobación. */
  tripsWithPendingExpenses: number;
  /**
   * Flag del API: el mes todavía puede cambiar (viajes sin terminar o gastos
   * sin aprobar). La UI lo lee; no lo recalcula.
   */
  provisional: boolean;
}

/**
 * `GET /finance/performance/monthly` — `previous[i]` es el mismo mes que
 * `current[i]` un año antes; el último periodo es el mes en curso.
 */
export interface MonthlyPerformance {
  periods: string[];
  current: PeriodFinancials[];
  previous: PeriodFinancials[];
  /** ADR-0108 — si el API lo envía en meta. */
  marginBasis?: MarginBasis;
}

export interface InvoicesByStatusMonthFilters {
  months?: number;
}

export type FinanceRepExceptionStatus =
  | "pending"
  | "failed"
  | "restamp_pending"
  | "cancelling";

export type FinanceRepDeadlineStatus = "ok" | "approaching" | "overdue";

export interface FinanceRepExceptionAllocation {
  readonly ingressInvoiceId: string;
  readonly amount: number;
  readonly serie: string;
  readonly folio: number;
}

export interface FinanceRepExceptionItem {
  readonly paymentId: string;
  readonly paymentDate: string;
  readonly amount: number;
  readonly amountMxn: number;
  readonly paymentForm: string;
  readonly receiverRfc: string;
  readonly receiverName: string;
  readonly repStatus: FinanceRepExceptionStatus;
  readonly repCfdiUuid: string | null;
  readonly repLastError: string | null;
  readonly repCorrection?: RepCorrection | null;
  /** Lo decide el api. `null` con un api anterior. */
  readonly canRetryRep?: boolean | null;
  /** Por qué no se puede reintentar un complemento en error. */
  readonly repRetryBlockCode?: string | null;
  readonly allocations: FinanceRepExceptionAllocation[];
  readonly deadlineDate: string;
  readonly deadlineStatus: FinanceRepDeadlineStatus;
  readonly daysUntilDeadline: number;
}

export interface PaginatedFinanceRepExceptions {
  readonly data: FinanceRepExceptionItem[];
  readonly pagination: FinanceInvoicePagination;
}

/** `wait_reason` from `GET /finance/payments/rep-status`. */
export type FinanceRepWaitReason =
  | "queued"
  | "retry_scheduled"
  | "blocked_by_prior"
  | "pac_clock"
  | "quota"
  | "payment_time"
  | "manual_review";

/** `rep_error_kind` from `GET /finance/payments/rep-status` (F2). */
export type FinanceRepErrorKind =
  | "permanent"
  | "temporary"
  | "manual_review"
  | "auth"
  | "quota";

export type FinanceRepLiveStatus =
  | "not_required"
  | "pending"
  | "stamped"
  | "failed"
  | "restamp_pending"
  | "cancelling"
  | "cancelled";

export interface FinanceRepStatusInvoice {
  readonly id: string;
  readonly serie: string;
  readonly folio: number;
  readonly amount: number;
}

/** Item from `GET /finance/payments/rep-status?ids=`. */
export interface FinanceRepStatusItem {
  readonly paymentId: string;
  readonly repStatus: FinanceRepLiveStatus;
  readonly repAttempts: number;
  readonly repLastError: string | null;
  readonly repCfdiUuid: string | null;
  readonly repStampedAt: string | null;
  readonly repNextAttemptAt: string | null;
  readonly waitReason: FinanceRepWaitReason | null;
  /** Hora local del pago (HH:mm:ss). Ausente en respuestas anteriores. */
  readonly paymentTime?: string | null;
  /** Última corrección. Ausente en respuestas anteriores. */
  readonly repCorrection?: RepCorrection | null;
  /** Pago atorado que se puede consultar en el SAT. */
  readonly repSatCheckAvailable?: boolean;
  readonly repErrorKind: FinanceRepErrorKind | null;
  readonly invoices: FinanceRepStatusInvoice[];
}

/** Response `GET /finance/open-ppd-summary` (Cobros workbench variante A). */
export interface FinanceOpenPpdSummary {
  readonly open: number;
  readonly partial: number;
  readonly repExceptions: number;
  readonly totalBalance: number;
}

/** Día de `GET /finance/collections-week` (lun–dom CDMX). */
export interface CollectionsWeekDay {
  readonly date: string;
  readonly withInvoice: number;
  readonly withoutInvoice: number;
  readonly total: number;
}

/** Response `GET /finance/collections-week` — Cobrado esta semana. */
export interface CollectionsWeek {
  readonly weekStart: string;
  readonly weekEnd: string;
  readonly days: CollectionsWeekDay[];
}
