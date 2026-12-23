import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { PermissionProvider } from "@app/providers/PermissionProvider";
import { TooltipProvider } from "@shared/ui/tooltip";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  BillingArrears,
  BillingArrearsInvoice,
  BillingCollection,
  BillingEntitlements,
  BillingSubscription,
  BillingUsage,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { BillingSubscriptionPage } from "./BillingSubscriptionPage";

const mockGetAccess = vi.fn();
const mockGetSubscription = vi.fn();
const mockGetUsage = vi.fn();
const mockGetEntitlements = vi.fn();
const mockGetArrears = vi.fn();
const mockListPaymentMethods = vi.fn();
const mockListSaasInvoices = vi.fn();
const mockPaySaasInvoice = vi.fn();
const mockSyncSaasInvoicePayment = vi.fn();
const mockSetDefaultPaymentMethod = vi.fn();
const mockConfirmCardPayment = vi.fn();
const mockGetFiscalReceiver = vi.fn();
const mockGetBankTransfer = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

const authState = vi.hoisted(() => ({
  user: {
    id: "u1",
    role: "admin" as string,
    tenantId: "t1",
    email: "admin@example.com",
    fullName: "Admin",
  },
}));

vi.mock("../../infrastructure/billingApi", () => ({
  billingApi: {
    getAccess: (...args: unknown[]) => mockGetAccess(...args),
    getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
    getUsage: (...args: unknown[]) => mockGetUsage(...args),
    getEntitlements: (...args: unknown[]) => mockGetEntitlements(...args),
    getArrears: (...args: unknown[]) => mockGetArrears(...args),
    listSaasInvoices: (...args: unknown[]) => mockListSaasInvoices(...args),
    getFiscalReceiver: (...args: unknown[]) => mockGetFiscalReceiver(...args),
    getBankTransfer: (...args: unknown[]) => mockGetBankTransfer(...args),
    putFiscalReceiver: vi.fn(),
    listPaymentMethods: (...args: unknown[]) => mockListPaymentMethods(...args),
    paySaasInvoice: (...args: unknown[]) => mockPaySaasInvoice(...args),
    syncSaasInvoicePayment: (...args: unknown[]) =>
      mockSyncSaasInvoicePayment(...args),
    setDefaultPaymentMethod: (...args: unknown[]) =>
      mockSetDefaultPaymentMethod(...args),
    createSetupIntent: vi.fn(),
    confirmSetupIntent: vi.fn(),
    deletePaymentMethod: vi.fn(),
  },
}));

