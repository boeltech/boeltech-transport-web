export type ProfitabilityLevel = "L0" | "L1" | "L2" | "L3" | "L4";

/** ADR-0095 — snapshot usage/cupo de una dimensión (users | branches). */
export type BillingCapacityStatus = "within_limit" | "over_limit";

export interface BillingCapacityDimension {
  granted: number | null;
  /** null = desconocido (payload legacy sin `capacity`). */
  usage: number | null;
  limitReached: boolean;
  overQuota: boolean;
  overQuotaCount: number;
  status: BillingCapacityStatus;
}

/** ADR-0095 — capacidad operativa dual-rail (granted sticky + usage). */
export interface BillingCapacity {
  bandCode: string;
  pendingBandCode: string | null;
  users: BillingCapacityDimension;
  branches: BillingCapacityDimension;
  historyMonths: {
    granted: number | null;
  };
}

export interface BillingSubscription {
  planCode: string;
  planName: string;
  status: string;
  billingCycle: string;
  monthlyPriceCents: number;
  includedStamps: number;
  stampsUsedThisPeriod: number;
  quotaPolicy: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  notes: string | null;
  /** Granted caps (ADR-0095: mismos valores que capacity.*.granted). */
  limits: {
    maxUsers: number | null;
    maxBranches: number | null;
    historyMonths: number | null;
  };
  /** ADR-0095 — banda de capacidad granted (sticky). */
  capacityBandCode: string;
  /** ADR-0095 — downgrade diferido; null si no hay pending. */
  pendingCapacityBandCode: string | null;
  /** ADR-0095 — snapshot usage/over_quota (mapper sintetiza si API legacy). */
  capacity: BillingCapacity;
  profitabilityLevel: ProfitabilityLevel;
  /** SoT v5 — $/motriz (null = legacy o Grande cotización). */
  pricePerMotrizCents: number | null;
  /** Timbres incluidos por motriz (bolsa = stampsPerMotriz × Q). Default API 30. */
  stampsPerMotriz: number;
  bandQMin: number | null;
  bandQMax: number | null;
  /** Overage unitario de la banda (¢ / timbre extra). */
  overagePriceCents: number;
  /** Motrices facturables del periodo CDMX actual. */
  qFact: number | null;
}

export interface BillingUsageHistoryItem {
  periodKey: string;
  stampsUsed: number;
  overageStamps: number;
}

export interface BillingUsage {
  tenantId: string;
  planCode: string;
  periodKey: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  includedStamps: number;
  stampsUsed: number;
  overageStamps: number;
  overagePriceCents: number;
  overageTotalCents: number;
  quotaPolicy: string;
  prepaidRemaining: number;
  prepaidConsumed: number;
  history: BillingUsageHistoryItem[];
}

export interface BillingEntitlementItem {
  moduleCode: string;
  moduleName: string;
  kind: string;
  status: string;
  activatedAt: string;
  priceLockedCents: number;
  priceTier: "ea" | "ga";
  memberCodes: string[];
}

export interface BillingCatalogItem {
  code: string;
  name: string;
  kind: string;
  isActiveForTenant: boolean;
  memberCodes: string[];
  priceEaCents: number | null;
  priceGaCents: number | null;
  maturity: string;
}

/** Vendible disponible (GET /billing/entitlements · available_modules). UI lista = F4. */
export interface BillingAvailableModule {
  code: string;
  name: string;
  kind: string;
  maturity: string;
}

export interface BillingCommercialSummary {
  planMonthlyPriceCents: number;
  modulesTotalCents: number;
  overageTotalCents: number;
  subtotalCents: number;
  ivaCents: number;
  estimatedTotalCents: number;
  currency: "MXN";
  periodKey: string;
  billingCycle: string | null;
}

export interface BillingEntitlements {
  directEntitlements: BillingEntitlementItem[];
  effectiveModuleCodes: string[];
  profitabilityLevel: ProfitabilityLevel;
  catalog: BillingCatalogItem[];
  /** Aditivo F1; ausente en backends viejos → []. */
  availableModules: BillingAvailableModule[];
  commercialSummary: BillingCommercialSummary;
}

/** Estado de contrato de un complemento (DC2 / useEntitlement). */
export type EntitlementState =
  | "loading"
  | "active"
  | "not_contracted"
  | "unavailable"
  | "unknown";

/** Último intento auto-cargo (GET /billing/arrears). Null si no hubo intento. */
export type BillingAutoChargeOutcome =
  | "charged"
  | "failed"
  | "requires_action"
  | "processing";

export interface BillingLastAutoCharge {
  outcome: BillingAutoChargeOutcome;
  skipReason: string | null;
  failureCode: string | null;
  createdAt: string;
}

