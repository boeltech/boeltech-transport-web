/**
 * Smoke ADR-0072 WS-D — tenant saldo AR: julio open en agosto → mark paid limpia saldo.
 * Mock de API; no requiere backend ni Playwright.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BillingSubscriptionPage } from "@features/billing/presentation/pages/BillingSubscriptionPage";
import { billingCopy } from "@features/billing/presentation/copy/billingCopy";
import type {
  BillingArrears,
  BillingEntitlements,
  BillingSubscription,
  BillingUsage,
} from "@features/billing/domain/entities";
import { TooltipProvider } from "@shared/ui/tooltip";
import { PermissionProvider } from "@app/providers/PermissionProvider";

const mockGetAccess = vi.fn();
const mockGetSubscription = vi.fn();
const mockGetUsage = vi.fn();
const mockGetEntitlements = vi.fn();
const mockGetArrears = vi.fn();
const mockListSaasInvoices = vi.fn();

vi.mock("@features/billing/infrastructure/billingApi", () => ({
  billingApi: {
    getAccess: (...args: unknown[]) => mockGetAccess(...args),
    getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
    getUsage: (...args: unknown[]) => mockGetUsage(...args),
    getEntitlements: (...args: unknown[]) => mockGetEntitlements(...args),
    getArrears: (...args: unknown[]) => mockGetArrears(...args),
    listSaasInvoices: (...args: unknown[]) => mockListSaasInvoices(...args),
    getFiscalReceiver: vi.fn().mockResolvedValue({
      legalName: "Demo",
      rfc: "TBA0903128K1",
      postalCode: "37000",
      taxRegime: "601",
      cfdiUse: "G03",
      billingEmail: "facturas@test.com",
      complete: true,
      missing: [],
      errors: [],
      updatedAt: null,
    }),
    listPaymentMethods: vi.fn().mockResolvedValue([]),
    getBankTransfer: vi.fn().mockResolvedValue({
      configured: false,
      bankName: null,
      beneficiary: null,
      clabe: null,
    }),
    syncSaasInvoicePayment: vi.fn(),
  },
}));

vi.mock("@features/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/auth")>();
  return {
    ...actual,
    useAuth: () => ({
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "user-1",
        email: "admin@test.com",
        firstName: "Ada",
        lastName: "Lovelace",
        role: "admin",
        tenant: { id: "tenant-1", name: "Test", subdomain: "test" },
        onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
        getTenantName: () => "Test",
        getFullName: () => "Ada Lovelace",
        getInitials: () => "AL",
      },
      token: "test-token",
      login: vi.fn(),
      logout: vi.fn(),
      refreshProfile: vi.fn(),
      replaceSessionUser: vi.fn(),
      setUser: vi.fn(),
    }),
  };
});

const MOCK_SUBSCRIPTION: BillingSubscription = {
  planCode: "operacion_esencial",
  planName: "Operación Esencial",
  status: "active",
  billingCycle: "monthly",
  monthlyPriceCents: 74900,
  includedStamps: 120,
  stampsUsedThisPeriod: 10,
  quotaPolicy: "soft_cap",
  currentPeriodStart: "2026-08-01T06:00:00.000Z",
  currentPeriodEnd: "2026-09-01T05:59:59.999Z",
  trialEndsAt: null,
  notes: null,
  limits: { maxUsers: 3, maxBranches: 1, historyMonths: 6 },
  capacityBandCode: "operacion_esencial",
  pendingCapacityBandCode: null,
  capacity: {
    bandCode: "operacion_esencial",
    pendingBandCode: null,
    users: {
      granted: 3,
      usage: 1,
      limitReached: false,
      overQuota: false,
      overQuotaCount: 0,
      status: "within_limit",
    },
    branches: {
      granted: 1,
      usage: 1,
      limitReached: true,
      overQuota: false,
      overQuotaCount: 0,
      status: "within_limit",
    },
    historyMonths: { granted: 6 },
  },
  profitabilityLevel: "L0",
  pricePerMotrizCents: null,
  stampsPerMotriz: 30,
  bandQMin: null,
  bandQMax: null,
  overagePriceCents: 600,
  qFact: null,
};

const MOCK_USAGE: BillingUsage = {
  tenantId: "tenant-1",
  planCode: "operacion_esencial",
  periodKey: "2026-08",
  currentPeriodStart: "2026-08-01T06:00:00.000Z",
  currentPeriodEnd: "2026-09-01T05:59:59.999Z",
  includedStamps: 120,
  stampsUsed: 10,
  overageStamps: 0,
  overagePriceCents: 600,
  overageTotalCents: 0,
  quotaPolicy: "soft_cap",
  prepaidRemaining: 0,
  prepaidConsumed: 0,
  history: [{ periodKey: "2026-07", stampsUsed: 90, overageStamps: 0 }],
};

const MOCK_ENTITLEMENTS: BillingEntitlements = {
  directEntitlements: [],
  effectiveModuleCodes: [],
  profitabilityLevel: "L0",
  catalog: [],
  availableModules: [],
  commercialSummary: {
    planMonthlyPriceCents: 74900,
    modulesTotalCents: 0,
    overageTotalCents: 0,
    subtotalCents: 74900,
    ivaCents: 11984,
    estimatedTotalCents: 86884,
    currency: "MXN",
    periodKey: "2026-08",
    billingCycle: "monthly",
  },
};

const EMPTY_ARREARS: BillingArrears = {
  currency: "MXN",
  openCount: 0,
  totalOpenCents: 0,
  oldestDueDate: null,
  maxDaysOverdue: 0,
  invoices: [],
};

const JULY_OPEN_ARREARS: BillingArrears = {
  currency: "MXN",
  openCount: 1,
  totalOpenCents: 215424,
  oldestDueDate: "2026-08-15T05:59:59.999Z",
  maxDaysOverdue: 0,
  invoices: [
    {
      id: "inv-july",
      periodKey: "2026-07",
      status: "open",
      totalCents: 215424,
      amountDueCents: 215424,
      dueDate: "2026-08-15T05:59:59.999Z",
      daysOverdue: 0,
      issuedAt: "2026-08-01T16:00:00.000Z",
    },
  ],
};

function TestProviders({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <PermissionProvider>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>{children}</MemoryRouter>
        </TooltipProvider>
      </PermissionProvider>
    </QueryClientProvider>
  );
}

describe("billing AR smoke (ADR-0072 WS-D)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAccess.mockResolvedValue({
      subscriptionStatus: "active",
      isOperational: true,
      trialEndsAt: null,
      planName: "Operación Esencial",
      effectiveModuleCodes: [],
    });
    mockGetSubscription.mockResolvedValue(MOCK_SUBSCRIPTION);
    mockGetUsage.mockResolvedValue(MOCK_USAGE);
    mockGetEntitlements.mockResolvedValue(MOCK_ENTITLEMENTS);
    mockGetArrears.mockResolvedValue(EMPTY_ARREARS);
    mockListSaasInvoices.mockResolvedValue([]);
  });

  it("S2: shows July open balance while August is current and status active", async () => {
    mockGetArrears.mockResolvedValue(JULY_OPEN_ARREARS);

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(
        screen.getAllByText(billingCopy.notices.arrears.title).length,
      ).toBeGreaterThan(0);
    });

    expect(screen.getAllByText(billingCopy.arrears.title).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText(/\$2,154\.24/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/julio 2026/i).length).toBeGreaterThanOrEqual(1);
    // Resumen above-the-fold (D1); «Cargos y facturas» siempre visible (FS5).
    expect(
      screen.getByText(billingCopy.planSummary.estimatedLabel),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: new RegExp(billingCopy.sections.history.title),
      }),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByText(billingCopy.saasInvoiceHistory.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.saasInvoiceHistory.status.paid),
    ).not.toBeInTheDocument();
  });

  it("S4: after mark paid (empty arrears) saldo pendiente disappears", async () => {
    mockGetArrears.mockResolvedValue(EMPTY_ARREARS);

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(billingCopy.planSummary.estimatedLabel),
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByText(billingCopy.notices.arrears.title),
    ).not.toBeInTheDocument();
    // Card title only appears in notice/card — should not be present as Saldo pendiente card
    const saldoTitles = screen.queryAllByText(billingCopy.arrears.title);
    expect(saldoTitles).toHaveLength(0);
  });

  it("S5: paid history row appears from GET saas-invoices, not arrears", async () => {
    mockGetArrears.mockResolvedValue(EMPTY_ARREARS);
    mockListSaasInvoices.mockResolvedValue([
      {
        id: "inv-july-paid",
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
      },
    ]);

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    // «Cargos y facturas» ya no es colapsable (FS5): la fila se ve sin clic.
    // FS5: la columna de estado muestra la factura (CFDI), no «Pagado»;
    // la fila pagada se reconoce por su método de pago.
    await waitFor(() => {
      expect(
        screen.getByText(billingCopy.saasInvoiceHistory.methods.stripe),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.methods.stripe),
    ).toBeInTheDocument();
    expect(screen.queryAllByText(billingCopy.arrears.title)).toHaveLength(0);
    expect(screen.queryByText(billingCopy.arrears.payNow)).not.toBeInTheDocument();
  });
});
