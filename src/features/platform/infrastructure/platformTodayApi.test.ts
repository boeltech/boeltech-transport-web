import { describe, expect, it } from "vitest";
import { mapPlatformToday, mapPlatformTodayItem } from "./platformTodayApi";

describe("platformTodayApi mapper (consola Hoy F1)", () => {
  it("mapea snake_case → camelCase, incluidos los facts", () => {
    const t = mapPlatformToday({
      generated_at: "2026-11-25T19:42:00.000Z",
      health_as_of: null,
      currency: "MXN",
      kpis: {
        mrr: { cents: 100, prev_period: { period_key: "2026-10", billed_cents: 90 }, by_product: [{ product_code: "tlamx", cents: 100 }] },
        accounts: { total: 2, active: 1, trialing: 1, suspended: 0, by_product: [{ product_code: "tlamx", count: 2 }] },
        overdue: { cents: 5, accounts: 1, oldest_days: 3, by_product: [] },
        collected: { period_key: "2026-11", cents: 1, expected_cents: 2, by_product: [{ product_code: "tlamx", cents: 1, expected_cents: 2 }] },
      },
      queues: [
        {
          id: "auto_charge_failed",
          tone: "danger",
          items: [
            {
              account: { id: "a1", name: "Ruta 57" },
              tenant_id: "t1",
              product_code: "tlamx",
              product_codes: ["tlamx"],
              amount_cents: 221000,
              facts: {
                invoice_ids: ["i1"],
                due_date: "2026-11-30T18:00:00.000Z",
                failure_code: "expired_card",
                auto_charge_outcome: "failed",
                collection_mode: "auto_stripe",
              },
              action: "open_subscription_billing",
            },
          ],
        },
      ],
      upcoming: [
        { date: "2026-12-01T18:00:00.000Z", kind: "renewals", account: null, tenant_id: null, product_code: null, amount_cents: null, count: 3 },
      ],
      by_product: [{ product_code: "tlamx", accounts: 2, mrr_cents: 100, at_risk: 0 }],
    });
    expect(t.kpis.mrr.prevPeriod).toEqual({ periodKey: "2026-10", billedCents: 90 });
    expect(t.kpis.overdue.oldestDays).toBe(3);
    expect(t.kpis.collected.byProduct[0]).toEqual({ productCode: "tlamx", cents: 1, expectedCents: 2 });
    expect(t.queues[0]!.items[0]).toMatchObject({
      tenantId: "t1",
      action: "open_subscription_billing",
      facts: {
        invoiceIds: ["i1"],
        failureCode: "expired_card",
        autoChargeOutcome: "failed",
        collectionMode: "auto_stripe",
        dueDate: "2026-11-30T18:00:00.000Z",
      },
    });
    expect(t.upcoming[0]).toMatchObject({ kind: "renewals", count: 3, tenantId: null });
    expect(t.byProduct[0]).toEqual({ productCode: "tlamx", accounts: 2, mrrCents: 100, atRisk: 0 });
  });
});

describe("mapPlatformTodayItem · hold_reason", () => {
  const map = (facts: Record<string, unknown>) =>
    mapPlatformTodayItem({
      account: { id: "a1", name: "Ruta 57" },
      tenant_id: "t1",
      product_code: "tlamx",
      product_codes: ["tlamx"],
      amount_cents: null,
      facts,
      action: "open_collections",
    }).facts;

  it("mapea los dos motivos; ausente, null o desconocido no aparece", () => {
    expect(map({ hold_reason: "account_not_enabled" }).holdReason).toBe("account_not_enabled");
    expect(map({ hold_reason: "before_account_start" }).holdReason).toBe("before_account_start");
    for (const facts of [{}, { hold_reason: null }, { hold_reason: "otro" }]) {
      expect(map(facts)).not.toHaveProperty("holdReason");
    }
  });

  it("complemento a mano y tarjeta en pausa", () => {
    const raw = {
      account: { id: "a1", name: "Bajío" },
      tenant_id: "t1",
      product_code: "tlamx",
      product_codes: ["tlamx"],
      amount_cents: 518056,
      facts: {
        external_complement_id: "ec-1",
        external_complement_status: "due_soon",
        invoice_count: 2,
        responsible_name: "Laura Ortiz",
        responsible_assumed: false,
        deadline: "2027-01-05",
        days_left: 2,
      },
      action: "capture_external_folio",
    };
    expect(mapPlatformTodayItem(raw as never).facts.externalComplement).toEqual({
      id: "ec-1",
      status: "due_soon",
      invoiceCount: 2,
      responsibleName: "Laura Ortiz",
      responsibleAssumed: false,
      deadline: "2027-01-05",
      daysLeft: 2,
    });
    const coexisting = { ...raw, facts: { ...raw.facts, coexists_active: true } };
    expect(mapPlatformTodayItem(coexisting as never).facts.externalComplement?.coexistsActive).toBe(true);
    expect(mapPlatformTodayItem({ ...raw, facts: { card_paused: true } } as never).facts).toMatchObject({
      cardPaused: true,
    });
  });
});
