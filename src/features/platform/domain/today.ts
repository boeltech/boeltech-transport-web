/**
 * Hoy (pedido 2026-11-25-consola-hoy-y-cobranza · F1). Contrato: handoff-tec §C.1
 * (GET /platform/today). Decisiones CEO 2026-11-30: 1A sin acciones de correo,
 * 2A sin reintentos, 3A uso solo en porcentaje.
 */

import type { SaasCfdiHoldReason } from "@shared/saas-cfdi";
import type { ExternalComplementBrief } from "./externalComplements";

export type PlatformTodayQueueId =
  | "overdue"
  | "auto_charge_failed"
  /** Solo viene si tiene elementos. */
  | "external_complement"
  | "suspended"
  | "health_low"
  | "due_soon"
  | "activation"
  | "trial_ending"
  | "usage_near_limit"
  | "to_issue"
  | "no_plan"
  | "cfdi_attention";

export type PlatformTodayAction =
  | "register_payment"
  | "open_subscription_billing"
  | "resend_invitation"
  | "open_account"
  | "open_subscription"
  | "open_usage"
  | "open_collections"
  | "capture_external_folio";

export interface PlatformTodayItemFacts {
  invoiceIds?: string[];
  /** F4 (V4 F-6): folios de los cobros, en el orden de `invoiceIds`. */
  invoiceFolios?: string[];
  periodKeys?: string[];
  invoiceCount?: number;
  daysOverdue?: number;
  dueDate?: string | null;
  failureCode?: string | null;
  /** F8: si Hoy lo envía, el motivo usa la clave; si falta, el código como hoy. */
  failureReasonKey?: string | null;
  autoChargeOutcome?: string;
  collectionMode?: "auto_stripe" | "manual";
  accessSuspendedAt?: string | null;
  invitationStatus?: string;
  invitationExpiresAt?: string | null;
  /** F4 (V4 F-7): último envío de la invitación y si fue un reenvío. */
  invitationLastSentAt?: string | null;
  invitationResent?: boolean;
  trialEndsAt?: string | null;
  tripCount?: number;
  /** F4 (V4 F-8): facturas CFDI timbradas durante la prueba. */
  trialInvoiceCount?: number;
  quotaPct?: number;
  quotaUsed?: number;
  quotaIncluded?: number;
  quotaCode?: string;
  healthScore?: number | null;
  /** F4 saas-cfdi: cola `cfdi_attention`. */
  cfdiId?: string;
  cfdiKind?: string;
  cfdiStatus?: string;
  reason?: string;
  holdReason?: SaasCfdiHoldReason;
  lastErrorKind?: string | null;
  lastErrorCode?: string | null;
  /** Cola `external_complement`: complemento que alguien hace a mano. */
  externalComplement?: ExternalComplementBrief & {
    /** El sistema ya tiene uno vigente de ese pago: solo falta el folio del hecho a mano. */
    coexistsActive?: boolean;
  };
  /** Algún cobro del renglón tiene la tarjeta en pausa por un depósito rechazado. */
  cardPaused?: boolean;
}

export interface PlatformTodayItem {
  account: { id: string; name: string };
  tenantId: string;
  productCode: string;
  productCodes: string[];
  amountCents: number | null;
  facts: PlatformTodayItemFacts;
  action: PlatformTodayAction;
}

export interface PlatformTodayQueue {
  id: PlatformTodayQueueId;
  tone: "danger" | "warn";
  items: PlatformTodayItem[];
}

export type PlatformTodayUpcomingKind = "invitation_expires" | "trial_ends" | "invoice_due" | "renewals" | "external_complement_due";

export interface PlatformTodayUpcoming {
  date: string;
  kind: PlatformTodayUpcomingKind;
  account: { id: string; name: string } | null;
  tenantId: string | null;
  productCode: string | null;
  amountCents: number | null;
  count: number;
  /** F4 (V4 F-6): folio del cobro que vence. */
  folio?: string | null;
  /** Cobro que vence; `null` si el renglón no es un cobro. */
  invoiceId?: string | null;
  /** F4 (V4 F-9): modo de cobro de las renovaciones. */
  collectionMode?: "auto_stripe" | "manual" | "mixed" | null;
  autoChargeCount?: number | null;
}

export interface PlatformTodayProductCents {
  productCode: string;
  cents: number;
}

export interface PlatformToday {
  generatedAt: string;
  healthAsOf: string | null;
  kpis: {
    mrr: {
      cents: number;
      prevPeriod: { periodKey: string; billedCents: number } | null;
      byProduct: PlatformTodayProductCents[];
    };
    accounts: {
      total: number;
      active: number;
      trialing: number;
      suspended: number;
      byProduct: Array<{ productCode: string; count: number }>;
    };
    overdue: { cents: number; accounts: number; oldestDays: number; byProduct: PlatformTodayProductCents[] };
    collected: {
      periodKey: string;
      cents: number;
      expectedCents: number;
      byProduct: Array<{ productCode: string; cents: number; expectedCents: number }>;
    };
  };
  queues: PlatformTodayQueue[];
  upcoming: PlatformTodayUpcoming[];
  byProduct: Array<{ productCode: string; accounts: number; mrrCents: number; atRisk: number }>;
}

export const platformTodayQueryKeys = {
  today: (product: string | null) => ["platform", "today", product] as const,
};
