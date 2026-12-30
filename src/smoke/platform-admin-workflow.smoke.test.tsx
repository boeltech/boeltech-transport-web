/**
 * Smoke ADR-0062 — consola Ops (Hoy → Empresas → Hub).
 * Hoy: GET /platform/today (pedido consola-hoy-y-cobranza F1).
 * Mock de API; no requiere backend ni Playwright.
 *
 * Cutover sin flag: única UI `.platform-ops` (opsCopy).
 * SoT v5: Hub → Suscripción con cargo Q×P motriz.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BillingCapacity } from "@features/billing";
import type {
  PlatformBillingPlan,
  PlatformMetrics,
  PlatformPulse,
  PlatformTenantDetail,
  PlatformTenantListItem,
  PlatformTenantStampUsage,
  PlatformTenantSubscription,
  PlatformUserJSON,
} from "@features/platform/domain/entities";
import { PlatformDashboardPage } from "@features/platform/presentation/pages/PlatformDashboardPage";
import { PlatformTenantsListPage } from "@features/platform/presentation/pages/PlatformTenantsListPage";
import { PlatformTenantDetailPage } from "@features/platform/presentation/pages/PlatformTenantDetailPage";
import { PlatformAccountDetailPage } from "@features/platform/presentation/pages/PlatformAccountDetailPage";
import { opsFichasCopy } from "@features/platform/presentation/ops/opsFichasCopy";
import { PlatformAuthProvider } from "@features/platform/presentation/providers/PlatformAuthProvider";
import {
  markPlatformFreshLoginSession,
  platformTokenStorage,
} from "@features/platform/infrastructure/platformTokenStorage";
import { platformCopy } from "@features/platform/presentation/copy/platformCopy";
import { opsCopy } from "@features/platform/presentation/ops/opsCopy";
import { opsTodayCopy } from "@features/platform/presentation/ops/opsTodayCopy";
import type { PlatformToday } from "@features/platform/domain/today";
import { formatBillingPriceCents } from "@features/platform/presentation/utils/platformBillingFormatters";
import { emptyPlatformTenantHealth } from "@features/platform/infrastructure/mappers";
import { getLifecycleStageLabel } from "@features/platform/presentation/config/platformLifecycleConfig";

const TENANT_ID = "tenant-smoke-1";

/** Piloto SoT v5: 14 × $319.00 = $4,466.00 */
const MOTRIZ_Q = 14;
const MOTRIZ_P_CENTS = 31900;
const MOTRIZ_CARGO_CENTS = MOTRIZ_Q * MOTRIZ_P_CENTS; // 446600
const MODULES_CENTS = 5900;
const SUBTOTAL_CENTS = MOTRIZ_CARGO_CENTS + MODULES_CENTS; // 452500
const IVA_CENTS = Math.round(SUBTOTAL_CENTS * 0.16); // 72400
const ESTIMATED_TOTAL_CENTS = SUBTOTAL_CENTS + IVA_CENTS; // 524900

const mockGetMetrics = vi.fn();
const mockGetPulse = vi.fn();
const mockGetToday = vi.fn();
const mockListTenants = vi.fn();
const mockGetTenantById = vi.fn();
const mockUpdateTenantStatus = vi.fn();
const mockListPlans = vi.fn();
const mockGetTenantEntitlements = vi.fn();
const mockGetTenantSubscription = vi.fn();
const mockGetTenantStampUsage = vi.fn();
const mockListTenantSaasInvoices = vi.fn();
const mockListAuditLog = vi.fn();
const mockListAccounts = vi.fn();
const mockGetAccountCounts = vi.fn();
const mockGetAccount = vi.fn();

// PLT-0001 F2/F3: /platform/tenants muestra la lista de Cuentas; la fila abre la ficha de cuenta.
vi.mock("@features/platform/infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: {
    listAccounts: (...args: unknown[]) => mockListAccounts(...args),
    getCounts: (...args: unknown[]) => mockGetAccountCounts(...args),
    getAccount: (...args: unknown[]) => mockGetAccount(...args),
    getContacts: vi.fn().mockResolvedValue({ contacts: [], access: [] }),
  },
}));

