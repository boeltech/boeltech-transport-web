import { describe, expect, it } from "vitest";
import {
  mapPlatformBillingPlan,
  mapPlatformMetrics,
  mapPlatformTenantDetail,
  mapPlatformTenantListItem,
  mapPlatformUser,
  mapPlatformAuditLogItem,
  mapPlatformPlanChangePreview,
  mapPlatformSubscriptionUpsertPreview,
  mapPlatformEntitlementMutationPreview,
  mapPlatformTenantStampUsage,
  mapPlatformTenantSubscription,
  mapPlatformTenantEntitlements,
  mapPlatformModuleCatalogItem,
  mapPlatformSaasArRow,
  mapPlatformSaasInvoice,
  mapPlatformCloseRun,
  mapPlatformChargeRun,
  mapPlatformReconciliationPreview,
  toApiCreatePlatformTenant,
  toApiUpdatePlatformTenantStatus,
} from "./mappers";
import type { ApiBillingUsage } from "@features/billing/infrastructure/mappers";

describe("platform mappers", () => {
  it("mapPlatformUser converts snake_case API user", () => {
    const user = mapPlatformUser({
      id: "u1",
      email: "owner@boeltech.com",
      first_name: "Boeltech",
      last_name: "Owner",
      platform_role: "platform_owner",
      scope: "platform",
      mfa_enabled: false,
      mfa_enabled_at: null,
    });

    expect(user.platformRole).toBe("platform_owner");
    expect(user.firstName).toBe("Boeltech");
    expect(user.mfaEnabled).toBe(false);
  });

  it("isApiPlatformMfaChallenge detects MFA challenge payloads", async () => {
    const { isApiPlatformMfaChallenge } = await import("./mappers");
    expect(
      isApiPlatformMfaChallenge({
        needs_mfa: true,
        mfa_challenge_token: "tok",
        mfa_challenge_expires_at: "2026-01-01T00:00:00.000Z",
      }),
    ).toBe(true);
    expect(
      isApiPlatformMfaChallenge({
        access_token: "a",
        refresh_token: "r",
        user: {
          id: "u1",
          email: "a@b.c",
          first_name: "A",
          last_name: "B",
          platform_role: "platform_owner",
          scope: "platform",
        },
      }),
    ).toBe(false);
  });

  it("mapPlatformTenantListItem maps usage counters", () => {
    const item = mapPlatformTenantListItem({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      subscription_status: "past_due",
      plan_code: "operacion_esencial",
      plan_name: "Operación Esencial",
      user_count: 2,
      branch_count: 1,
      trip_count: 5,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: null,
    });

    expect(item.planCode).toBe("operacion_esencial");
    expect(item.tripCount).toBe(5);
    expect(item.subscriptionStatus).toBe("past_due");
    expect(item.declaredFleetBand).toBeNull();
    expect(item.healthScore).toBeNull();
    expect(item.lifecycleStage).toBe("provisioning");
    expect(item.healthAsOf).toBeNull();
    expect(item.activeModuleCount).toBe(0);
    expect(item.activeModuleCodes).toEqual([]);
  });

  it("mapPlatformTenantListItem maps active_module_count / codes (S5)", () => {
    const item = mapPlatformTenantListItem({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      plan_code: "operacion_micro",
      plan_name: "Micro",
      user_count: 1,
      branch_count: 1,
      trip_count: 0,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: null,
      active_module_count: 2,
      active_module_codes: ["gps_tracking", "pack_ops"],
    });

    expect(item.activeModuleCount).toBe(2);
    expect(item.activeModuleCodes).toEqual(["gps_tracking", "pack_ops"]);
  });

  it("mapPlatformTenantListItem maps health and lifecycle", () => {
    const item = mapPlatformTenantListItem({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      plan_code: "operacion_esencial",
      plan_name: "Operación Esencial",
      user_count: 2,
      branch_count: 1,
      trip_count: 5,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: null,
      health_score: 32,
      lifecycle_stage: "at_risk",
      health_as_of: "2026-09-21T12:00:00.000Z",
    });

    expect(item.healthScore).toBe(32);
    expect(item.lifecycleStage).toBe("at_risk");
    expect(item.healthAsOf).toBe("2026-09-21T12:00:00.000Z");
  });

  it("mapPlatformTenantListItem maps declared fleet", () => {
    const item = mapPlatformTenantListItem({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      plan_code: "operacion_crecimiento",
      plan_name: "Operación Crecimiento",
      declared_fleet_band: "11_30",
      declared_fleet_units: 20,
      user_count: 2,
      branch_count: 1,
      trip_count: 5,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: null,
    });

    expect(item.declaredFleetBand).toBe("11_30");
    expect(item.declaredFleetUnits).toBe(20);
  });

  it("mapPlatformTenantDetail prefers usage block", () => {
    const detail = mapPlatformTenantDetail({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "suspended",
      plan_code: null,
      plan_name: null,
      user_count: 1,
      branch_count: 0,
      trip_count: 0,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: "2026-07-01T12:00:00.000Z",
      usage: { user_count: 3, branch_count: 2, trip_count: 10 },
    });

    expect(detail.usage.userCount).toBe(3);
    expect(detail.status).toBe("suspended");
    expect(detail.adminActivation).toBeNull();
    expect(detail.health.score).toBeNull();
    expect(detail.health.signals).toBeNull();
  });

  it("mapPlatformTenantDetail maps embedded health breakdown", () => {
    const detail = mapPlatformTenantDetail({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      plan_code: "operacion_esencial",
      plan_name: "Operación Esencial",
      user_count: 1,
      branch_count: 0,
      trip_count: 0,
      created_at: "2026-06-01T12:00:00.000Z",
      suspended_at: null,
      health_score: 72,
      lifecycle_stage: "active",
      health: {
        score: 72,
        as_of: "2026-09-21T12:00:00.000Z",
        signals: {
          fiscal: 80,
          payment: 70,
          adoption: 60,
          fleet: 50,
          engagement: 90,
        },
        weights: {
          fiscal: 0.3,
          payment: 0.25,
          adoption: 0.2,
          fleet: 0.15,
          engagement: 0.1,
        },
      },
    });

    expect(detail.health.score).toBe(72);
    expect(detail.health.signals?.fiscal).toBe(80);
    expect(detail.healthScore).toBe(72);
  });

  it("mapPlatformPulse maps KPIs and attention queue", async () => {
    const { mapPlatformPulse } = await import("./mappers");
    const pulse = mapPlatformPulse({
      generated_at: "2026-09-21T12:00:00.000Z",
      health_as_of: "2026-09-21T11:55:00.000Z",
      kpis: {
        mrr_cents: 1_250_000,
        currency: "MXN",
        cxc_overdue_cents: 50_000,
        tenants_at_risk: 2,
        trials_active: 3,
        stamps_issued_mtd: 120,
        motrices_administered: 40,
        nrr_pct: null,
        trial_to_paid_pct_30d: null,
      },
      attention_queue: [
        {
          tenant_id: "t-risk",
          name: "Riesgo SA",
          subdomain: "riesgo",
          lifecycle_stage: "at_risk",
          health_score: 28,
          reason_codes: ["health_below_threshold", "cxc_overdue"],
          cxc_overdue_cents: 50_000,
          subscription_status: "past_due",
          access_status: "active",
        },
      ],
    });

    expect(pulse.kpis.mrrCents).toBe(1_250_000);
    expect(pulse.attentionQueue).toHaveLength(1);
    expect(pulse.attentionQueue[0].reasonCodes).toContain("cxc_overdue");
    expect(pulse.attentionQueue[0].healthScore).toBe(28);
  });

  it("mapAdminActivation and detail map admin_activation", async () => {
    const { mapAdminActivation, mapCreatePlatformTenantResult } =
      await import("./mappers");
    const activation = mapAdminActivation({
      status: "pending",
      email: "admin@demo.mx",
      expires_at: "2026-08-14T18:00:00.000Z",
      last_sent_at: "2026-08-07T18:00:00.000Z",
      last_send_error: null,
      send_attempts: 1,
      first_name: "Ada",
      last_name: "Admin",
      used_at: "2026-08-08T12:00:00.000Z",
    });
    expect(activation).toEqual({
      status: "pending",
      email: "admin@demo.mx",
      expiresAt: "2026-08-14T18:00:00.000Z",
      lastSentAt: "2026-08-07T18:00:00.000Z",
      lastSendError: null,
      sendAttempts: 1,
      firstName: "Ada",
      lastName: "Admin",
      usedAt: "2026-08-08T12:00:00.000Z",
    });

    const detail = mapPlatformTenantDetail({
      id: "t1",
      name: "Demo",
      subdomain: "demo",
      status: "active",
      plan_code: "operacion_esencial",
      plan_name: "Operación Esencial",
      user_count: 1,
      branch_count: 0,
      trip_count: 0,
      created_at: "2026-08-07T18:00:00.000Z",
      suspended_at: null,
      admin_activation: {
        status: "email_failed",
        email: "admin@demo.mx",
        expires_at: "2026-08-14T18:00:00.000Z",
        last_sent_at: "2026-08-07T18:00:00.000Z",
        last_send_error: "EMAIL_SEND_FAILED",
        send_attempts: 1,
      },
    });
    expect(detail.adminActivation?.status).toBe("email_failed");
    expect(detail.adminActivation?.lastSendError).toBe("EMAIL_SEND_FAILED");
    expect(detail.adminActivation?.firstName).toBeNull();
    expect(detail.adminActivation?.lastName).toBeNull();
    expect(detail.adminActivation?.usedAt).toBeNull();

    const created = mapCreatePlatformTenantResult({
      tenant: {
        id: "t1",
        name: "Demo",
        subdomain: "demo",
        status: "active",
        plan_code: "operacion_esencial",
        plan_name: "Operación Esencial",
        user_count: 1,
        branch_count: 0,
        trip_count: 0,
        created_at: "2026-08-07T18:00:00.000Z",
        suspended_at: null,
      },
      admin: {
        id: "u1",
        email: "admin@demo.mx",
        first_name: "Ada",
        last_name: "Admin",
        role: "admin",
        status: "pending_activation",
      },
      admin_activation: {
        status: "pending",
        email: "admin@demo.mx",
        expires_at: "2026-08-14T18:00:00.000Z",
        last_sent_at: "2026-08-07T18:00:00.000Z",
        last_send_error: null,
        send_attempts: 1,
      },
    });
    expect(created.admin.firstName).toBe("Ada");
    expect(created.adminActivation.status).toBe("pending");
    expect(created.adminActivation.firstName).toBeNull();
    expect(created.adminActivation.lastName).toBeNull();
    expect(created.adminActivation.usedAt).toBeNull();
    expect(created.tenant.subdomain).toBe("demo");
  });

  it("mapAdminActivation coerces explicit null identity fields to null", async () => {
    const { mapAdminActivation } = await import("./mappers");
    expect(
      mapAdminActivation({
        status: "none",
        email: null,
        expires_at: null,
        last_sent_at: null,
        last_send_error: null,
        send_attempts: 0,
        first_name: null,
        last_name: null,
        used_at: null,
      }),
    ).toMatchObject({
      email: null,
      firstName: null,
      lastName: null,
      usedAt: null,
    });
  });

  it("mapPlatformMetrics maps KPI fields", () => {
    const metrics = mapPlatformMetrics({
      total_tenants: 10,
      active_tenants: 8,
      suspended_tenants: 2,
      tenants_by_plan: { operacion_esencial: 7 },
      total_users: 40,
      tenants_created_last_30_days: 1,
    });

    expect(metrics.totalTenants).toBe(10);
    expect(metrics.tenantsByPlan.operacion_esencial).toBe(7);
  });

  it("mapPlatformBillingPlan maps limits and commercial fields", () => {
    const plan = mapPlatformBillingPlan({
      code: "operacion_esencial",
      name: "Operación Esencial",
      max_users: 3,
      max_branches: 1,
      history_months: 6,
      is_active: true,
      monthly_price_cents: 74900,
      annual_price_cents: 763980,
      included_stamps: 120,
      overage_price_cents: 600,
      quota_policy: "soft_cap",
      features: { support_tier: "email" },
    });

    expect(plan.maxUsers).toBe(3);
    expect(plan.monthlyPriceCents).toBe(74900);
    expect(plan.includedStamps).toBe(120);
    expect(plan.quotaPolicy).toBe("soft_cap");
    expect(plan.pricePerMotrizCents).toBeNull();
    expect(plan.stampsPerMotriz).toBe(30);
    expect(plan.bandQMin).toBeNull();
    expect(plan.bandQMax).toBeNull();
  });

  it("mapPlatformBillingPlan maps SoT v5 motriz fields", () => {
    const plan = mapPlatformBillingPlan({
      code: "operacion_pequena",
      name: "Operación Pequeña",
      max_users: 10,
      max_branches: 3,
      history_months: 12,
      is_active: true,
      monthly_price_cents: 0,
      annual_price_cents: null,
      included_stamps: 0,
      overage_price_cents: 600,
      quota_policy: "soft_cap",
      features: {},
      price_per_motriz_cents: 31900,
      stamps_per_motriz: 30,
      band_q_min: 6,
      band_q_max: 30,
    });

    expect(plan.monthlyPriceCents).toBe(0);
    expect(plan.pricePerMotrizCents).toBe(31900);
    expect(plan.stampsPerMotriz).toBe(30);
    expect(plan.bandQMin).toBe(6);
    expect(plan.bandQMax).toBe(30);
  });

  it("toApiCreatePlatformTenant serializes admin names", () => {
    const body = toApiCreatePlatformTenant({
      company: { name: "Acme", subdomain: "acme" },
      admin: {
        email: "a@acme.com",
        password: "Secret123!",
        firstName: "Ana",
        lastName: "López",
      },
      planCode: "operacion_esencial",
      declaredFleetBand: "11_30",
    });

    expect(body.admin.first_name).toBe("Ana");
    expect(body.plan_code).toBe("operacion_esencial");
    expect(body.declared_fleet_band).toBe("11_30");
  });

  it("toApiUpdatePlatformTenantStatus maps typed suspend fields", () => {
    expect(
      toApiUpdatePlatformTenantStatus({
        status: "suspended",
        reasonCode: "past_due_policy",
        reasonDetail: "  mora  ",
      }),
    ).toEqual({
      status: "suspended",
      reason_code: "past_due_policy",
      reason_detail: "mora",
    });
    expect(
      toApiUpdatePlatformTenantStatus({
        status: "active",
        reason: "Pago recibido",
      }),
    ).toEqual({
      status: "active",
      reason: "Pago recibido",
    });
  });

  it("mapPlatformAuditLogItem maps snake_case audit entry", () => {
    const item = mapPlatformAuditLogItem({
      id: "a1",
      platform_user_id: "u1",
      platform_user_email: "ops@boeltech.com",
      action: "tenant_status_changed",
      target_tenant_id: "t1",
      target_tenant_subdomain: "acme",
      target_tenant_name: "Acme Transportes",
      target_type: "tenant",
      target_id: "t1",
      metadata: { previous_status: "active", status: "suspended" },
      created_at: "2026-07-04T18:00:00.000Z",
    });

    expect(item.platformUserEmail).toBe("ops@boeltech.com");
    expect(item.targetTenantId).toBe("t1");
    expect(item.targetTenantSubdomain).toBe("acme");
    expect(item.targetTenantName).toBe("Acme Transportes");
    expect(item.metadata.status).toBe("suspended");
  });

  it("mapPlatformPlanChangePreview maps estimate_available false", () => {
    const preview = mapPlatformPlanChangePreview({
      current: {
        plan_code: "operacion_esencial",
        name: "Esencial",
        max_users: 3,
        max_branches: 1,
        history_months: 6,
      },
      target: {
        plan_code: "operacion_crecimiento",
        name: "Crecimiento",
        max_users: 10,
        max_branches: 3,
        history_months: 12,
      },
      modules_gained: [],
      modules_lost: [],
      capacity_delta: {
        max_users: { from: 3, to: 10, delta: 7 },
        max_branches: { from: 1, to: 3, delta: 2 },
        history_months: { from: 6, to: 12, delta: 6 },
        included_stamps: { from: 0, to: 0, delta: 0 },
        stamps_per_motriz: { from: 30, to: 30, delta: 0 },
      },
      price_estimate: {
        currency: "MXN",
        estimated_monthly_cents: null,
        estimate_available: false,
      },
      effective_at: "2026-10-27T12:00:00.000Z",
      warnings: ["PLAN_UNCHANGED"],
    });
    expect(preview.priceEstimate.estimateAvailable).toBe(false);
    expect(preview.capacityDelta.maxUsers.delta).toBe(7);
    expect(preview.warnings).toEqual(["PLAN_UNCHANGED"]);
  });

  it("mapPlatformSubscriptionUpsertPreview maps revoke list (S8b)", () => {
    const preview = mapPlatformSubscriptionUpsertPreview({
      current_status: "active",
      target_status: "paused",
      current_plan_code: "operacion_micro",
      target_plan_code: "operacion_micro",
      loses_operational_motriz: true,
      modules_to_revoke: [
        {
          module_code: "gps_tracking",
          module_name: "Seguimiento GPS móvil",
        },
      ],
      warnings: ["ADDONS_WILL_BE_REVOKED", "PERIOD_IN_PROGRESS_BILLED_FULL"],
      effective_at: "2026-11-13T18:00:00.000Z",
    });
    expect(preview.losesOperationalMotriz).toBe(true);
    expect(preview.modulesToRevoke).toEqual([
      { moduleCode: "gps_tracking", moduleName: "Seguimiento GPS móvil" },
    ]);
    expect(preview.warnings).toContain("PERIOD_IN_PROGRESS_BILLED_FULL");
  });

  it("mapPlatformEntitlementMutationPreview maps modules gained", () => {
    const preview = mapPlatformEntitlementMutationPreview({
      current: {
        module_code: "liquidaciones",
        status: "inactive",
        effective_module_codes: [],
      },
      target: {
        module_code: "liquidaciones",
        action: "activate",
        status: "active",
        effective_module_codes: ["liquidaciones"],
      },
      modules_gained: ["liquidaciones"],
      modules_lost: [],
      capacity_delta: {},
      price_estimate: {
        currency: "MXN",
        estimated_monthly_cents: null,
        estimate_available: false,
      },
      effective_at: "2026-10-27T12:00:00.000Z",
      warnings: [],
    });
    expect(preview.modulesGained).toEqual(["liquidaciones"]);
    expect(preview.target.action).toBe("activate");
  });

  it("mapPlatformAuditLogItem null-safes missing tenant display fields", () => {
    const item = mapPlatformAuditLogItem({
      id: "a2",
      platform_user_id: null,
      platform_user_email: null,
      action: "saas_invoice_paid",
      target_tenant_id: "t2",
      target_type: "tenant",
      target_id: "t2",
      metadata: {},
      created_at: "2026-07-04T18:00:00.000Z",
    });

    expect(item.targetTenantSubdomain).toBeNull();
    expect(item.targetTenantName).toBeNull();
  });

  it("mapPlatformTenantStampUsage maps stamp usage fields", () => {
    const usage = mapPlatformTenantStampUsage({
      tenant_id: "t1",
      plan_code: "operacion_esencial",
      period_key: "2026-07",
      current_period_start: "2026-07-01T00:00:00.000Z",
      current_period_end: "2026-07-31T23:59:59.999Z",
      included_stamps: 120,
      stamps_used: 40,
      overage_stamps: 0,
      overage_price_cents: 600,
      overage_total_cents: 0,
      quota_policy: "soft_cap",
      history: [],
    } satisfies ApiBillingUsage);

    expect(usage.includedStamps).toBe(120);
    expect(usage.stampsUsed).toBe(40);
  });

  it("mapPlatformTenantSubscription exposes SoT v5 motriz + ADR-0095 capacity", () => {
    const sub = mapPlatformTenantSubscription({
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
      pending_capacity_band_code: null,
      limits: {
        max_users: 10,
        max_branches: 3,
        history_months: 12,
      },
      capacity: {
        band_code: "operacion_pequena",
        pending_band_code: null,
        users: {
          granted: 10,
          usage: 4,
          limit_reached: false,
          over_quota: false,
          over_quota_count: 0,
          status: "within_limit",
        },
        branches: {
          granted: 3,
          usage: 1,
          limit_reached: false,
          over_quota: false,
          over_quota_count: 0,
          status: "within_limit",
        },
        history_months: { granted: 12 },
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
    expect(sub.capacityBandCode).toBe("operacion_pequena");
    expect(sub.pendingCapacityBandCode).toBeNull();
    expect(sub.capacity.users.status).toBe("within_limit");
    expect(sub.capacity.users.granted).toBe(10);
  });

  it("mapPlatformTenantEntitlements delegates to billing mapper", () => {
    const entitlements = mapPlatformTenantEntitlements({
      direct_entitlements: [],
      effective_module_codes: ["fuel_management"],
      profitability_level: "L2",
      catalog: [],
      commercial_summary: {
        plan_monthly_price_cents: 149900,
        modules_total_cents: 0,
        overage_total_cents: 0,
        subtotal_cents: 149900,
        iva_cents: 23984,
        estimated_total_cents: 173884,
        currency: "MXN",
        period_key: "2026-07",
        billing_cycle: "monthly",
      },
    });

    expect(entitlements.profitabilityLevel).toBe("L2");
    expect(entitlements.effectiveModuleCodes).toEqual(["fuel_management"]);
    expect(entitlements.commercialSummary.planMonthlyPriceCents).toBe(149900);
  });

  it("mapPlatformModuleCatalogItem maps catalog row", () => {
    const item = mapPlatformModuleCatalogItem({
      code: "pack_costo_vehicular",
      name: "Pack costo vehicular",
      kind: "pack",
      price_ea_cents: null,
      price_ga_cents: 150000,
      member_codes: ["fuel_management", "maintenance"],
      active_tenant_count: 3,
    });

    expect(item.memberCodes).toHaveLength(2);
    expect(item.priceGaCents).toBe(150000);
    expect(item.activeTenantCount).toBe(3);
  });

  it("mapPlatformModuleCatalogItem defaults activeTenantCount to 0", () => {
    const item = mapPlatformModuleCatalogItem({
      code: "gps_tracking",
      name: "Seguimiento GPS",
      kind: "module",
      price_ea_cents: null,
      price_ga_cents: 9900,
      member_codes: [],
    });

    expect(item.activeTenantCount).toBe(0);
  });

  it("mapPlatformSaasArRow maps cartera fields", () => {
    const row = mapPlatformSaasArRow({
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "open",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 400,
      stamps_overage: 20,
      subtotal_cents: 167700,
      tax_cents: 26832,
      total_cents: 194532,
      amount_due_cents: 194532,
      amount_paid_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: null,
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 3,
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-01T16:00:00.000Z",
      tenant_name: "Demo SA",
      subdomain: "demo",
      subscription_status: "past_due",
    });

    expect(row.tenantName).toBe("Demo SA");
    expect(row.daysOverdue).toBe(3);
    expect(row.totalCents).toBe(194532);
    expect(row.origin).toBe("manual");
  });

  it("mapPlatformSaasArRow maps auto_period_issue origin", () => {
    const row = mapPlatformSaasArRow({
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "open",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 400,
      stamps_overage: 20,
      subtotal_cents: 167700,
      tax_cents: 26832,
      total_cents: 194532,
      amount_due_cents: 194532,
      amount_paid_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: null,
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 0,
      origin: "auto_period_issue",
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-01T16:00:00.000Z",
      tenant_name: "Demo SA",
      subdomain: "demo",
      subscription_status: "active",
    });

    expect(row.origin).toBe("auto_period_issue");
  });

  it("mapPlatformSaasInvoice maps last_payment allowlist", () => {
    const invoice = mapPlatformSaasInvoice({
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "paid",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 400,
      stamps_overage: 20,
      subtotal_cents: 167700,
      tax_cents: 26832,
      total_cents: 194532,
      amount_due_cents: 0,
      amount_paid_cents: 194532,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: "2026-08-20T18:00:00.000Z",
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 0,
      last_payment: {
        paid_at: "2026-08-20T18:00:00.000Z",
        method: "stripe",
      },
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-20T18:00:00.000Z",
    });

    expect(invoice.lastPayment).toEqual({
      paidAt: "2026-08-20T18:00:00.000Z",
      method: "stripe",
    });
    expect(Object.keys(invoice.lastPayment!)).toEqual(["paidAt", "method"]);
  });

  it("mapPlatformSaasInvoice maps missing or null last_payment to null", () => {
    const raw = {
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "paid",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 400,
      stamps_overage: 20,
      subtotal_cents: 0,
      tax_cents: 0,
      total_cents: 0,
      amount_due_cents: 0,
      amount_paid_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: "2026-08-20T18:00:00.000Z",
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 0,
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-20T18:00:00.000Z",
    };

    expect(mapPlatformSaasInvoice(raw).lastPayment).toBeNull();
    expect(
      mapPlatformSaasInvoice({ ...raw, last_payment: null }).lastPayment,
    ).toBeNull();
  });

  it("mapPlatformSaasInvoice maps cfdi status_view like Cobranza", () => {
    const raw = {
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "open",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 0,
      stamps_overage: 0,
      subtotal_cents: 190000,
      tax_cents: 30400,
      total_cents: 220400,
      amount_due_cents: 220400,
      amount_paid_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: null,
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 0,
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-20T18:00:00.000Z",
    };

    expect(mapPlatformSaasInvoice(raw).cfdi).toBeNull();
    expect(
      mapPlatformSaasInvoice({
        ...raw,
        cfdi: {
          status_view: "credit_open",
          no_invoice_reason: null,
          series: "TLX",
          folio: 12,
          uuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          payment_method_sat: "PPD",
          note: null,
          documents: [],
        },
      }).cfdi?.statusView,
    ).toBe("credit_open");
  });

  it("F8: mapPlatformSaasInvoice maps console collection extras and reversals", () => {
    const invoice = mapPlatformSaasInvoice({
      id: "inv-1",
      tenant_id: "t1",
      subscription_id: "sub-1",
      period_key: "2026-07",
      period_start: "2026-07-01T06:00:00.000Z",
      period_end: "2026-08-01T06:00:00.000Z",
      status: "open",
      currency: "MXN",
      plan_code: "operacion_crecimiento",
      stamps_included: 380,
      stamps_used: 0,
      stamps_overage: 0,
      subtotal_cents: 0,
      tax_cents: 0,
      total_cents: 0,
      amount_due_cents: 0,
      amount_paid_cents: 0,
      issued_at: "2026-08-01T16:00:00.000Z",
      due_date: "2026-08-15T16:00:00.000Z",
      paid_at: null,
      voided_at: null,
      void_reason: null,
      notes: null,
      days_overdue: 0,
      created_at: "2026-08-01T16:00:00.000Z",
      updated_at: "2026-08-20T18:00:00.000Z",
      collection: {
        card_rail_enabled: true,
        state: "new_card",
        failure_reason_key: "stolen_card",
        notice_action: "request_new_card",
        last_notice_at: "2026-12-01T16:42:00.000Z",
      },
      reversals: [
        {
          kind: "dispute",
          amount_cents: 1000,
          at: "2026-12-12T18:00:00.000Z",
          closed_at: null,
          status: "open",
          duplicate: false,
          reason: "fraudulent",
          evidence_due_at: "2026-12-20T00:00:00.000Z",
        },
      ],
    });
    expect(invoice.collection).toMatchObject({
      state: "new_card",
      failureReasonKey: "stolen_card",
      noticeAction: "request_new_card",
      lastNoticeAt: "2026-12-01T16:42:00.000Z",
    });
    expect(invoice.reversals?.[0]).toMatchObject({
      kind: "dispute",
      status: "open",
      reason: "fraudulent",
    });
  });

  it("mapPlatformCloseRun maps snake_case close-run payload", () => {
    const mapped = mapPlatformCloseRun({
      period_key: "2026-07",
      run: {
        ran: true,
        ran_at: "2026-08-01T06:05:00.000Z",
        issued_count: 12,
        considered_count: 14,
        errors_count: 1,
      },
      counts: { actionable: 2, policy: 4 },
      items: [
        {
          tenant_id: "t-void",
          tenant_name: "Demo Void",
          subdomain: "voidco",
          skip_reason: "CUT_NO_FLEET",
          skip_group: "actionable",
          subscription_status: "active",
          cut_status: "skipped_no_band",
          estimated_total_cents: 174000,
          has_frozen_amount: true,
          can_issue_override: true,
          existing_void_invoice_id: "inv-void",
          non_void_invoice_id: null,
        },
      ],
    });

    expect(mapped.periodKey).toBe("2026-07");
    expect(mapped.run.ran).toBe(true);
    expect(mapped.run.ranAt).toBe("2026-08-01T06:05:00.000Z");
    expect(mapped.run.issuedCount).toBe(12);
    expect(mapped.counts.actionable).toBe(2);
    expect(mapped.items[0]?.skipReason).toBe("CUT_NO_FLEET");
    expect(mapped.items[0]?.cutStatus).toBe("skipped_no_band");
    expect(mapped.items[0]?.canIssueOverride).toBe(true);
    expect(mapped.items[0]?.hasFrozenAmount).toBe(true);
    expect(mapped.items[0]?.existingVoidInvoiceId).toBe("inv-void");
  });

  it("mapPlatformChargeRun maps snake_case charge-run payload", () => {
    const mapped = mapPlatformChargeRun({
      run: {
        ran: true,
        id: "run-1",
        ran_at: "2026-09-23T12:05:00.000Z",
        trigger: "job_tick",
        considered: 12,
        charged: 8,
        errors: 0,
      },
      counts: {
        charged: 8,
        no_payment_method: 2,
        failed: 1,
        requires_action: 1,
        processing: 0,
        skipped_other: 0,
      },
      items: [
        {
          tenant_id: "t1",
          tenant_name: "Demo SA",
          subdomain: "demo",
          saas_invoice_id: "inv-1",
          period_key: "2026-08",
          outcome: "failed",
          skip_reason: null,
          failure_code: "card_declined",
          gateway_payment_id: "pi_1",
          created_at: "2026-09-23T12:05:00.000Z",
        },
      ],
      latest_attempts: [
        {
          saas_invoice_id: "inv-1",
          outcome: "failed",
          skip_reason: null,
          failure_code: "card_declined",
          created_at: "2026-09-23T12:05:00.000Z",
        },
      ],
    });

    expect(mapped.run.ran).toBe(true);
    expect(mapped.run.id).toBe("run-1");
    expect(mapped.run.ranAt).toBe("2026-09-23T12:05:00.000Z");
    expect(mapped.run.trigger).toBe("job_tick");
    expect(mapped.counts.noPaymentMethod).toBe(2);
    expect(mapped.counts.requiresAction).toBe(1);
    expect(mapped.items[0]?.saasInvoiceId).toBe("inv-1");
    expect(mapped.items[0]?.failureCode).toBe("card_declined");
    expect(mapped.latestAttempts[0]?.outcome).toBe("failed");
  });

  it("mapPlatformChargeRun defaults an empty run", () => {
    const mapped = mapPlatformChargeRun({
      run: { ran: false },
      counts: {},
      items: [],
      latest_attempts: [],
    });

    expect(mapped.run.ran).toBe(false);
    expect(mapped.run.id).toBeNull();
    expect(mapped.counts.charged).toBe(0);
    expect(mapped.items).toEqual([]);
    expect(mapped.latestAttempts).toEqual([]);
  });

  it("mapPlatformReconciliationPreview maps totals", () => {
    const raw = {
      tenant_id: "t1",
      tenant_name: "Demo",
      subdomain: "demo",
      period_key: "2026-07",
      plan_code: "operacion_crecimiento",
      plan_name: "Operación Crecimiento",
      monthly_price_cents: 149900,
      billing_cycle: "monthly",
      status: "active",
      included_stamps: 380,
      stamps_used: 10,
      overage_stamps: 0,
      overage_price_cents: 400,
      overage_total_cents: 0,
      active_modules: [],
      modules_total_cents: 0,
      subtotal_cents: 149900,
      iva_cents: 23984,
      total_cents: 173884,
    };
    const preview = mapPlatformReconciliationPreview(raw);

    // Api anterior o corte estimado: sin motrices.
    expect(preview.qFact).toBeNull();
    expect(mapPlatformReconciliationPreview({ ...raw, q_fact: null }).qFact).toBeNull();
    expect(mapPlatformReconciliationPreview({ ...raw, q_fact: 10 }).qFact).toBe(10);
    expect(preview.periodKey).toBe("2026-07");
    expect(preview.totalCents).toBe(173884);
  });
});
