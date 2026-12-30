import { describe, expect, it } from "vitest";
import type { PlatformTodayItem } from "../../domain/today";
import { mapPlatformToday } from "../../infrastructure/platformTodayApi";
import { formatTodaySentAt, opsTodayCopy, todayItemReason } from "./opsTodayCopy";
import { todayActionHref } from "./platformHoyItem";

/**
 * Consola Hoy y Cobranza · F4 (V4 F-6…F-9, aditivos de GET /platform/today) en el copy de Hoy.
 */

const name = (c: string) => (c === "pb" ? "[Producto B]" : "Tlamx");
// 25 nov 2026 19:42 CDMX (reloj del artboard).
const NOW = new Date("2026-11-26T01:42:00.000Z");

function item(over: Partial<PlatformTodayItem>): PlatformTodayItem {
  return {
    account: { id: "acc-1", name: "Cuenta" },
    tenantId: "t-1",
    productCode: "tlamx",
    productCodes: ["tlamx"],
    amountCents: null,
    facts: {},
    action: "open_subscription",
    ...over,
  };
}

describe("todayItemReason · F4", () => {
  it("F-6: rechazado con folio («· SAAS-2610-0027 vence el 30 nov»); sin folio, como antes", () => {
    const facts = { failureCode: "expired_card", dueDate: "2026-11-30T18:00:00.000Z", autoChargeOutcome: "failed" };
    expect(
      todayItemReason("auto_charge_failed", item({ facts: { ...facts, invoiceFolios: ["SAAS-2610-0027"] } }), name),
    ).toBe("Stripe rechazó el cobro (tarjeta vencida) · SAAS-2610-0027 vence el 30 nov");
    expect(todayItemReason("auto_charge_failed", item({ facts }), name)).toBe(
      "Stripe rechazó el cobro (tarjeta vencida) · vence el 30 nov",
    );
  });

  it("F-6: por vencer con folio («SAAS-2610-0042 vence el 30 nov · cobro manual»)", () => {
    const facts = { dueDate: "2026-11-30T18:00:00.000Z", collectionMode: "manual" as const };
    expect(todayItemReason("due_soon", item({ facts: { ...facts, invoiceFolios: ["SAAS-2610-0042"] } }), name)).toBe(
      "SAAS-2610-0042 vence el 30 nov · cobro manual",
    );
    expect(todayItemReason("due_soon", item({ facts: { ...facts, invoiceFolios: [] } }), name)).toBe(
      "Vence el 30 nov · cobro manual",
    );
  });

  it("HS-38: «Hoy» repite el modo de Cobranza: sin tarjeta, tarjeta no habilitada y tarjeta habilitada", () => {
    const reason = (collectionMode: "manual" | "auto_stripe") =>
      todayItemReason("due_soon", item({ facts: { dueDate: "2026-11-30T18:00:00.000Z", collectionMode } }), name);
    // El API resuelve el modo: los dos primeros casos llegan como `manual`.
    expect(reason("manual")).toBe("Vence el 30 nov · cobro manual");
    expect(reason("auto_stripe")).toBe("Vence el 30 nov · cobro automático con Stripe");
  });

  it("HS-38: un rechazo de una cuenta en manual ofrece «Registrar pago»", () => {
    const rejected = item({
      action: "register_payment",
      facts: { failureCode: "expired_card", autoChargeOutcome: "failed", collectionMode: "manual" },
    });
    expect(todayItemReason("auto_charge_failed", rejected, name)).toBe("Stripe rechazó el cobro (tarjeta vencida)");
    expect(opsTodayCopy.actions[rejected.action]).toBe("Registrar pago");
    expect(todayActionHref(rejected)).toBe("/platform/billing/ar?view=to_collect&tenant_id=t-1");
  });

  it("F-7: invitación reenviada hoy («Invitación reenviada hoy 10:42 · expira en 41 h»)", () => {
    const now = new Date("2026-11-25T18:00:00.000Z"); // 12:00 CDMX
    const facts = {
      invitationStatus: "pending",
      invitationExpiresAt: "2026-11-27T11:00:00.000Z",
      invitationLastSentAt: "2026-11-25T16:42:00.000Z",
    };
    expect(todayItemReason("activation", item({ facts: { ...facts, invitationResent: true } }), name, now)).toBe(
      "Invitación reenviada hoy 10:42 · expira en 41 h",
    );
    // Enviada una sola vez: la frase de siempre.
    expect(todayItemReason("activation", item({ facts: { ...facts, invitationResent: false } }), name, now)).toBe(
      "El admin no ha abierto la invitación · expira en 41 h",
    );
  });

  it("F-7: reenviada otro día → «el 24 nov»", () => {
    expect(formatTodaySentAt("2026-11-24T20:00:00.000Z", NOW)).toBe("el 24 nov");
    expect(formatTodaySentAt("2026-11-25T16:42:00.000Z", NOW)).toBe("hoy 10:42");
    expect(formatTodaySentAt(null, NOW)).toBeNull();
  });

  it("F-8: facturas de la prueba («9 viajes y 14 facturas en la prueba»); sin el dato, como antes", () => {
    const base = { trialEndsAt: "2026-11-27T18:00:00.000Z", tripCount: 9 };
    expect(todayItemReason("trial_ending", item({ facts: { ...base, trialInvoiceCount: 14 } }), name)).toBe(
      "Termina el 27 nov · 9 viajes y 14 facturas en la prueba",
    );
    expect(todayItemReason("trial_ending", item({ facts: { ...base, trialInvoiceCount: 1 } }), name)).toBe(
      "Termina el 27 nov · 9 viajes y 1 factura en la prueba",
    );
    expect(todayItemReason("trial_ending", item({ facts: base }), name)).toBe(
      "Termina el 27 nov · 9 viajes en la prueba",
    );
  });
});

