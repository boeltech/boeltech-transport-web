import { describe, expect, it } from "vitest";
import {
  mapPlatformArCloseSummary,
  mapPlatformArCounts,
  mapPlatformCollectionRow,
  type ApiPlatformArCloseSummary,
  type ApiPlatformCollectionRow,
} from "./platformCollectionsApi";

const BASE: ApiPlatformCollectionRow = {
  id: "inv-1",
  tenant_id: "t-1",
  subscription_id: null,
  period_key: "2026-10",
  period_start: "2026-10-01T06:00:00.000Z",
  period_end: "2026-11-01T06:00:00.000Z",
  status: "open",
  currency: "MXN",
  plan_code: "TALENTO",
  stamps_included: 0,
  stamps_used: 0,
  stamps_overage: 0,
  subtotal_cents: 190517,
  tax_cents: 30483,
  total_cents: 221000,
  amount_due_cents: 221000,
  amount_paid_cents: 0,
  issued_at: "2026-11-01T12:00:00.000Z",
  due_date: "2026-11-30T18:00:00.000Z",
  paid_at: null,
  voided_at: null,
  void_reason: null,
  notes: null,
  days_overdue: 0,
  origin: "auto_period_issue",
  created_at: "2026-11-01T12:00:00.000Z",
  updated_at: "2026-11-01T12:00:00.000Z",
  tenant_name: "ruta57",
  subdomain: "ruta57",
  subscription_status: "active",
} as ApiPlatformCollectionRow;