function createAccountDetailFor(tenant: Parameters<typeof createAccountFor>[0]) {
  const base = createAccountFor(tenant);
  return {
    ...base,
    kpis: {
      health: { score: 72, subscriptionId: tenant.id, productCode: "tlamx" },
      balanceBySubscription: [
        { subscriptionId: tenant.id, productCode: "tlamx", openCents: 0, overdueCents: 0 },
      ],
      subscriptions: { total: 1, byStage: { [tenant.lifecycleStage]: 1 } },
      nextEvent: null,
    },
    requiresAction: [],
    recentActivity: [],
  };
}

function createAccountFor(tenant: {
  id: string;
  name: string;
  subdomain: string;
  status: string;
  lifecycleStage: string;
  subscriptionStatus: string | null;
  planCode: string | null;
  planName: string | null;
}) {
  return {
    id: `acc-${tenant.id}`,
    displayName: tenant.name,
    legalName: null,
    rfc: null,
    stage: tenant.lifecycleStage,
    stageNote: {
      subscriptionId: tenant.id,
      productCode: "tlamx",
      stage: tenant.lifecycleStage,
      reasonCode: "active",
      trialEndsAt: null,
    },
    secondaryIndicator: null,
    requiresAttention: false,
    attentionReasons: [],
    subscriptions: [
      {
        id: tenant.id,
        productCode: "tlamx",
        tenantName: tenant.name,
        subdomain: tenant.subdomain,
        stage: tenant.lifecycleStage,
        accessStatus: tenant.status,
        subscriptionStatus: tenant.subscriptionStatus,
        planCode: tenant.planCode,
        planName: tenant.planName,
        addonCodes: ["gps_tracking"],
        addons: [{ code: "gps_tracking", units: 14 }],
        healthScore: 72,
        trialEndsAt: null,
        currentPeriodEnd: "2026-12-01T06:00:00.000Z",
        adminActivationStatus: "activated",
        adminActivationExpiresAt: null,
        quota: null,
      },
    ],
    balance: {
      currency: "MXN",
      openCents: 0,
      overdueCents: 0,
      maxDaysOverdue: 0,
      nextDueAt: null,
      lastAutoChargeStatus: null,
    },
    lastActivity: null,
    suggestedAction: { code: "open_account", subscriptionId: null },
    createdAt: "2026-06-01T10:00:00.000Z",
  };
}

vi.mock("@features/platform/infrastructure/platformTodayApi", () => ({
  platformTodayApi: {
    getToday: (...args: unknown[]) => mockGetToday(...args),
  },
}));