vi.mock("@features/settings", () => ({
  useCompanySettings: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("../../infrastructure/stripeClient", () => ({
  isStripePublishableConfigured: () => true,
  isSaasStripeNotConfiguredError: () => false,
  getStripePromise: () => null,
}));

vi.mock("../utils/confirmCardPayment", () => ({
  confirmCardPayment: (...args: unknown[]) => mockConfirmCardPayment(...args),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({
      success: mockToastSuccess,
      error: mockToastError,
      toast: vi.fn(),
    }),
  };
});

vi.mock("@features/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/auth")>();
  return {
    ...actual,
    useAuth: () => ({
      user: authState.user,
      isAuthenticated: true,
    }),
  };
});

vi.mock("@features/branches", () => ({
  useBranches: () => ({ data: undefined }),
}));

const SUB: BillingSubscription = {
  planCode: "operacion_esencial",
  planName: "Operación Esencial",
  status: "active",
  billingCycle: "monthly",
  monthlyPriceCents: 74900,
  includedStamps: 120,
  stampsUsedThisPeriod: 45,
  quotaPolicy: "soft_cap",
  currentPeriodStart: "2026-07-01T06:00:00.000Z",
  currentPeriodEnd: "2026-08-01T05:59:59.999Z",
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

const USAGE: BillingUsage = {
  tenantId: "t1",
  planCode: "operacion_esencial",
  periodKey: "2026-07",
  currentPeriodStart: "2026-07-01T06:00:00.000Z",
  currentPeriodEnd: "2026-08-01T05:59:59.999Z",
  includedStamps: 120,
  stampsUsed: 45,
  overageStamps: 0,
  overagePriceCents: 600,
  overageTotalCents: 0,
  quotaPolicy: "soft_cap",
  prepaidRemaining: 0,
  prepaidConsumed: 0,
  history: [],
};

const ENTITLEMENTS: BillingEntitlements = {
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
    periodKey: "2026-07",
    billingCycle: "monthly",
  },
};

const COLLECTION_NONE: BillingCollection = {
  state: "none",
  attemptedAt: null,
  nextAttemptAt: null,
  attemptsExhausted: false,
  card: {
    brand: "visa",
    last4: "4242",
    expMonth: 12,
    expYear: 2030,
    expired: false,
  },
  waitingSince: null,
  delayed: false,
  authenticationFailed: false,
  chargesOnCardUpdate: false,
};

function invoice(
  over: Partial<BillingArrearsInvoice> = {},
): BillingArrearsInvoice {
  return {
    id: "inv-1",
    periodKey: "2026-11",
    status: "open",
    totalCents: 259028,
    amountDueCents: 259028,
    dueDate: "2026-12-15T05:59:59.999Z",
    daysOverdue: 0,
    issuedAt: "2026-12-01T16:00:00.000Z",
    collection: COLLECTION_NONE,
    ...over,
  };
}

function arrearsOf(
  invoices: BillingArrearsInvoice[],
  cardRail: BillingArrears["cardRail"] = { enabled: true, hasSavedCard: true },
): BillingArrears {
  return {
    currency: "MXN",
    openCount: invoices.length,
    totalOpenCents: invoices.reduce((sum, item) => sum + item.amountDueCents, 0),
    oldestDueDate: invoices[0]?.dueDate ?? null,
    maxDaysOverdue: 0,
    invoices,
    cardRail,
  };
}

const PM_DEFAULT = {
  id: "pm_1",
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2030,
  isDefault: true,
  createdAt: "2026-08-01T16:00:00.000Z",
  updatedAt: "2026-08-01T16:00:00.000Z",
};

const PM_OTHER = {
  ...PM_DEFAULT,
  id: "pm_2",
  last4: "4444",
  isDefault: false,
};

function TestProviders({
  children,
  initialEntries,
}: {
  children: ReactNode;
  initialEntries?: string[];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <PermissionProvider>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter
            initialEntries={initialEntries ?? ["/settings/subscription"]}
          >
            {children}
          </MemoryRouter>
        </TooltipProvider>
      </PermissionProvider>
    </QueryClientProvider>
  );
}

describe("BillingSubscriptionPage · C2 espera de cobro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    authState.user = {
      id: "u1",
      role: "admin",
      tenantId: "t1",
      email: "admin@example.com",
      fullName: "Admin",
    };
    mockGetAccess.mockResolvedValue({
      subscriptionStatus: "active",
      isOperational: true,
      trialEndsAt: null,
      planName: "Operación Esencial",
      effectiveModuleCodes: [],
    });
    mockGetSubscription.mockResolvedValue(SUB);
    mockGetUsage.mockResolvedValue(USAGE);
    mockGetEntitlements.mockResolvedValue(ENTITLEMENTS);
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT]);
    mockListSaasInvoices.mockResolvedValue([]);
    mockGetBankTransfer.mockResolvedValue({
      configured: false,
      bankName: null,
      beneficiary: null,
      clabe: null,
    });
    mockGetFiscalReceiver.mockResolvedValue({
      legalName: "TRANSPORTES DEL BAJIO",
      rfc: "TBA0903128K1",
      postalCode: "37000",
      taxRegime: "601",
      cfdiUse: "G03",
      billingEmail: "facturas@tbajio.mx",
      complete: true,
      missing: [],
      updatedAt: "2026-08-01T16:00:00.000Z",
    });
    mockGetArrears.mockResolvedValue(arrearsOf([invoice()]));
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "paid",
    });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: COLLECTION_NONE,
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: true });
    mockSetDefaultPaymentMethod.mockResolvedValue(undefined);
    mockToastSuccess.mockReset();
    mockToastError.mockReset();
  });

  it("W-03: fuera de lista con confirming no pide transferir", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf(
        [
          invoice({
            collection: { ...COLLECTION_NONE, state: "confirming" },
          }),
        ],
        { enabled: false, hasSavedCard: true },
      ),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.arrears.confirmingPay),
    ).toBeInTheDocument();
  });

  it("S4 oculta los datos bancarios aunque estén configurados", async () => {
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });
    mockGetArrears.mockResolvedValue(
      arrearsOf(
        [
          invoice({
            collection: { ...COLLECTION_NONE, state: "confirming" },
          }),
        ],
        { enabled: false, hasSavedCard: true },
      ),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(screen.queryByText("000 123 00045678901 4")).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.viewTransferData),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
  });

  it("S4b oculta los datos bancarios aunque estén configurados", async () => {
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });
    mockGetArrears.mockResolvedValue(
      arrearsOf(
        [
          invoice({
            collection: {
              ...COLLECTION_NONE,
              state: "confirming",
              delayed: true,
            },
          }),
        ],
        { enabled: true, hasSavedCard: true },
      ),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4bTitle),
    ).toBeInTheDocument();
    expect(screen.queryByText("000 123 00045678901 4")).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.viewTransferData),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
  });

  it("W-01: tras 409, payment-sync y arrears retry sacan de S4 sin recargar", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("en curso", 409, "SAAS_CHARGE_IN_FLIGHT"),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "retry" },
          }),
        ]),
      );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    expect(mockSyncSaasInvoicePayment).toHaveBeenCalledWith("inv-1");
    expect(
      await screen.findByText(billingCopy.arrears.notice.s1Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.s4Title),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingCopy.arrears.payNow }),
    ).toBeInTheDocument();
  });

  it("W-02: al cambiar la predeterminada con S2 la API lee none y no deja Pagar ahora", async () => {
    const user = userEvent.setup();
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
    const s2 = invoice({
      collection: {
        ...COLLECTION_NONE,
        state: "new_card",
        chargesOnCardUpdate: true,
        attemptedAt: "2026-12-01T18:00:00.000Z",
      },
    });
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([s2]))
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "none" },
          }),
        ]),
      );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.changeCard,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.setDefault,
      }),
    );

    await waitFor(() => {
      expect(mockSetDefaultPaymentMethod).toHaveBeenCalledWith("pm_2");
    });
    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
  });

  it("W-02: sin candidatos dice Tarjeta guardada y no Estamos cobrando", async () => {
    const user = userEvent.setup();
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
    mockGetArrears.mockResolvedValue(arrearsOf([invoice()]));

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.setDefault,
      }),
    );

    await waitFor(() => {
      expect(mockSetDefaultPaymentMethod).toHaveBeenCalled();
    });
    expect(mockToastSuccess).toHaveBeenCalledWith(
      billingCopy.paymentMethods.cardSaved,
    );
    expect(mockToastSuccess).not.toHaveBeenCalledWith(
      billingCopy.paymentMethods.setupChargeStarted("Noviembre 2026"),
    );
  });

  it("W-04: si Stripe.js no falla y sigue authentication, muestra S4 y no 4b", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: true });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.confirmPay,
      }),
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.abandonTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/No se hizo ningún cobro/i),
    ).not.toBeInTheDocument();
  });

  it("W-05: SAAS_INVOICE_NOT_OPEN relee y no muestra el texto técnico", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError(
        "Solo se pueden cobrar cargos SaaS en estado open",
        422,
        "SAAS_INVOICE_NOT_OPEN",
      ),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(arrearsOf([]));
    mockListSaasInvoices.mockResolvedValue([
      {
        id: "inv-1",
        periodKey: "2026-11",
        status: "paid",
        totalCents: 259028,
        amountDueCents: 0,
        issuedAt: "2026-12-01T16:00:00.000Z",
        dueDate: "2026-12-15T05:59:59.999Z",
        paidAt: "2026-12-02T16:00:00.000Z",
        origin: "auto_period_issue",
        lastPayment: { method: "stripe", cardLast4: "4242" },
      },
    ]);

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    await waitFor(() => {
      expect(mockGetArrears.mock.calls.length).toBeGreaterThan(1);
    });
    expect(
      screen.queryByText("Solo se pueden cobrar cargos SaaS en estado open"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
  });

  it("W-05: 5xx trata el cargo como sin veredicto y llama payment-sync", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("fallo", 503, "INTERNAL"),
    );
    mockGetArrears.mockResolvedValue(arrearsOf([invoice()]));
    mockSyncSaasInvoicePayment.mockRejectedValue(
      new ApiError("fallo", 503, "INTERNAL"),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    expect(mockSyncSaasInvoicePayment).toHaveBeenCalledWith("inv-1");
    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(screen.queryByText("fallo")).not.toBeInTheDocument();
  });

  it("D3: al volver del banco payment-sync se llama una vez", async () => {
    sessionStorage.setItem("billing.paymentSyncInvoiceId", "inv-1");
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "confirming" },
        }),
      ]),
    );
    mockSyncSaasInvoicePayment.mockImplementation(
      () =>
        new Promise((resolve) => {
          window.setTimeout(() => {
            resolve({
              saasInvoiceId: "inv-1",
              invoiceStatus: "open",
              collection: { ...COLLECTION_NONE, state: "confirming" },
            });
          }, 40);
        }),
    );

    render(
      <TestProviders
        initialEntries={[
          "/settings/subscription?payment_intent=pi_1&payment_intent_client_secret=sec&redirect_status=succeeded",
        ]}
      >
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(mockSyncSaasInvoicePayment).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(mockGetArrears.mock.calls.length).toBeGreaterThan(1);
    });
    await new Promise((resolve) => {
      window.setTimeout(resolve, 3500);
    });
    expect(mockSyncSaasInvoicePayment).toHaveBeenCalledTimes(1);
  }, 10000);

  it("W-06: con dos cargos el aviso nombra el que se confirma", async () => {
    let releaseConfirm: ((value: { ok: boolean }) => void) | undefined;
    mockConfirmCardPayment.mockReturnValue(
      new Promise<{ ok: boolean }>((resolve) => {
        releaseConfirm = resolve;
      }),
    );
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          id: "inv-oct",
          periodKey: "2026-10",
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
        invoice({
          id: "inv-nov",
          periodKey: "2026-11",
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-nov",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    const confirmButtons = await screen.findAllByRole("button", {
      name: billingCopy.arrears.confirmPay,
    });
    fireEvent.click(confirmButtons[1]!);

    expect(
      await screen.findByText(/Noviembre 2026: Sigue las instrucciones de tu banco/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Octubre 2026: Sigue las instrucciones de tu banco/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingCopy.arrears.openingBank }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingCopy.arrears.confirmPay }),
    ).toBeDisabled();
    releaseConfirm?.({ ok: true });
  });

  it("W-07: si confirmCardPayment no confirma, igual llama payment-sync", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: false });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.confirmPay,
      }),
    );

    await waitFor(() => {
      expect(mockSyncSaasInvoicePayment).toHaveBeenCalledWith("inv-1");
    });
    expect(screen.queryByText(/Failed to load Stripe.js/i)).not.toBeInTheDocument();
  });

  it("W-08: el toast de pago sale aunque arrears suelte el cargo antes que el historial", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "confirming" },
        }),
      ]),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();

    mockGetArrears.mockResolvedValue(arrearsOf([]));
    mockListSaasInvoices.mockResolvedValue([
      {
        id: "inv-1",
        periodKey: "2026-11",
        status: "paid",
        totalCents: 259028,
        amountDueCents: 0,
        issuedAt: "2026-12-01T16:00:00.000Z",
        dueDate: "2026-12-15T05:59:59.999Z",
        paidAt: "2026-12-02T16:00:00.000Z",
        origin: "auto_period_issue",
        lastPayment: { method: "stripe", cardLast4: "4242" },
      },
    ]);
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(
      () => {
        expect(mockToastSuccess).toHaveBeenCalledWith(
          billingCopy.arrears.payReceived("Noviembre 2026"),
        );
      },
      { timeout: 8000 },
    );
  }, 12000);

  it("W-09: al abrir en confirming, si sync da authentication queda S3 y no 4b", async () => {
    mockGetArrears
      .mockResolvedValueOnce(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "confirming" },
          }),
        ]),
      )
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "authentication" },
          }),
        ]),
      );
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s3Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.abandonTitle),
    ).not.toBeInTheDocument();
  });

  it("W-12: sin card_rail no muestra Cambiar tarjeta", async () => {
    mockGetArrears.mockResolvedValue({
      ...arrearsOf([invoice()]),
      cardRail: null,
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.saasInvoiceHistory.title),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.title),
    ).not.toBeInTheDocument();
  });

  it("W-15: si Pagar ahora falla otra vez, el aviso recibe el foco", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "retry",
            nextAttemptAt: "2026-12-04T18:00:00.000Z",
          },
        }),
      ]),
    );
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("rechazado", 402, "SAAS_PAYMENT_FAILED"),
    );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    const notice = await screen.findByTestId("billing-charge-notice");
    await waitFor(() => {
      expect(notice).toHaveFocus();
    });
  });

  it("W-15: si el cargo queda none, hay respuesta", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("rechazado", 402, "SAAS_PAYMENT_FAILED"),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(arrearsOf([]));

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(billingCopy.arrears.payFailed);
    });
  });

  it("W-17: el contador también limpia el secreto de la URL", async () => {
    authState.user = {
      id: "acc-1",
      role: "accountant",
      tenantId: "t1",
      email: "contador@example.com",
      fullName: "Contador",
    };

    function LocationProbe() {
      const location = useLocation();
      return <pre data-testid="sub-location">{location.search}</pre>;
    }

    render(
      <TestProviders
        initialEntries={[
          "/settings/subscription?payment_intent=pi_1&payment_intent_client_secret=sec&redirect_status=succeeded",
        ]}
      >
        <BillingSubscriptionPage />
        <LocationProbe />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("sub-location").textContent).toBe("");
    });
    expect(mockSyncSaasInvoicePayment).not.toHaveBeenCalled();
  });

  it("D8: si queda confirming tras pagar, payment-sync sale una vez", async () => {
    const user = userEvent.setup();
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "confirming" },
          }),
        ]),
      );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "processing",
    });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "confirming" },
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(mockSyncSaasInvoicePayment).toHaveBeenCalledTimes(1);
  });

  it("C4-1: tras aprobar, si el cargo pasa a retry sale de S4 sin recargar", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: true });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.confirmPay,
      }),
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();

    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "retry",
            nextAttemptAt: "2026-12-04T18:00:00.000Z",
          },
        }),
      ]),
    );
    document.dispatchEvent(new Event("visibilitychange"));

    expect(
      await screen.findByText(billingCopy.arrears.notice.s1Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.s4Title),
    ).not.toBeInTheDocument();
  });

  it("C4-1: tras aprobar, si el cargo pasa a new_card sale de S4 sin recargar", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: true });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.confirmPay,
      }),
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();

    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "new_card",
            chargesOnCardUpdate: true,
          },
        }),
      ]),
    );
    document.dispatchEvent(new Event("visibilitychange"));

    expect(
      await screen.findByText(billingCopy.arrears.notice.s2Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.s4Title),
    ).not.toBeInTheDocument();
  });

  it("C4-2: tras guardar tarjeta la espera de 60 s vence con respuestas idénticas", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
    });
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "retry",
            chargesOnCardUpdate: true,
            attemptedAt: "2026-12-01T18:00:00.000Z",
            nextAttemptAt: "2026-12-10T18:00:00.000Z",
          },
        }),
      ]),
    );

    try {
      render(
        <TestProviders>
          <BillingSubscriptionPage />
        </TestProviders>,
      );

      fireEvent.click(
        await screen.findByRole("button", {
          name: billingCopy.arrears.changeCard,
        }),
      );
      await user.click(
        await screen.findByRole("button", {
          name: billingCopy.paymentMethods.setDefault,
        }),
      );

      expect(
        await screen.findByText(billingCopy.arrears.notice.s4Title),
      ).toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(61_000);

      expect(
        screen.queryByText(billingCopy.arrears.notice.s4Title),
      ).not.toBeInTheDocument();
      expect(
        await screen.findByText(billingCopy.arrears.notice.s1Title),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  }, 15000);

  it("C4-3: al guardar tarjeta desde authentication no reaparecen Pagar ahora ni la transferencia", async () => {
    const user = userEvent.setup();
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
    mockGetArrears
      .mockResolvedValueOnce(
        arrearsOf([
          invoice({
            collection: {
              ...COLLECTION_NONE,
              state: "authentication",
              chargesOnCardUpdate: true,
            },
          }),
        ]),
      )
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: { ...COLLECTION_NONE, state: "none" },
          }),
        ]),
      );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.changeCard,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.setDefault,
      }),
    );

    await waitFor(() => {
      expect(mockSetDefaultPaymentMethod).toHaveBeenCalledWith("pm_2");
    });
    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.confirmPay }),
    ).not.toBeInTheDocument();
  });

  it("C4-4: con dos cargos, pagar uno no quita la espera del otro", async () => {
    const user = userEvent.setup();
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
    const oct = invoice({
      id: "inv-oct",
      periodKey: "2026-10",
      collection: {
        ...COLLECTION_NONE,
        state: "retry",
        chargesOnCardUpdate: true,
        attemptedAt: "2026-11-01T18:00:00.000Z",
      },
    });
    const nov = invoice({
      id: "inv-nov",
      periodKey: "2026-11",
      collection: {
        ...COLLECTION_NONE,
        state: "retry",
        chargesOnCardUpdate: true,
        attemptedAt: "2026-12-01T18:00:00.000Z",
      },
    });
    mockGetArrears.mockResolvedValue(arrearsOf([oct, nov]));

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.changeCard,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.setDefault,
      }),
    );

    expect(
      await screen.findByText(/Estamos confirmando tu pago/),
    ).toBeInTheDocument();

    mockGetArrears.mockResolvedValue(arrearsOf([nov]));
    mockListSaasInvoices.mockResolvedValue([
      {
        id: "inv-oct",
        periodKey: "2026-10",
        status: "paid",
        totalCents: 259028,
        amountDueCents: 0,
        issuedAt: "2026-11-01T16:00:00.000Z",
        dueDate: "2026-11-15T05:59:59.999Z",
        paidAt: "2026-12-02T16:00:00.000Z",
        origin: "auto_period_issue",
        lastPayment: { method: "stripe", cardLast4: "4242" },
      },
    ]);
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith(
        billingCopy.arrears.payReceived("Octubre 2026"),
      );
    });
    expect(
      screen.getByText(/Estamos confirmando tu pago/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.arrears.confirmingPay),
    ).toBeInTheDocument();
  });

  it("C4-5: redirección aprobada con API en authentication muestra S4 y no 4b", async () => {
    sessionStorage.setItem("billing.paymentSyncInvoiceId", "inv-1");
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });

    render(
      <TestProviders
        initialEntries={[
          "/settings/subscription?payment_intent=pi_1&payment_intent_client_secret=sec&redirect_status=succeeded",
        ]}
      >
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.abandonTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/No se hizo ningún cobro/i),
    ).not.toBeInTheDocument();
  });

  it("C4-6: la aprobación sobrevive a una recarga si la API sigue en authentication", async () => {
    const user = userEvent.setup();
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockPaySaasInvoice.mockResolvedValue({
      saasInvoiceId: "inv-1",
      status: "requires_action",
      clientSecret: "pi_secret",
      paymentMethodId: "pm_1",
    });
    mockConfirmCardPayment.mockResolvedValue({ ok: true });
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: { ...COLLECTION_NONE, state: "authentication" },
    });

    const first = render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.arrears.confirmPay,
      }),
    );
    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    first.unmount();

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.s3Title),
    ).not.toBeInTheDocument();
  });

  it("C4-6: redirección aprobada sin red no deja el error sin capturar y muestra S4", async () => {
    sessionStorage.setItem("billing.paymentSyncInvoiceId", "inv-1");
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
    );
    mockSyncSaasInvoicePayment.mockRejectedValue(
      new ApiError("sin red", 0, "NETWORK"),
    );

    render(
      <TestProviders
        initialEntries={[
          "/settings/subscription?payment_intent=pi_1&payment_intent_client_secret=sec&redirect_status=succeeded",
        ]}
      >
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.notice.s3Title),
    ).not.toBeInTheDocument();
  });

  it("C4-7: 409 que termina en none explica el fallo", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("en curso", 409, "SAAS_CHARGE_IN_FLIGHT"),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(arrearsOf([invoice()]));
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: COLLECTION_NONE,
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    await waitFor(() => {
      expect(mockSyncSaasInvoicePayment).toHaveBeenCalledWith("inv-1");
    });
    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(billingCopy.arrears.payFailed);
    });
  });

  it("C4-7: 502 que termina en none explica el fallo", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("pasarela", 502, "BAD_GATEWAY"),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(arrearsOf([invoice()]));
    mockSyncSaasInvoicePayment.mockResolvedValue({
      saasInvoiceId: "inv-1",
      invoiceStatus: "open",
      collection: COLLECTION_NONE,
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(billingCopy.arrears.payFailed);
    });
  });

  it("C4-8: si la espera acaba sin pago el sondeo se detiene", async () => {
    const user = userEvent.setup();
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("en curso", 409, "SAAS_CHARGE_IN_FLIGHT"),
    );
    mockGetArrears
      .mockResolvedValueOnce(arrearsOf([invoice()]))
      .mockResolvedValue(
        arrearsOf([
          invoice({
            collection: {
              ...COLLECTION_NONE,
              state: "retry",
              nextAttemptAt: "2026-12-04T18:00:00.000Z",
            },
          }),
        ]),
      );

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    expect(
      await screen.findByText(billingCopy.arrears.notice.s1Title),
    ).toBeInTheDocument();

    const callsAfterWait = mockGetArrears.mock.calls.length;
    await new Promise((resolve) => {
      window.setTimeout(resolve, 3500);
    });
    expect(mockGetArrears.mock.calls.length).toBe(callsAfterWait);
  }, 10000);

  it("C4-8: payment-sync no se encima con respuesta lenta", async () => {
    let inflight = 0;
    let maxInflight = 0;
    mockPaySaasInvoice.mockRejectedValue(
      new ApiError("en curso", 409, "SAAS_CHARGE_IN_FLIGHT"),
    );
    mockGetArrears.mockResolvedValue(arrearsOf([invoice()]));
    mockSyncSaasInvoicePayment.mockImplementation(async () => {
      inflight += 1;
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise((resolve) => {
        window.setTimeout(resolve, 4000);
      });
      inflight -= 1;
      return {
        saasInvoiceId: "inv-1",
        invoiceStatus: "open",
        collection: COLLECTION_NONE,
      };
    });

    const user = userEvent.setup();
    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await user.click(
      await screen.findByRole("button", { name: billingCopy.arrears.payNow }),
    );

    await new Promise((resolve) => {
      window.setTimeout(resolve, 7500);
    });
    expect(maxInflight).toBe(1);
  }, 12000);
});