describe("platformCollectionsApi mappers (consola Cobranza F2)", () => {
  it("maps the F2 additive fields of /billing/ar", () => {
    const row = mapPlatformCollectionRow({
      ...BASE,
      folio: "SAAS-2610-0027",
      account: { id: "acc-2", name: "Autotransportes Ruta 57" },
      product_code: "tlamx",
      concept: { period_key: "2026-10", plan_code: "TALENTO", motrices: 64, addons: ["GPS"] },
      collection: {
        mode: "auto_stripe",
        has_payment_method: true,
        last_attempt: { outcome: "failed", failure_code: "expired_card", failure_label_key: "expired_card", at: "2026-11-20T12:00:00.000Z" },
      },
      next_action: "open_subscription_billing",
    });
    expect(row).toMatchObject({
      id: "inv-1",
      tenantName: "ruta57",
      folio: "SAAS-2610-0027",
      account: { id: "acc-2", name: "Autotransportes Ruta 57" },
      productCode: "tlamx",
      concept: { periodKey: "2026-10", planCode: "TALENTO", motrices: 64, addons: ["GPS"] },
      collection: {
        mode: "auto_stripe",
        hasPaymentMethod: true,
        lastAttempt: { outcome: "failed", failureCode: "expired_card", failureLabelKey: "expired_card" },
      },
      nextAction: "open_subscription_billing",
    });
  });

  it("tolerates rows from the previous API (no F2 fields)", () => {
    const row = mapPlatformCollectionRow(BASE);
    expect(row.folio).toBeNull();
    expect(row.account).toBeNull();
    expect(row.productCode).toBe("tlamx");
    expect(row.concept).toEqual({ periodKey: "2026-10", planCode: "TALENTO", motrices: null, addons: [] });
    expect(row.collection).toEqual({ mode: "manual", hasPaymentMethod: false, manualMethod: null, lastAttempt: null });
    expect(row.nextAction).toBeNull();
  });

  it("F-13 (F3): maps collection.manual_method and ignores unknown methods", () => {
    const spei = mapPlatformCollectionRow({
      ...BASE,
      collection: { mode: "manual", has_payment_method: false, manual_method: "spei", last_attempt: null },
    });
    expect(spei.collection.manualMethod).toBe("spei");
    const odd = mapPlatformCollectionRow({
      ...BASE,
      collection: { mode: "manual", has_payment_method: false, manual_method: "stripe", last_attempt: null },
    });
    expect(odd.collection.manualMethod).toBeNull();
  });

  it("F8: maps optional collection extras and reversals; missing fields keep the F2 row", () => {
    const withExtras = mapPlatformCollectionRow({
      ...BASE,
      collection: {
        mode: "auto_stripe",
        has_payment_method: true,
        last_attempt: null,
        card_rail_enabled: true,
        state: "new_card",
        failure_reason_key: "stolen_card",
        notice_action: "request_new_card",
        last_notice_at: "2026-12-01T16:42:00.000Z",
        manual_notice_next_allowed_at: "2026-12-02T16:42:00.000Z",
      },
      reversals: [
        {
          kind: "refund",
          amount_cents: 259028,
          at: "2026-12-03T18:00:00.000Z",
          closed_at: "2026-12-03T18:00:00.000Z",
          status: "done",
          duplicate: false,
          reason: null,
          evidence_due_at: null,
        },
      ],
    });
    expect(withExtras.collection).toMatchObject({
      state: "new_card",
      failureReasonKey: "stolen_card",
      noticeAction: "request_new_card",
      lastNoticeAt: "2026-12-01T16:42:00.000Z",
      manualNoticeNextAllowedAt: "2026-12-02T16:42:00.000Z",
    });
    expect(withExtras.reversals).toEqual([
      expect.objectContaining({ kind: "refund", amountCents: 259028, status: "done" }),
    ]);
    expect(mapPlatformCollectionRow(BASE).collection.state).toBeUndefined();
  });

  it("maps close-summary and counts", () => {
    const raw: ApiPlatformArCloseSummary = {
      period_key: "2026-10",
      issuance: {
        ran: true,
        issued: 28,
        issued_at: "2026-11-01T12:00:00.000Z",
        exceptions: [{ account: { id: "a", name: "SG" }, tenant_id: "t", product_code: "tlamx", reason: "NO_CUT" }],
      },
      auto_charge: { charged: 24, charged_cents: 2705000, failed: 1, requires_action: 1, processing: 0 },
      manual: { open: 1, open_cents: 348000, accounts: [{ id: "f", name: "Fletes" }] },
      carry_over_overdue: { invoices: 2, cents: 824000, accounts: 1 },
    };
    const s = mapPlatformArCloseSummary(raw);
    // HS-20: un API anterior no manda las fechas; `issued_at` (la corrida) no las sustituye.
    expect(s.issuance).toMatchObject({ firstIssuedAt: null, lastIssuedAt: null });
    expect(
      mapPlatformArCloseSummary({
        ...raw,
        issuance: {
          ...raw.issuance,
          first_issued_at: "2026-11-01T12:00:00.000Z",
          last_issued_at: "2026-12-15T18:00:00.000Z",
        },
      }).issuance,
    ).toMatchObject({ firstIssuedAt: "2026-11-01T12:00:00.000Z", lastIssuedAt: "2026-12-15T18:00:00.000Z" });
    expect(s.issuance.exceptions[0]).toEqual({
      account: { id: "a", name: "SG" },
      tenantId: "t",
      productCode: "tlamx",
      reason: "NO_CUT",
      subscriptionStatus: null,
    });
    expect(s.autoCharge).toEqual({
      charged: 24,
      chargedCents: 2705000,
      failed: 1,
      requiresAction: 1,
      processing: 0,
      cardPaused: { count: 0, invoice: null },
    });
    expect(s.manual.openCents).toBe(348000);

    expect(
      mapPlatformArCounts({
        to_collect: 6,
        overdue: 2,
        exceptions: 3,
        exceptions_detail: { auto_charge: 2, issuance: 1, issuance_period_key: "2026-10" },
        paid: 24,
        all: 30,
      }),
    ).toEqual({
      toCollect: 6,
      overdue: 2,
      exceptions: 3,
      exceptionsDetail: { autoCharge: 2, issuance: 1, issuancePeriodKey: "2026-10" },
      paid: 24,
      all: 30,
      // F4 saas-cfdi: sin `cfdi_attention` en el payload → 0.
      cfdiAttention: 0,
    });
  });

  it("complemento a mano y pausa en el cobro y el cierre; con la API anterior quedan vacíos", () => {
    const old = mapPlatformCollectionRow(BASE);
    expect(old.externalComplement ?? null).toBeNull();
    expect(old.cardPause ?? null).toBeNull();
    expect(old.externalCreditInvoice ?? null).toBeNull();
    const row = mapPlatformCollectionRow({
      ...BASE,
      external_credit_invoice: { responsible_name: null },
      external_complement: { id: "ec-1", status: "captured", invoice_count: 1, current_folio: { uuid: "U", issued_on: "2026-12-14" } },
      card_pause: { origin: "rejected_deposit", paused_on: "2026-12-09", transfer_notice_open: false },
    } as never);
    expect(row.externalCreditInvoice).toEqual({ responsibleName: null });
    expect(row.externalComplement).toMatchObject({ id: "ec-1", status: "captured", currentFolio: { uuid: "U", issuedOn: "2026-12-14" } });
    expect(row.cardPause).toEqual({ origin: "rejected_deposit", pausedOn: "2026-12-09" });
    const close = mapPlatformArCloseSummary({
      period_key: "2026-12",
      issuance: { ran: true, issued: 1, issued_at: null, exceptions: [] },
      auto_charge: { charged: 0, charged_cents: 0, failed: 0, requires_action: 0, processing: 0, card_paused: { count: 1, invoice: { id: "i", tenant_id: "t" } } },
      manual: { open: 0, open_cents: 0, accounts: [] },
      carry_over_overdue: { invoices: 0, cents: 0, accounts: 0 },
      invoicing: {
        cash: 0, credit: 1, attention: 0, rep_pending: 0, rep_deadline: null,
        external_complements: { pending: 1, deadline: "2027-01-05", external_complement_id: "ec-1" },
      },
    } as never);
    expect(close.autoCharge.cardPaused).toEqual({ count: 1, invoice: { id: "i", tenantId: "t" } });
    expect(close.invoicing?.byHand).toEqual({ pending: 1, deadline: "2027-01-05", id: "ec-1" });
  });
});