/** Estado de cobro F5 · GET /billing/arrears `collection.state`. */
export type BillingCollectionState =
  | "none"
  | "retry"
  | "new_card"
  | "authentication"
  | "confirming";

export interface BillingCollectionCard {
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  expired: boolean;
}

export interface BillingCollection {
  state: BillingCollectionState;
  attemptedAt: string | null;
  nextAttemptAt: string | null;
  attemptsExhausted: boolean;
  card: BillingCollectionCard | null;
  waitingSince: string | null;
  delayed: boolean;
  authenticationFailed: boolean;
  chargesOnCardUpdate: boolean;
}

/** Riel de tarjeta de la cuenta. Ausente = ninguna acción de tarjeta. */
export interface BillingCardRail {
  enabled: boolean;
  hasSavedCard: boolean;
}

/** Avisos de transferencia sin resolver. */
export type BillingTransferNoticeStatus =
  | "in_review"
  | "not_found"
  | "other_amount";

export interface BillingTransferNoticeRef {
  id: string;
  status: BillingTransferNoticeStatus;
}

export interface BillingTransferNoticeItem {
  /** Id del cargo, el mismo de GET /billing/arrears. */
  id: string;
  folio: string | null;
  periodKey: string;
  amountCents: number;
  /** Falso = ya se pagó o se anuló. */
  pending: boolean;
}

/** Aviso de transferencia (GET /billing/transfer-notices). */
export interface BillingTransferNotice extends BillingTransferNoticeRef {
  /** Se manda al corregir y al retirar, para no pisar un cambio ajeno. */
  version: number;
  totalCents: number;
  /** Cargos del aviso, también los que ya se pagaron o se anularon. */
  items: BillingTransferNoticeItem[];
  /** AAAA-MM-DD */
  paidOn: string;
  trackingKey: string | null;
  fileName: string | null;
  fileSize: number | null;
  reportedByName: string;
  reportedAt: string;
  /** Respuesta de Boeltech. Solo en «no encontrado» y «otro monto». */
  responseMessage: string | null;
  /** Solo en «otro monto». */
  receivedAmountCents: number | null;
  /** Al salir de revisión, la tarjeta vuelve a cobrar algún cargo del aviso. */
  cardWillResume: boolean;
}

export type TransferReceiptAction = "keep" | "replace" | "remove";

export interface TransferNoticeInput {
  invoiceIds: string[];
  /** AAAA-MM-DD */
  paidOn: string;
  trackingKey: string | null;
  receipt: File | null;
  /** La misma en cada reintento del mismo contenido. */
  idempotencyKey: string;
}

export interface TransferNoticeCorrectionInput extends TransferNoticeInput {
  noticeId: string;
  expectedVersion: number;
  receiptAction: TransferReceiptAction;
}

export interface TransferNoticeWithdrawInput {
  noticeId: string;
  expectedVersion: number;
}

export interface BillingTransferNotices {
  /** Se pueden enviar avisos nuevos. Los vivos llegan aunque sea falso. */
  enabled: boolean;
  notices: BillingTransferNotice[];
}

/** Cargo SaaS open del ledger AR (GET /billing/arrears). */
export interface BillingArrearsInvoice {
  id: string;
  periodKey: string;
  status: string;
  totalCents: number;
  amountDueCents: number;
  dueDate: string | null;
  daysOverdue: number;
  issuedAt: string | null;
  lastAutoCharge?: BillingLastAutoCharge | null;
  folio?: string | null;
  cfdi?: import("@shared/saas-cfdi").SaasCfdiTenantAddon | null;
  collection?: BillingCollection | null;
  /** Aviso de transferencia sin resolver. Ausente en backends viejos. */
  transferNotice?: BillingTransferNoticeRef | null;
  /** Boeltech revisa un depósito de este cargo: no se cobra a la tarjeta. */
  paymentUnderReview?: boolean;
}

export interface BillingArrears {
  currency: "MXN";
  openCount: number;
  totalOpenCents: number;
  oldestDueDate: string | null;
  maxDaysOverdue: number;
  invoices: BillingArrearsInvoice[];
  /** Sin este bloque la UI no ofrece acciones de tarjeta. */
  cardRail?: BillingCardRail | null;
}

/** Slim staff access (GET /billing/access) — no prices / arrears. */
export interface BillingAccess {
  subscriptionStatus: string | null;
  isOperational: boolean;
  trialEndsAt: string | null;
  planName: string | null;
  effectiveModuleCodes: string[];
  /** Aditivo F1 (kill-switch); ausente en backends viejos → []. */
  unavailableModuleCodes: string[];
}

/**
 * Método de pago enmascarado (GET /billing/payment-methods).
 * Frontera ADR-0076: cargo suscripción SaaS Boeltech→tenant — no CFDI de flete.
 */