describe("Próximos 7 días · F4", () => {
  it("F-6: «Vence SAAS-2610-0042 · $3,480»; sin folio «Vence cobro · $3,480»", () => {
    expect(opsTodayCopy.upcoming.invoice_due("$3,480", "SAAS-2610-0042")).toBe("Vence SAAS-2610-0042 · $3,480");
    expect(opsTodayCopy.upcoming.invoice_due("$3,480", null)).toBe("Vence cobro · $3,480");
  });

  it("F-9: renovaciones con modo y monto; sin datos, «Fin de periodo»", () => {
    const how = opsTodayCopy.renewalsHow;
    expect(how({ count: 28, amountCents: 2_790_000, collectionMode: "auto_stripe", autoChargeCount: 28 })).toBe(
      "Cobro automático · $27.9k",
    );
    expect(how({ count: 2, amountCents: 348_000, collectionMode: "manual", autoChargeCount: 0 })).toBe(
      "Cobro manual · $3.5k",
    );
    expect(how({ count: 28, amountCents: 2_790_000, collectionMode: "mixed", autoChargeCount: 20 })).toBe(
      "20 de 28 con cobro automático · $27.9k",
    );
    expect(how({ count: 28, amountCents: null, collectionMode: null, autoChargeCount: null })).toBe("Fin de periodo");
  });
});

describe("platformTodayApi · F4", () => {
  it("mapea folios, reenvío, facturas de la prueba y modo de renovaciones; tolera un API sin los campos", () => {
    const t = mapPlatformToday({
      generated_at: "2026-11-25T19:42:00.000Z",
      health_as_of: null,
      currency: "MXN",
      kpis: {
        mrr: { cents: 0, prev_period: null, by_product: [] },
        accounts: { total: 0, active: 0, trialing: 0, suspended: 0, by_product: [] },
        overdue: { cents: 0, accounts: 0, oldest_days: 0, by_product: [] },
        collected: { period_key: "2026-11", cents: 0, expected_cents: 0, by_product: [] },
      },
      queues: [
        {
          id: "activation",
          tone: "warn",
          items: [
            {
              account: { id: "a1", name: "Fletes" },
              tenant_id: "t1",
              product_code: "pb",
              product_codes: ["pb"],
              amount_cents: null,
              facts: {
                invoice_folios: ["SAAS-2610-0042"],
                invitation_last_sent_at: "2026-11-25T16:42:00.000Z",
                invitation_resent: true,
                trial_invoice_count: 14,
              },
              action: "open_subscription",
            },
          ],
        },
      ],
      upcoming: [
        {
          date: "2026-11-30T18:00:00.000Z",
          kind: "invoice_due",
          account: { id: "a1", name: "Fletes" },
          tenant_id: "t1",
          product_code: "tlamx",
          amount_cents: 348000,
          count: 1,
          folio: "SAAS-2610-0042",
          collection_mode: null,
          auto_charge_count: null,
        },
        {
          date: "2026-12-01T18:00:00.000Z",
          kind: "renewals",
          account: null,
          tenant_id: null,
          product_code: null,
          amount_cents: 2790000,
          count: 28,
          folio: null,
          collection_mode: "auto_stripe",
          auto_charge_count: 28,
        },
        // API anterior (sin aditivos de F4).
        { date: "2026-12-02T18:00:00.000Z", kind: "renewals", account: null, tenant_id: null, product_code: null, amount_cents: null, count: 3 },
      ],
      by_product: [],
    });
    expect(t.queues[0]!.items[0]!.facts).toMatchObject({
      invoiceFolios: ["SAAS-2610-0042"],
      invitationLastSentAt: "2026-11-25T16:42:00.000Z",
      invitationResent: true,
      trialInvoiceCount: 14,
    });
    expect(t.upcoming[0]).toMatchObject({ folio: "SAAS-2610-0042", collectionMode: null });
    expect(t.upcoming[1]).toMatchObject({ amountCents: 2790000, collectionMode: "auto_stripe", autoChargeCount: 28 });
    expect(t.upcoming[2]).toMatchObject({ folio: null, collectionMode: null, autoChargeCount: null });
  });
});