vi.mock("@features/platform/infrastructure/platformApi", () => ({
  platformApi: {
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    getProfile: vi.fn(async () => ({
      id: "user-platform-smoke",
      email: "platform@boeltech.com",
      firstName: "Platform",
      lastName: "Owner",
      platformRole: "platform_owner",
      scope: "platform",
      mfaEnabled: true,
      mfaEnabledAt: "2026-01-01T00:00:00.000Z",
    })),
    getMetrics: (...args: unknown[]) => mockGetMetrics(...args),
    getPulse: (...args: unknown[]) => mockGetPulse(...args),
    listPlans: (...args: unknown[]) => mockListPlans(...args),
    listTenants: (...args: unknown[]) => mockListTenants(...args),
    getTenantById: (...args: unknown[]) => mockGetTenantById(...args),
    createTenant: vi.fn(),
    updateTenantStatus: (...args: unknown[]) => mockUpdateTenantStatus(...args),
    getTenantEntitlements: (...args: unknown[]) =>
      mockGetTenantEntitlements(...args),
    getTenantSubscription: (...args: unknown[]) =>
      mockGetTenantSubscription(...args),
    getTenantStampUsage: (...args: unknown[]) =>
      mockGetTenantStampUsage(...args),
    listTenantSaasInvoices: (...args: unknown[]) =>
      mockListTenantSaasInvoices(...args),
    listAuditLog: (...args: unknown[]) => mockListAuditLog(...args),
    listModules: vi.fn().mockResolvedValue([
      {
        code: "gps_tracking",
        name: "Seguimiento GPS",
        kind: "addon",
        priceEaCents: null,
        priceGaCents: 5900,
        memberCodes: [],
        activeTenantCount: 0,
      },
    ]),
    previewTenantSubscription: vi.fn().mockResolvedValue({
      currentStatus: "active",
      targetStatus: "active",
      currentPlanCode: "operacion_pequena",
      targetPlanCode: "operacion_pequena",
      losesOperationalMotriz: false,
      modulesToRevoke: [],
      warnings: [],
      effectiveAt: "2026-11-13T18:00:00.000Z",
    }),
  },
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

const PLATFORM_USER: PlatformUserJSON = {
  id: "user-platform-smoke",
  email: "platform@boeltech.com",
  firstName: "Platform",
  lastName: "Owner",
  platformRole: "platform_owner",
  scope: "platform",
  mfaEnabled: true,
  mfaEnabledAt: "2026-01-01T00:00:00.000Z",
};

const MOTRIZ_PLAN: PlatformBillingPlan = {
  code: "operacion_pequena",
  name: "Operación Pequeña",
  maxUsers: 10,
  maxBranches: 3,
  historyMonths: 12,
  isActive: true,
  monthlyPriceCents: 0,
  annualPriceCents: null,
  includedStamps: 420,
  overagePriceCents: 500,
  quotaPolicy: "soft_cap",
  features: {},
  pricePerMotrizCents: MOTRIZ_P_CENTS,
  stampsPerMotriz: 30,
  bandQMin: 6,
  bandQMax: 30,
};

const CRECIMIENTO_PLAN: PlatformBillingPlan = {
  code: "operacion_crecimiento",
  name: "Operación Crecimiento",
  maxUsers: 25,
  maxBranches: 8,
  historyMonths: 24,
  isActive: true,
  monthlyPriceCents: 0,
  annualPriceCents: null,
  includedStamps: 900,
  overagePriceCents: 500,
  quotaPolicy: "soft_cap",
  features: {},
  pricePerMotrizCents: 28900,
  stampsPerMotriz: 30,
  bandQMin: 31,
  bandQMax: 80,
};

function withinCapacity(
  overrides: Partial<BillingCapacity> = {},
): BillingCapacity {
  return {
    bandCode: "operacion_pequena",
    pendingBandCode: null,
    users: {
      granted: 5,
      usage: 8,
      limitReached: true,
      overQuota: true,
      overQuotaCount: 3,
      status: "over_limit",
    },
    branches: {
      granted: 3,
      usage: 1,
      limitReached: false,
      overQuota: false,
      overQuotaCount: 0,
      status: "within_limit",
    },
    historyMonths: { granted: 12 },
    ...overrides,
  };
}

function createMotrizSubscription(
  overrides: Partial<PlatformTenantSubscription> = {},
): PlatformTenantSubscription {
  return {
    planCode: "operacion_pequena",
    planName: "Operación Pequeña",
    status: "active",
    billingCycle: "monthly",
    monthlyPriceCents: 0,
    includedStamps: 420,
    stampsUsedThisPeriod: 12,
    quotaPolicy: "soft_cap",
    currentPeriodStart: "2026-07-01T06:00:00.000Z",
    currentPeriodEnd: "2026-08-01T06:00:00.000Z",
    trialEndsAt: null,
    notes: null,
    limits: {
      maxUsers: 5,
      maxBranches: 3,
      historyMonths: 12,
    },
    capacityBandCode: "operacion_pequena",
    pendingCapacityBandCode: null,
    capacity: withinCapacity(),
    profitabilityLevel: "L1",
    pricePerMotrizCents: MOTRIZ_P_CENTS,
    stampsPerMotriz: 30,
    bandQMin: 6,
    bandQMax: 30,
    overagePriceCents: 500,
    qFact: MOTRIZ_Q,
    ...overrides,
  };
}

function createStampUsage(): PlatformTenantStampUsage {
  return {
    tenantId: TENANT_ID,
    planCode: "operacion_pequena",
    periodKey: "2026-07",
    includedStamps: 420,
    stampsUsed: 12,
    overageStamps: 0,
    overageTotalCents: 0,
    quotaPolicy: "soft_cap",
    prepaidRemaining: 0,
    prepaidConsumed: 0,
  };
}

function createActiveTenant(): PlatformTenantDetail {
  return {
    id: TENANT_ID,
    name: "Transporte Demo",
    subdomain: "demo-transporte",
    status: "active",
    subscriptionStatus: "active",
    planCode: "operacion_pequena",
    planName: "Operación Pequeña",
    declaredFleetBand: null,
    declaredFleetUnits: null,
    userCount: 8,
    branchCount: 1,
    tripCount: 12,
    createdAt: "2026-06-01T10:00:00.000Z",
    suspendedAt: null,
    healthScore: 72,
    lifecycleStage: "active",
    healthAsOf: "2026-09-21T12:00:00.000Z",
    activeModuleCount: 1,
    activeModuleCodes: ["gps_tracking"],
    usage: { userCount: 8, branchCount: 1, tripCount: 12 },
    adminActivation: {
      status: "activated",
      email: "admin@demo.mx",
      expiresAt: null,
      lastSentAt: "2026-06-01T10:00:00.000Z",
      lastSendError: null,
      sendAttempts: 1,
      firstName: null,
      lastName: null,
      usedAt: null,
    },
    health: {
      score: 72,
      asOf: "2026-09-21T12:00:00.000Z",
      signals: {
        fiscal: 80,
        payment: 75,
        adoption: 60,
        fleet: 70,
        engagement: 65,
      },
      weights: emptyPlatformTenantHealth().weights,
    },
  };
}

function createMetrics(): PlatformMetrics {
  return {
    totalTenants: 4,
    activeTenants: 3,
    suspendedTenants: 1,
    tenantsByPlan: {
      operacion_pequena: 2,
      operacion_crecimiento: 1,
    },
    totalUsers: 18,
    tenantsCreatedLast30Days: 1,
  };
}

function createPulse(): PlatformPulse {
  return {
    generatedAt: "2026-09-21T12:00:00.000Z",
    healthAsOf: "2026-09-21T11:55:00.000Z",
    kpis: {
      mrrCents: 1_250_000,
      currency: "MXN",
      cxcOverdueCents: 50_000,
      tenantsAtRisk: 1,
      trialsActive: 2,
      stampsIssuedMtd: 40,
      motricesAdministered: 14,
      nrrPct: null,
      trialToPaidPct30d: null,
    },
    attentionQueue: [
      {
        tenantId: TENANT_ID,
        name: "Transporte Demo",
        subdomain: "demo-transporte",
        lifecycleStage: "at_risk",
        healthScore: 32,
        reasonCodes: ["health_below_threshold", "cxc_overdue"],
        cxcOverdueCents: 50_000,
        subscriptionStatus: "past_due",
        accessStatus: "active",
      },
    ],
  };
}

function createToday(): PlatformToday {
  return {
    generatedAt: "2026-09-21T12:00:00.000Z",
    healthAsOf: "2026-09-21T11:55:00.000Z",
    kpis: {
      mrr: { cents: 1_250_000, prevPeriod: null, byProduct: [{ productCode: "tlamx", cents: 1_250_000 }] },
      accounts: { total: 3, active: 2, trialing: 1, suspended: 0, byProduct: [{ productCode: "tlamx", count: 3 }] },
      overdue: { cents: 50_000, accounts: 1, oldestDays: 12, byProduct: [{ productCode: "tlamx", cents: 50_000 }] },
      collected: { periodKey: "2026-09", cents: 0, expectedCents: 0, byProduct: [] },
    },
    queues: [
      {
        id: "overdue",
        tone: "danger",
        items: [
          {
            account: { id: "account-smoke-1", name: "Transporte Demo" },
            tenantId: TENANT_ID,
            productCode: "tlamx",
            productCodes: ["tlamx"],
            amountCents: 50_000,
            facts: { invoiceIds: ["inv-1"], periodKeys: ["2026-08"], invoiceCount: 1, daysOverdue: 12, accessSuspendedAt: null },
            action: "register_payment",
          },
        ],
      },
      { id: "trial_ending", tone: "warn", items: [] },
    ],
    upcoming: [],
    byProduct: [{ productCode: "tlamx", accounts: 3, mrrCents: 1_250_000, atRisk: 1 }],
  };
}

function seedPlatformSession() {
  localStorage.clear();
  sessionStorage.clear();
  platformTokenStorage.setToken("smoke-platform-token");
  platformTokenStorage.setRefreshToken("smoke-platform-refresh");
  platformTokenStorage.setUser(PLATFORM_USER);
  markPlatformFreshLoginSession();
}

function renderPlatform(ui: ReactNode, initialEntry = "/platform") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <div className="platform-ops" data-ops-shell="true">
          <PlatformAuthProvider>{ui}</PlatformAuthProvider>
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("smoke platform admin workflow (Ops)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedPlatformSession();

    mockListPlans.mockResolvedValue([MOTRIZ_PLAN, CRECIMIENTO_PLAN]);
    mockGetMetrics.mockResolvedValue(createMetrics());
    mockGetPulse.mockResolvedValue(createPulse());
    mockGetToday.mockResolvedValue(createToday());
    mockListAuditLog.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    mockGetTenantSubscription.mockResolvedValue(createMotrizSubscription());
    mockGetTenantStampUsage.mockResolvedValue(createStampUsage());
    mockListTenantSaasInvoices.mockResolvedValue([]);

    mockGetTenantEntitlements.mockResolvedValue({
      directEntitlements: [
        {
          moduleCode: "gps_tracking",
          moduleName: "Rastreo GPS en tiempo real",
          kind: "addon",
          status: "active",
          activatedAt: "2026-07-01T12:00:00.000Z",
          priceLockedCents: MODULES_CENTS,
          priceTier: "ea",
          memberCodes: [],
        },
      ],
      effectiveModuleCodes: ["gps_tracking"],
      profitabilityLevel: "L1",
      catalog: [],
  availableModules: [],
      commercialSummary: {
        planMonthlyPriceCents: MOTRIZ_CARGO_CENTS,
        modulesTotalCents: MODULES_CENTS,
        overageTotalCents: 0,
        subtotalCents: SUBTOTAL_CENTS,
        ivaCents: IVA_CENTS,
        estimatedTotalCents: ESTIMATED_TOTAL_CENTS,
        currency: "MXN",
        periodKey: "2026-07",
        billingCycle: "monthly",
      },
    });
  });

  it("renders Hoy KPIs and action queues from /platform/today", async () => {
    renderPlatform(<PlatformDashboardPage />);

    expect(await screen.findByTestId("platform-hoy-page")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: opsTodayCopy.title }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetToday).toHaveBeenCalled();
    });

    expect(screen.getByTestId("ops-kpi-strip")).toBeInTheDocument();
    expect(
      document.querySelector('[data-ops-kpi-cell="overdue"]'),
    ).toHaveTextContent(opsTodayCopy.kpi.overdue.label);
    const queue = await screen.findByTestId("ops-today-queue-overdue");
    expect(within(queue).getByText("Transporte Demo")).toBeInTheDocument();
    expect(
      within(queue).getByText("Cobro de agosto 2026 vencido hace 12 días"),
    ).toBeInTheDocument();
    expect(
      within(queue).getByRole("button", { name: opsTodayCopy.actions.register_payment }),
    ).toBeInTheDocument();
    expect(within(queue).queryByRole("button", { name: /suspender/i })).toBeNull();
    expect(screen.getByTestId("ops-today-empty-queues")).toHaveTextContent(
      opsTodayCopy.queues.trial_ending,
    );
  });

  it("lists accounts with lifecycle stage in Ops table", async () => {
    const tenant = createActiveTenant();
    mockListAccounts.mockResolvedValue({
      data: [createAccountFor(tenant)],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    mockGetAccountCounts.mockResolvedValue({
      all: 1,
      requires_attention: 0,
      trialing: 0,
      overdue_balance: 0,
      suspended: 0,
    });

    renderPlatform(<PlatformTenantsListPage />, "/platform/tenants");

    expect(
      await screen.findByTestId("platform-ops-tenants"),
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText("Transporte Demo")).length,
    ).toBeGreaterThan(0);
    // Artboard Cuentas (alcance Todos): meta «RFC · cliente desde …» (V4 F-3).
    expect(screen.getAllByText(/cliente desde/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(getLifecycleStageLabel("active")).length,
    ).toBeGreaterThan(0);
  });

  it("Cuentas → ficha de cuenta → ficha de suscripción: motriz Q×P y suspender con confirmación", async () => {
    const user = userEvent.setup();
    let tenantState = createActiveTenant();

    mockListTenants.mockImplementation(async () => ({
      data: [tenantState as PlatformTenantListItem],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }));
    mockListAccounts.mockImplementation(async () => ({
      data: [createAccountFor(tenantState)],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }));
    mockGetAccountCounts.mockResolvedValue({
      all: 1,
      requires_attention: 0,
      trialing: 0,
      overdue_balance: 0,
      suspended: 0,
      allProducts: 1,
    });
    mockGetAccount.mockImplementation(async () => createAccountDetailFor(tenantState));

    mockGetTenantById.mockImplementation(async () => ({
      data: tenantState,
      message: undefined,
    }));

    mockUpdateTenantStatus.mockImplementation(async (_id, payload) => {
      tenantState = {
        ...tenantState,
        status: payload.status,
        suspendedAt:
          payload.status === "suspended"
            ? "2026-07-04T16:00:00.000Z"
            : null,
      };
      return {
        data: tenantState as PlatformTenantListItem,
        message: "Estado actualizado",
      };
    });

    renderPlatform(
      <Routes>
        <Route path="/platform/tenants" element={<PlatformTenantsListPage />} />
        <Route path="/platform/accounts/:accountId" element={<PlatformAccountDetailPage />} />
        <Route
          path="/platform/accounts/:accountId/subscriptions/:tenantId"
          element={<PlatformTenantDetailPage />}
        />
      </Routes>,
      "/platform/tenants",
    );

    const accountLink = await screen.findByRole("link", {
      name: "Transporte Demo",
    });
    await user.click(accountLink);

    // Ficha de cuenta (X10, X11): una tarjeta por suscripción.
    expect(await screen.findByTestId("platform-account-page")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Transporte Demo" }),
    ).toBeInTheDocument();
    const card = await screen.findByTestId("ops-subscription-card");
    await user.click(within(card).getByRole("link", { name: opsFichasCopy.account.card.open }));

    // Ficha de suscripción (X12): «Plan y uso» es la pestaña inicial.
    expect(await screen.findByTestId("platform-subscription-page")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Suscripción de Transporte Demo" }),
    ).toBeInTheDocument();

    expect(
      await screen.findByTestId("ops-tenant-subscription"),
    ).toBeInTheDocument();
    const modulesPanel = await screen.findByTestId("ops-tenant-modules");
    expect(
      await within(modulesPanel).findByText("Rastreo GPS en tiempo real"),
    ).toBeInTheDocument();
    expect(
      within(modulesPanel).getByText(opsCopy.hub.modules.tierLabels.ea),
    ).toBeInTheDocument();
    expect(
      within(modulesPanel).getByRole("button", {
        name: opsCopy.hub.modules.removeAria("Rastreo GPS en tiempo real"),
      }),
    ).toBeInTheDocument();
    expect(mockGetTenantEntitlements).toHaveBeenCalledWith(TENANT_ID);
    expect(
      await screen.findByText(formatBillingPriceCents(MOTRIZ_CARGO_CENTS)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        platformCopy.tenants.detail.planPrice.cargoHint(
          formatBillingPriceCents(MOTRIZ_P_CENTS),
          MOTRIZ_Q,
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(formatBillingPriceCents(74900))).toBeNull();

    await user.click(
      screen.getByRole("button", { name: opsCopy.hub.overflow.more }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: opsCopy.hub.overflow.suspend,
      }),
    );

    const dialog = await screen.findByTestId("ops-suspend-tenant-dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: platformCopy.tenants.suspend.suspendTitle,
      }),
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText(
        platformCopy.tenants.suspend.confirmationLabel,
      ),
      "demo-transporte",
    );
    await user.click(
      within(dialog).getByRole("button", {
        name: platformCopy.tenants.suspend.confirmSuspend,
      }),
    );

    await waitFor(() => {
      expect(mockUpdateTenantStatus).toHaveBeenCalledWith(TENANT_ID, {
        status: "suspended",
        reasonCode: "past_due_policy",
        reasonDetail: undefined,
      });
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: opsCopy.hub.primary.reactivate,
        }),
      ).toBeInTheDocument();
    });
  });

  it("cancelled tenant has no Suspender in overflow", async () => {
    const user = userEvent.setup();
    const cancelled = {
      ...createActiveTenant(),
      status: "cancelled" as const,
      suspendedAt: null,
    };

    mockListTenants.mockResolvedValue({
      data: [cancelled as PlatformTenantListItem],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    mockGetTenantById.mockResolvedValue({
      data: cancelled,
      message: undefined,
    });

    renderPlatform(
      <Routes>
        <Route
          path="/platform/tenants/:id"
          element={<PlatformTenantDetailPage />}
        />
      </Routes>,
      `/platform/tenants/${TENANT_ID}`,
    );

    expect(
      await screen.findByRole("heading", { name: "Suscripción de Transporte Demo" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: opsCopy.hub.overflow.more }),
    );

    expect(
      screen.queryByRole("menuitem", {
        name: opsCopy.hub.overflow.suspend,
      }),
    ).not.toBeInTheDocument();
  });
});