export interface BillingPaymentMethod {
  id: string;
  tenantId: string;
  gateway: string;
  gatewayPaymentMethodId: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillingSetupIntent {
  clientSecret: string;
  customerId: string;
  setupIntentId: string;
}

export type SaasPayStatus =
  | "paid"
  | "requires_action"
  | "processing"
  | "failed";

/** Resultado de POST /billing/saas-invoices/:id/pay */
export interface SaasInvoicePayResult {
  saasInvoiceId: string;
  status: SaasPayStatus;
  gatewayPaymentId: string;
  amountCents?: number;
  clientSecret?: string | null;
  paymentMethodId?: string | null;
}

export type SaasPaymentSyncInvoiceStatus = "open" | "paid" | "void";

/** Resultado de POST /billing/saas-invoices/:id/payment-sync */
export interface SaasPaymentSyncResult {
  saasInvoiceId: string;
  invoiceStatus: SaasPaymentSyncInvoiceStatus;
  collection: BillingCollection | null;
}

/** Historial tenant GET /billing/saas-invoices — solo paid|void. */
export type BillingSaasInvoiceStatus = "paid" | "void";

export type BillingSaasPaymentMethod =
  | "manual"
  | "spei"
  | "card_external"
  | "other"
  | "stripe";

export type BillingSaasInvoiceOrigin = "manual" | "auto_period_issue";

export interface BillingSaasLastPayment {
  paidAt: string;
  method: BillingSaasPaymentMethod;
  cardBrand?: string | null;
  cardLast4?: string | null;
}

export type BillingSaasReversalKind = "refund" | "dispute";
export type BillingSaasReversalStatus = "done" | "open" | "won" | "lost";

export interface BillingSaasReversal {
  kind: BillingSaasReversalKind;
  amountCents: number;
  at: string;
  closedAt: string | null;
  status: BillingSaasReversalStatus;
  duplicate: boolean;
  coveredByCreditNote: boolean;
}

/** Cargo SaaS cerrado (allowlist tenant). dueDate se mapea pero no se pinta. */
export interface BillingSaasInvoice {
  id: string;
  periodKey: string;
  status: BillingSaasInvoiceStatus;
  totalCents: number;
  amountDueCents: number;
  issuedAt: string | null;
  dueDate: string | null;
  paidAt: string | null;
  origin: BillingSaasInvoiceOrigin;
  lastPayment: BillingSaasLastPayment | null;
  /** F4 FS6: estado visible de la factura. */
  folio?: string | null;
  cfdi?: import("@shared/saas-cfdi").SaasCfdiTenantAddon | null;
  reversals?: BillingSaasReversal[];
}

/** Receptor fiscal de la cuenta del tenant (FS3–FS4). */
export interface BillingFiscalReceiver {
  legalName: string | null;
  rfc: string | null;
  postalCode: string | null;
  taxRegime: string | null;
  cfdiUse: string;
  billingEmail: string | null;
  complete: boolean;
  missing: string[];
  /** Errores de formato del validador; `field` en snake_case como el API. */
  errors: BillingFiscalReceiverIssue[];
  updatedAt: string | null;
}

export interface BillingFiscalReceiverIssue {
  code: string;
  field: string;
  message: string;
}

export interface BillingFiscalReceiverInput {
  legalName: string;
  rfc: string;
  postalCode: string;
  taxRegime: string;
  cfdiUse?: string | null;
  /** Ausente = no se toca el contacto de facturación. */
  billingEmail?: string | null;
}

export interface BillingSaasInvoiceListParams {
  months: number;
  status: string;
}

/**
 * Datos para transferir (GET /billing/bank-transfer).
 * `configured` solo es verdadero con banco, beneficiario y CLABE.
 */
export interface BillingBankTransfer {
  configured: boolean;
  bankName: string | null;
  beneficiary: string | null;
  clabe: string | null;
}

export const billingQueryKeys = {
  all: ["billing-saas"] as const,
  access: () => [...billingQueryKeys.all, "access"] as const,
  subscription: () => [...billingQueryKeys.all, "subscription"] as const,
  usage: () => [...billingQueryKeys.all, "usage"] as const,
  entitlements: () => [...billingQueryKeys.all, "entitlements"] as const,
  arrears: () => [...billingQueryKeys.all, "arrears"] as const,
  paymentMethods: () => [...billingQueryKeys.all, "payment-methods"] as const,
  saasInvoices: () => [...billingQueryKeys.all, "saas-invoices"] as const,
  fiscalReceiver: () => [...billingQueryKeys.all, "fiscal-receiver"] as const,
  bankTransfer: () => [...billingQueryKeys.all, "bank-transfer"] as const,
  transferNotices: () => [...billingQueryKeys.all, "transfer-notices"] as const,
  pendingStamps: () => [...billingQueryKeys.all, "pending-stamps"] as const,
};
