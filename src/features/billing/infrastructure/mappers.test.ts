import { describe, expect, it } from "vitest";
import {
  mapBillingAccess,
  mapBillingArrears,
  mapBillingTransferNotices,
  mapBillingEntitlements,
  mapBillingPaymentMethod,
  mapBillingSetupIntent,
  mapBillingSubscription,
  mapBillingUsage,
  mapSaasInvoicePayResult,
  mapBillingSaasInvoice,
  mapBillingSaasInvoiceList,
  mapBillingSaasLastPayment,
  mapBillingBankTransfer,
  mapPendingStamp,
  mapPendingStampConsultResult,
} from "./mappers";

describe("billing mappers", () => {
  it("mapBillingAccess maps slim access payload without commercial fields", () => {
    const access = mapBillingAccess({
      subscription_status: "active",
      is_operational: true,
      trial_ends_at: null,
      plan_name: "Operación Arranque",
      effective_module_codes: ["gps_tracking"],
    });

    expect(access).toEqual({
      subscriptionStatus: "active",
      isOperational: true,
      trialEndsAt: null,
      planName: "Operación Arranque",
      effectiveModuleCodes: ["gps_tracking"],
      unavailableModuleCodes: [],
    });
  });

  it("mapBillingAccess maps additive unavailable_module_codes", () => {
    const access = mapBillingAccess({
      subscription_status: "active",
      is_operational: true,
      trial_ends_at: null,
      plan_name: "Operación Arranque",
      effective_module_codes: ["gps_tracking"],
      unavailable_module_codes: ["gps_tracking"],
    });

    expect(access.unavailableModuleCodes).toEqual(["gps_tracking"]);
  });

  it("mapBillingSubscription converts snake_case API payload", () => {
    const sub = mapBillingSubscription({
      plan_code: "operacion_esencial",
      plan_name: "Operación Esencial",
      status: "active",
      billing_cycle: "monthly",
      monthly_price_cents: 74900,
      included_stamps: 120,
      stamps_used_this_period: 45,
      quota_policy: "soft_cap",
      current_period_start: "2026-07-01T00:00:00.000Z",
      current_period_end: "2026-07-31T23:59:59.999Z",
      trial_ends_at: null,
      notes: null,
      limits: {
        max_users: 3,
        max_branches: 1,
        history_months: 6,
      },
      profitability_level: "L0",
    });

    expect(sub.planCode).toBe("operacion_esencial");
    expect(sub.profitabilityLevel).toBe("L0");
    expect(sub.limits.maxUsers).toBe(3);
    expect(sub.pricePerMotrizCents).toBeNull();
    expect(sub.stampsPerMotriz).toBe(30);
    expect(sub.qFact).toBeNull();
    expect(sub.overagePriceCents).toBe(0);
    // Legacy fallback: granted desde limits, usage desconocido
    expect(sub.capacityBandCode).toBe("operacion_esencial");
    expect(sub.pendingCapacityBandCode).toBeNull();
    expect(sub.capacity.users.granted).toBe(3);
    expect(sub.capacity.users.usage).toBeNull();
    expect(sub.capacity.branches.granted).toBe(1);
    expect(sub.capacity.historyMonths.granted).toBe(6);
    expect(sub.capacity.users.status).toBe("within_limit");
  });

  it("mapBillingSubscription maps SoT v5 motriz fields (piloto Pequeña)", () => {
    const sub = mapBillingSubscription({
      plan_code: "operacion_pequena",
      plan_name: "Operación Pequeña",
      status: "active",
      billing_cycle: "monthly",
      monthly_price_cents: 0,
      included_stamps: 420,
      stamps_used_this_period: 12,
      quota_policy: "soft_cap",
      current_period_start: "2026-09-01T06:00:00.000Z",
      current_period_end: "2026-10-01T05:59:59.999Z",
      trial_ends_at: null,
      notes: null,
      limits: {
        max_users: 10,
        max_branches: 3,
        history_months: 12,
      },
      profitability_level: "L0",
      price_per_motriz_cents: 31900,
      stamps_per_motriz: 30,
      band_q_min: 6,
      band_q_max: 30,
      overage_price_cents: 500,
      q_fact: 14,
    });

    expect(sub.pricePerMotrizCents).toBe(31900);
    expect(sub.stampsPerMotriz).toBe(30);
    expect(sub.bandQMin).toBe(6);
    expect(sub.bandQMax).toBe(30);
    expect(sub.overagePriceCents).toBe(500);
    expect(sub.qFact).toBe(14);
    expect(sub.includedStamps).toBe(420);
  });

  it("mapBillingSubscription maps ADR-0095 capacity snapshot", () => {
    const sub = mapBillingSubscription({
      plan_code: "operacion_pequena",
      plan_name: "Operación Pequeña",
      status: "active",
      billing_cycle: "monthly",
      monthly_price_cents: 0,
      included_stamps: 420,
      stamps_used_this_period: 12,
      quota_policy: "soft_cap",
      current_period_start: "2026-09-01T06:00:00.000Z",
      current_period_end: "2026-10-01T05:59:59.999Z",
      trial_ends_at: null,
      notes: null,
      capacity_band_code: "operacion_pequena",
      pending_capacity_band_code: "operacion_micro",
      limits: {
        max_users: 15,
        max_branches: 3,
        history_months: 24,
      },
      capacity: {
        band_code: "operacion_pequena",
        pending_band_code: "operacion_micro",
        users: {
          granted: 15,
          usage: 18,
          limit_reached: true,
          over_quota: true,
          over_quota_count: 3,
          status: "over_limit",
        },
        branches: {
          granted: 3,
          usage: 2,
          limit_reached: false,
          over_quota: false,
          over_quota_count: 0,
          status: "within_limit",
        },
        history_months: { granted: 24 },
      },
      profitability_level: "L0",
      price_per_motriz_cents: 31900,
      stamps_per_motriz: 30,
      band_q_min: 6,
      band_q_max: 30,
      overage_price_cents: 500,
      q_fact: 14,
    });

    expect(sub.capacityBandCode).toBe("operacion_pequena");
    expect(sub.pendingCapacityBandCode).toBe("operacion_micro");
    expect(sub.capacity.bandCode).toBe("operacion_pequena");
    expect(sub.capacity.pendingBandCode).toBe("operacion_micro");
    expect(sub.capacity.users).toEqual({
      granted: 15,
      usage: 18,
      limitReached: true,
      overQuota: true,
      overQuotaCount: 3,
      status: "over_limit",
    });
    expect(sub.capacity.branches.usage).toBe(2);
    expect(sub.capacity.historyMonths.granted).toBe(24);
    expect(sub.limits.maxUsers).toBe(15);
  });

  it("mapBillingUsage maps stamp counters and history", () => {
    const usage = mapBillingUsage({
      tenant_id: "t1",
      plan_code: "operacion_esencial",
      period_key: "2026-07",
      current_period_start: "2026-07-01T00:00:00.000Z",
      current_period_end: "2026-07-31T23:59:59.999Z",
      included_stamps: 120,
      stamps_used: 80,
      overage_stamps: 5,
      overage_price_cents: 600,
      overage_total_cents: 3000,
      quota_policy: "soft_cap",
      history: [{ period_key: "2026-06", stamps_used: 90, overage_stamps: 0 }],
    });

    expect(usage.stampsUsed).toBe(80);
    expect(usage.history[0]?.periodKey).toBe("2026-06");
  });

  it("mapBillingEntitlements maps catalog, commercial summary and line items", () => {
    const entitlements = mapBillingEntitlements({
      direct_entitlements: [
        {
          module_code: "gps_tracking",
          module_name: "Rastreo GPS en tiempo real",
          kind: "addon",
          status: "active",
          activated_at: "2026-07-01T12:00:00.000Z",
          price_locked_cents: 14900,
          price_tier: "ea",
          member_codes: [],
        },
      ],
      effective_module_codes: ["gps_tracking"],
      profitability_level: "L1",
      catalog: [
        {
          code: "gps_tracking",
          name: "Rastreo GPS en tiempo real",
          kind: "addon",
          is_active_for_tenant: true,
          member_codes: [],
          price_ea_cents: 14900,
          price_ga_cents: 27900,
          maturity: "beta",
        },
      ],
      commercial_summary: {
        plan_monthly_price_cents: 74900,
        modules_total_cents: 14900,
        overage_total_cents: 0,
        subtotal_cents: 89800,
        iva_cents: 14368,
        estimated_total_cents: 104168,
        currency: "MXN",
        period_key: "2026-07",
        billing_cycle: "monthly",
      },
    });

    expect(entitlements.directEntitlements[0]?.moduleCode).toBe(
      "gps_tracking",
    );
    expect(entitlements.directEntitlements[0]?.priceLockedCents).toBe(14900);
    expect(entitlements.commercialSummary.estimatedTotalCents).toBe(104168);
    expect(entitlements.catalog[0]?.maturity).toBe("beta");
    expect(entitlements.availableModules).toEqual([]);
  });

  it("mapBillingEntitlements maps additive available_modules", () => {
    const entitlements = mapBillingEntitlements({
      direct_entitlements: [],
      effective_module_codes: ["internal_staff_compensation"],
      profitability_level: "L0",
      catalog: [],
      available_modules: [
        {
          code: "gps_tracking",
          name: "Monitoreo GPS",
          kind: "addon",
          maturity: "ga",
        },
      ],
      commercial_summary: {
        plan_monthly_price_cents: 0,
        modules_total_cents: 0,
        overage_total_cents: 0,
        subtotal_cents: 0,
        iva_cents: 0,
        estimated_total_cents: 0,
        currency: "MXN",
        period_key: "2026-11",
        billing_cycle: "monthly",
      },
    });

    expect(entitlements.availableModules).toEqual([
      {
        code: "gps_tracking",
        name: "Monitoreo GPS",
        kind: "addon",
        maturity: "ga",
      },
    ]);
  });

  it("mapBillingArrears maps open July charge (S2) snake_case payload", () => {
    const arrears = mapBillingArrears({
      currency: "MXN",
      open_count: 1,
      total_open_cents: 215424,
      oldest_due_date: "2026-08-15T05:59:59.999Z",
      max_days_overdue: 0,
      invoices: [
        {
          id: "inv-july",
          period_key: "2026-07",
          status: "open",
          total_cents: 215424,
          amount_due_cents: 215424,
          due_date: "2026-08-15T05:59:59.999Z",
          days_overdue: 0,
          issued_at: "2026-08-01T16:00:00.000Z",
        },
      ],
    });

    expect(arrears.openCount).toBe(1);
    expect(arrears.totalOpenCents).toBe(215424);
    expect(arrears.oldestDueDate).toBe("2026-08-15T05:59:59.999Z");
    expect(arrears.maxDaysOverdue).toBe(0);
    expect(arrears.invoices[0]?.periodKey).toBe("2026-07");
    expect(arrears.invoices[0]?.amountDueCents).toBe(215424);
    expect(arrears.invoices[0]?.daysOverdue).toBe(0);
    expect(arrears.invoices[0]?.dueDate).toBe("2026-08-15T05:59:59.999Z");
    expect(arrears.invoices[0]?.lastAutoCharge).toBeNull();
    expect(arrears.cardRail).toBeNull();
    expect(arrears.invoices[0]?.collection).toBeNull();
  });

  it("mapBillingArrears maps card_rail and collection (F5)", () => {
    const arrears = mapBillingArrears({
      currency: "MXN",
      open_count: 1,
      total_open_cents: 215424,
      oldest_due_date: "2026-08-15T05:59:59.999Z",
      max_days_overdue: 0,
      card_rail: { enabled: true, has_saved_card: true },
      invoices: [
        {
          id: "inv-july",
          period_key: "2026-07",
          status: "open",
          total_cents: 215424,
          amount_due_cents: 215424,
          due_date: "2026-08-15T05:59:59.999Z",
          days_overdue: 0,
          issued_at: "2026-08-01T16:00:00.000Z",
          folio: "TLX-2607-0001",
          collection: {
            state: "authentication",
            attempted_at: "2026-08-02T12:00:00.000Z",
            next_attempt_at: null,
            attempts_exhausted: false,
            card: {
              brand: "visa",
              last4: "4242",
              exp_month: 12,
              exp_year: 2030,
              expired: false,
            },
            waiting_since: null,
            delayed: false,
            authentication_failed: false,
            charges_on_card_update: false,
          },
        },
      ],
    });

    expect(arrears.cardRail).toEqual({ enabled: true, hasSavedCard: true });
    expect(arrears.invoices[0]?.folio).toBe("TLX-2607-0001");
    expect(arrears.invoices[0]?.collection?.state).toBe("authentication");
    expect(arrears.invoices[0]?.collection?.card?.last4).toBe("4242");
  });

  it("mapBillingArrears maps last_auto_charge when present", () => {
    const arrears = mapBillingArrears({
      currency: "MXN",
      open_count: 1,
      total_open_cents: 215424,
      oldest_due_date: "2026-08-15T05:59:59.999Z",
      max_days_overdue: 0,
      invoices: [
        {
          id: "inv-july",
          period_key: "2026-07",
          status: "open",
          total_cents: 215424,
          amount_due_cents: 215424,
          due_date: "2026-08-15T05:59:59.999Z",
          days_overdue: 0,
          issued_at: "2026-08-01T16:00:00.000Z",
          last_auto_charge: {
            outcome: "failed",
            skip_reason: null,
            failure_code: "card_declined",
            created_at: "2026-09-23T12:00:00.000Z",
          },
        },
      ],
    });

    expect(arrears.invoices[0]?.lastAutoCharge).toEqual({
      outcome: "failed",
      skipReason: null,
      failureCode: "card_declined",
      createdAt: "2026-09-23T12:00:00.000Z",
    });
  });

  it("mapBillingPaymentMethod maps masked SaaS card (WS-C)", () => {
    const pm = mapBillingPaymentMethod({
      id: "pm-1",
      tenant_id: "tenant-1",
      gateway: "stripe",
      gateway_payment_method_id: "pm_stripe_1",
      brand: "visa",
      last4: "4242",
      exp_month: 12,
      exp_year: 2030,
      is_default: true,
      created_at: "2026-09-01T12:00:00.000Z",
      updated_at: "2026-09-01T12:00:00.000Z",
    });

    expect(pm.tenantId).toBe("tenant-1");
    expect(pm.gatewayPaymentMethodId).toBe("pm_stripe_1");
    expect(pm.brand).toBe("visa");
    expect(pm.last4).toBe("4242");
    expect(pm.expMonth).toBe(12);
    expect(pm.isDefault).toBe(true);
  });

  it("mapBillingSetupIntent and mapSaasInvoicePayResult map pay / setup payloads", () => {
    const setup = mapBillingSetupIntent({
      client_secret: "seti_secret",
      customer_id: "cus_1",
      setup_intent_id: "seti_1",
    });
    expect(setup.clientSecret).toBe("seti_secret");
    expect(setup.setupIntentId).toBe("seti_1");

    const paid = mapSaasInvoicePayResult({
      saas_invoice_id: "inv-1",
      status: "paid",
      gateway_payment_id: "pi_1",
      amount_cents: 1000,
    });
    expect(paid.saasInvoiceId).toBe("inv-1");
    expect(paid.status).toBe("paid");
    expect(paid.amountCents).toBe(1000);

    const action = mapSaasInvoicePayResult({
      saas_invoice_id: "inv-2",
      status: "requires_action",
      gateway_payment_id: "pi_2",
      client_secret: "pi_secret",
    });
    expect(action.status).toBe("requires_action");
    expect(action.clientSecret).toBe("pi_secret");

    const withPm = mapSaasInvoicePayResult({
      saas_invoice_id: "inv-3",
      status: "requires_action",
      gateway_payment_id: "pi_3",
      client_secret: "pi_secret_3",
      payment_method_id: "pm_saved",
    });
    expect(withPm.paymentMethodId).toBe("pm_saved");
  });

  it("mapBillingSaasInvoice maps paid allowlist and last_payment", () => {
    const invoice = mapBillingSaasInvoice({
      id: "inv-paid",
      period_key: "2026-07",
      status: "paid",
      total_cents: 215424,
      amount_due_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T05:59:59.999Z",
      paid_at: "2026-08-03T18:00:00.000Z",
      origin: "auto_period_issue",
      last_payment: {
        paid_at: "2026-08-03T18:00:00.000Z",
        method: "stripe",
      },
    });

    expect(invoice).toEqual({
      id: "inv-paid",
      periodKey: "2026-07",
      status: "paid",
      totalCents: 215424,
      amountDueCents: 0,
      issuedAt: "2026-08-01T16:00:00.000Z",
      dueDate: "2026-08-15T05:59:59.999Z",
      paidAt: "2026-08-03T18:00:00.000Z",
      origin: "auto_period_issue",
      lastPayment: {
        paidAt: "2026-08-03T18:00:00.000Z",
        method: "stripe",
      },
      // Sin `folio` ni `cfdi` en el payload → null (FS8 / saas-cfdi).
      folio: null,
      cfdi: null,
      reversals: [],
    });
    expect(Object.keys(invoice!.lastPayment!)).toEqual(["paidAt", "method"]);
  });

  it("mapBillingSaasLastPayment maps missing or null last_payment to null", () => {
    expect(mapBillingSaasLastPayment(undefined)).toBeNull();
    expect(mapBillingSaasLastPayment(null)).toBeNull();
    expect(
      mapBillingSaasLastPayment({
        paid_at: "2026-08-03T18:00:00.000Z",
        method: "not_a_method",
      }),
    ).toBeNull();
  });

  it("mapBillingSaasLastPayment drops extras (notes, last4, gateway ids)", () => {
    const mapped = mapBillingSaasLastPayment({
      paid_at: "2026-08-03T18:00:00.000Z",
      method: "spei",
      notes: "no pintar",
      last4: "4242",
      gateway_payment_id: "pi_secret",
    } as { paid_at: string; method: string });

    expect(mapped).toEqual({
      paidAt: "2026-08-03T18:00:00.000Z",
      method: "spei",
    });
    expect(Object.keys(mapped!)).toEqual(["paidAt", "method"]);
  });

  it("mapBillingSaasLastPayment maps card_last4 and invoice reversals", () => {
    const last = mapBillingSaasLastPayment({
      paid_at: "2026-08-03T18:00:00.000Z",
      method: "stripe",
      card_brand: "visa",
      card_last4: "4242",
    });
    expect(last).toEqual({
      paidAt: "2026-08-03T18:00:00.000Z",
      method: "stripe",
      cardBrand: "visa",
      cardLast4: "4242",
    });

    const invoice = mapBillingSaasInvoice({
      id: "inv-rev",
      period_key: "2026-11",
      status: "paid",
      total_cents: 259028,
      amount_due_cents: 0,
      issued_at: "2026-12-01T16:00:00.000Z",
      due_date: "2026-12-15T05:59:59.999Z",
      paid_at: "2026-12-01T18:00:00.000Z",
      last_payment: {
        paid_at: "2026-12-01T18:00:00.000Z",
        method: "stripe",
        card_last4: "4242",
      },
      reversals: [
        {
          kind: "refund",
          amount_cents: 259028,
          at: "2026-12-03T18:00:00.000Z",
          closed_at: null,
          status: "done",
          duplicate: false,
          covered_by_credit_note: false,
        },
      ],
    });
    expect(invoice?.lastPayment?.cardLast4).toBe("4242");
    expect(invoice?.reversals).toEqual([
      {
        kind: "refund",
        amountCents: 259028,
        at: "2026-12-03T18:00:00.000Z",
        closedAt: null,
        status: "done",
        duplicate: false,
        coveredByCreditNote: false,
      },
    ]);
  });

  it("mapBillingSaasInvoiceList drops open rows and maps void", () => {
    const list = mapBillingSaasInvoiceList([
      {
        id: "inv-open",
        period_key: "2026-08",
        status: "open",
        total_cents: 1000,
        amount_due_cents: 1000,
        issued_at: "2026-09-01T12:00:00.000Z",
        due_date: "2026-09-15T05:59:59.999Z",
        paid_at: null,
        origin: "manual",
        last_payment: null,
      },
      {
        id: "inv-void",
        period_key: "2026-06",
        status: "void",
        total_cents: 5000,
        amount_due_cents: 0,
        issued_at: "2026-07-01T12:00:00.000Z",
        due_date: "2026-07-15T05:59:59.999Z",
        paid_at: null,
        origin: "manual",
        last_payment: null,
      },
    ]);

    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe("inv-void");
    expect(list[0]?.status).toBe("void");
    expect(list[0]?.lastPayment).toBeNull();
  });

  it("mapBillingSaasInvoiceList maps empty envelope to []", () => {
    expect(mapBillingSaasInvoiceList([])).toEqual([]);
    expect(mapBillingSaasInvoiceList(null)).toEqual([]);
    expect(mapBillingSaasInvoiceList(undefined)).toEqual([]);
  });

  it("mapBillingBankTransfer exige los tres datos", () => {
    expect(
      mapBillingBankTransfer({
        configured: true,
        bank_name: "Banco de prueba",
        beneficiary: "Beneficiario de prueba",
        clabe: "000123000456789014",
      }),
    ).toEqual({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });
    expect(
      mapBillingBankTransfer({
        configured: true,
        bank_name: "Banco de prueba",
        beneficiary: null,
        clabe: "000123000456789014",
      }).configured,
    ).toBe(false);
    expect(
      mapBillingBankTransfer({
        configured: false,
        bank_name: "Banco de prueba",
        beneficiary: "Beneficiario de prueba",
        clabe: "000123000456789014",
      }),
    ).toEqual({
      configured: false,
      bankName: null,
      beneficiary: null,
      clabe: null,
    });
  });
});

