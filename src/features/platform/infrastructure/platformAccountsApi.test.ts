import { describe, expect, it } from "vitest";
import {
  mapPlatformAccountContacts,
  mapPlatformAccountCounts,
  mapPlatformAccountDetail,
  mapPlatformAccountListItem,
} from "./platformAccountsApi";

describe("platformAccountsApi mappers (PLT-0001 F2)", () => {
  it("mapea la fila de cuenta snake_case → camelCase", () => {
    const item = mapPlatformAccountListItem({
      id: "a1",
      display_name: "Fletes",
      legal_name: null,
      rfc: "FRA010101AB1",
      stage: "trialing",
      stage_note: {
        subscription_id: "t1",
        product_code: "tlamx",
        stage: "trialing",
        reason_code: "trial",
        trial_ends_at: "2026-12-12T06:00:00.000Z",
      },
      secondary_indicator: {
        axis: "usage",
        tone: "warn",
        code: "quota_near_limit",
        subscription_id: "t0",
        product_code: "tlamx",
        metric: "stamps",
        used: 920,
        included: 1000,
        score: null,
      },
      requires_attention: false,
      attention_reasons: [],
      subscriptions: [
        {
          id: "t0",
          product_code: "tlamx",
          tenant_name: "Fletes",
          subdomain: "fletes",
          stage: "active",
          access_status: "active",
          subscription_status: "active",
          plan_code: "flota",
          plan_name: "Flota",
          addon_codes: ["gps_tracking"],
        },
      ],
      balance: { currency: "MXN", open_cents: 10, overdue_cents: 5, max_days_overdue: 2 },
      last_activity: {
        at: "2026-11-27T18:04:11.000Z",
        action: "saas_invoice_paid",
        actor: { type: "platform_user", email: "ops@b.test" },
        subscription_id: "t0",
        product_code: "tlamx",
      },
      suggested_action: { code: "view_collections", subscription_id: "t0" },
    });
    expect(item.displayName).toBe("Fletes");
    expect(item.stageNote).toMatchObject({ subscriptionId: "t1", reasonCode: "trial" });
    expect(item.secondaryIndicator).toMatchObject({ axis: "usage", used: 920, included: 1000 });
    expect(item.subscriptions[0]).toMatchObject({ accessStatus: "active", addonCodes: ["gps_tracking"] });
    expect(item.balance).toEqual({
      currency: "MXN",
      openCents: 10,
      overdueCents: 5,
      maxDaysOverdue: 2,
      nextDueAt: null,
      lastAutoChargeStatus: null,
    });
    // Respuesta F2 sin `addons`: se derivan de addon_codes con unidades null.
    expect(item.subscriptions[0]?.addons).toEqual([{ code: "gps_tracking", units: null }]);
    expect(item.lastActivity?.actor).toEqual({ type: "platform_user", email: "ops@b.test" });
    expect(item.suggestedAction).toEqual({ code: "view_collections", subscriptionId: "t0" });
  });

  it("conteos con default 0", () => {
    expect(mapPlatformAccountCounts({ all: 3, suspended: 1 })).toEqual({
      all: 3,
      requires_attention: 0,
      trialing: 0,
      overdue_balance: 0,
      suspended: 1,
      allProducts: 3,
    });
    expect(mapPlatformAccountCounts({ all: 2, all_products: 7 }).allProducts).toBe(7);
  });

  it("mapea la ficha de cuenta (F3)", () => {
    const base = {
      id: "a1",
      display_name: "Fletes",
      legal_name: null,
      rfc: null,
      stage: "active",
      stage_note: null,
      secondary_indicator: null,
      requires_attention: false,
      attention_reasons: [],
      subscriptions: [],
      balance: { currency: "MXN", open_cents: 0, overdue_cents: 0, max_days_overdue: 0 },
      last_activity: null,
      suggested_action: { code: "open_account", subscription_id: null },
      created_at: "2025-03-14T12:00:00.000Z",
    };
    const d = mapPlatformAccountDetail({
      ...base,
      kpis: {
        health: { score: 35, subscription_id: "t1", product_code: "tlamx" },
        balance_by_subscription: [{ subscription_id: "t1", product_code: "tlamx", open_cents: 5, overdue_cents: 0 }],
        subscriptions: { total: 1, by_stage: { at_risk: 1 } },
        next_event: { kind: "invoice_due", at: "2026-11-30T06:00:00.000Z", subscription_id: "t1", product_code: "tlamx" },
      },
      requires_action: [
        { code: "invoice_due_soon", tone: "warn", subscription_id: "t1", product_code: "tlamx", amount_cents: 5, at: "2026-11-30T06:00:00.000Z", used: null, included: null },
      ],
      recent_activity: [
        { at: "2026-11-25T10:42:00.000Z", action: "tenant_admin_activation_resent", actor: { type: "platform_user", email: "laura@b.mx" }, subscription_id: "t1", product_code: "tlamx", target_type: "tenant", metadata: null },
      ],
    });
    expect(d.createdAt).toBe("2025-03-14T12:00:00.000Z");
    expect(d.kpis.health).toEqual({ score: 35, subscriptionId: "t1", productCode: "tlamx" });
    expect(d.kpis.nextEvent?.kind).toBe("invoice_due");
    expect(d.requiresAction[0]).toMatchObject({ code: "invoice_due_soon", amountCents: 5 });
    expect(d.recentActivity[0]).toMatchObject({ actor: { type: "platform_user", email: "laura@b.mx" }, metadata: {} });
  });

  it("mapea contactos y acceso (F3)", () => {
    const c = mapPlatformAccountContacts({
      contacts: [{ id: "c1", kind: "billing", name: null, email: "cobro@x.mx", phone: null, is_primary: true }],
      access: [{ subscription_id: "t1", product_code: "tlamx", subdomain: "x", admin_activation_status: "pending", admin_activation_expires_at: null, active_users: 4 }],
    });
    expect(c.contacts[0]).toEqual({ id: "c1", kind: "billing", name: null, email: "cobro@x.mx", phone: null, isPrimary: true });
    expect(c.access[0]).toMatchObject({ adminActivationStatus: "pending", activeUsers: 4 });
  });
});