describe("facturas ya enviadas, sin plan (HS-47)", () => {
  it("mapea la lista del contrato", () => {
    expect(
      mapPendingStamp({
        id: "a",
        serie: "A",
        folio: 1046,
        receiver_name: "Empaques Industriales Robledo SA de CV",
        sent_at: "2026-12-09T18:31:00.000Z",
        state: "stamped",
        last_checked_at: "2026-12-09T18:40:00.000Z",
        retry_after_seconds: null,
        original_invoice: { serie: "A", folio: 1031 },
      }),
    ).toEqual({
      id: "a",
      serie: "A",
      folio: 1046,
      receiverName: "Empaques Industriales Robledo SA de CV",
      sentAt: "2026-12-09T18:31:00.000Z",
      state: "stamped",
      lastCheckedAt: "2026-12-09T18:40:00.000Z",
      retryAfterSeconds: null,
      originalInvoice: { serie: "A", folio: 1031 },
    });
  });

  it("la consulta sin resultado conocido se trata como error", () => {
    expect(
      mapPendingStampConsultResult({
        outcome: "unresponsive",
        retry_after_seconds: 240,
      }),
    ).toEqual({
      outcome: "unresponsive",
      retryAfterSeconds: 240,
      originalInvoice: null,
    });
    expect(() => mapPendingStampConsultResult({})).toThrow();
  });
});

describe("avisos de transferencia", () => {
  const INVOICE = {
    id: "inv-1",
    period_key: "2026-11",
    status: "open",
    total_cents: 259028,
    amount_due_cents: 259028,
    due_date: "2026-12-15T05:59:59.999Z",
    days_overdue: 0,
    issued_at: "2026-12-01T16:00:00.000Z",
  };
  const arrearsWith = (over: object) =>
    mapBillingArrears({
      currency: "MXN",
      open_count: 1,
      total_open_cents: 259028,
      oldest_due_date: INVOICE.due_date,
      max_days_overdue: 0,
      invoices: [{ ...INVOICE, ...over }],
    }).invoices[0];

  it("cada cargo trae su aviso y si hay un depósito en revisión", () => {
    expect(
      arrearsWith({
        transfer_notice: { id: "n-1", status: "in_review" },
        payment_under_review: true,
      }),
    ).toMatchObject({
      transferNotice: { id: "n-1", status: "in_review" },
      paymentUnderReview: true,
    });
  });

  it("con la API anterior o un estado desconocido, el cargo queda como hoy", () => {
    const today = { transferNotice: null, paymentUnderReview: false };
    expect(arrearsWith({})).toMatchObject(today);
    expect(
      arrearsWith({ transfer_notice: { id: "n-1", status: "applied" } }),
    ).toMatchObject(today);
  });

  it("la lista conserva los avisos vivos aunque no se pueda avisar", () => {
    const base = {
      id: "n-1",
      total_cents: 518056,
      paid_on: "2026-12-09",
      tracking_key: null,
      reported_by_name: "Rosa Alcántara",
      reported_at: "2026-12-10T16:00:00.000Z",
      version: 3,
      items: [
        {
          id: "inv-1",
          folio: null,
          period_key: "2026-11",
          amount_cents: 518056,
          pending: true,
        },
      ],
      response_message: null,
      received_amount_cents: null,
      card_will_resume: true,
    };
    expect(
      mapBillingTransferNotices({
        enabled: false,
        notices: [
          {
            ...base,
            status: "in_review",
            file: { name: "comprobante.pdf", size: 1024 },
          },
          { ...base, id: "n-2", status: "withdrawn", file: null },
        ],
      }),
    ).toEqual({
      enabled: false,
      notices: [
        {
          id: "n-1",
          status: "in_review",
          totalCents: 518056,
          paidOn: "2026-12-09",
          trackingKey: null,
          fileName: "comprobante.pdf",
          fileSize: 1024,
          version: 3,
          items: [
            {
              id: "inv-1",
              folio: null,
              periodKey: "2026-11",
              amountCents: 518056,
              pending: true,
            },
          ],
          responseMessage: null,
          receivedAmountCents: null,
          cardWillResume: true,
          reportedByName: "Rosa Alcántara",
          reportedAt: "2026-12-10T16:00:00.000Z",
        },
      ],
    });
  });
});
