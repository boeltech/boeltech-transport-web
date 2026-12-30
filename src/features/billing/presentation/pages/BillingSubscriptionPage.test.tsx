import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { PermissionProvider } from "@app/providers/PermissionProvider";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TooltipProvider } from "@shared/ui/tooltip";
import type {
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
const mockListPendingStamps = vi.fn();

const authState = vi.hoisted(() => ({
  user: {
    id: "u1",
    role: "admin" as string,
    tenantId: "t1",
    email: "admin@example.com",
    fullName: "Admin",
  },
}));

const mockGetFiscalReceiver = vi.fn();
const mockGetBankTransfer = vi.fn();

vi.mock("../../infrastructure/billingApi", () => ({
  billingApi: {
    getAccess: (...args: unknown[]) => mockGetAccess(...args),
    getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
    getUsage: (...args: unknown[]) => mockGetUsage(...args),
    getEntitlements: (...args: unknown[]) => mockGetEntitlements(...args),
    getArrears: (...args: unknown[]) => mockGetArrears(...args),
    listSaasInvoices: vi.fn().mockResolvedValue([]),
    getFiscalReceiver: (...args: unknown[]) => mockGetFiscalReceiver(...args),
    getBankTransfer: (...args: unknown[]) => mockGetBankTransfer(...args),
    putFiscalReceiver: vi.fn(),
    listPaymentMethods: (...args: unknown[]) =>
      mockListPaymentMethods(...args),
    listPendingStamps: (...args: unknown[]) => mockListPendingStamps(...args),
    paySaasInvoice: vi.fn(),
    syncSaasInvoicePayment: vi.fn(),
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

vi.mock("@features/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/auth")>();
  return {
    ...actual,
    useAuth: () => ({
      user: {
        ...authState.user,
        getTenantName: () => "Demo",
        getFullName: () => authState.user.fullName,
      },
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

const DEFAULT_PM = {
  id: "pm_1",
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2030,
  isDefault: true,
  createdAt: "2026-08-01T16:00:00.000Z",
  updatedAt: "2026-08-01T16:00:00.000Z",
};

function TestProviders({
  children,
  initialEntries,
}: {
  children: ReactNode;
  initialEntries?: string[] | { pathname: string; state?: unknown }[];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <PermissionProvider>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter initialEntries={initialEntries ?? ["/settings/subscription"]}>
            {children}
          </MemoryRouter>
        </TooltipProvider>
      </PermissionProvider>
    </QueryClientProvider>
  );
}

describe("BillingSubscriptionPage layout (F1–F3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 0,
      totalOpenCents: 0,
      oldestDueDate: null,
      maxDaysOverdue: 0,
      invoices: [],
      cardRail: { enabled: true, hasSavedCard: true },
    });
    mockListPaymentMethods.mockResolvedValue([DEFAULT_PM]);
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
  });

  it("shows cargos y facturas open by default (FS6)", async () => {
    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText("Operación Esencial")).toBeInTheDocument();
    });

    expect(
      await screen.findByText(billingCopy.saasInvoiceHistory.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: new RegExp(billingCopy.sections.history.title),
      }),
    ).not.toBeInTheDocument();
  });

  it("retires SaaS≠CFDI disclaimer and keeps contact mailto (FS9)", async () => {
    mockListPaymentMethods.mockResolvedValue([]);

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: billingCopy.contact.cta }),
      ).toBeInTheDocument();
    });

    expect(screen.queryByText(/no de facturas CFDI/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: billingCopy.contact.cta }),
    ).toHaveAttribute("href", `mailto:${billingCopy.contact.email}`);
  });

  it("shows Cómo pagas and A quién te facturamos in the side column (FS2–FS3)", async () => {
    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.paymentMethods.title),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.paymentMethods.addCard }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByTestId("billing-fiscal-receiver-card"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.fiscalReceiver.cardTitle),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(billingCopy.fiscalReceiver.badgeComplete),
    ).toBeInTheDocument();
  });

  it("keeps plan detail collapsed and surfaces summary estimate above the fold", async () => {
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

    expect(screen.getByText(/\$868\.84/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: new RegExp(billingCopy.sections.planDetail.title),
      }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText(billingCopy.modules.title),
    ).not.toBeInTheDocument();
  });
});

describe("BillingSubscriptionPage · H-U09-N01 soft-gate sin billing.read", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = {
      id: "mgr-1",
      role: "manager",
      tenantId: "t1",
      email: "gerente@example.com",
      fullName: "Gerente",
    };
    mockGetAccess.mockResolvedValue({
      subscriptionStatus: "active",
      isOperational: true,
      trialEndsAt: null,
      planName: "Operación Esencial",
      effectiveModuleCodes: [],
    });
  });

  it("muestra aviso sin acceso comercial y no monta CTAs de cobro", async () => {
    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByTestId("billing-no-commercial-access"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.notices.noCommercialAccess.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.notices.noCommercialAccess.description),
    ).toBeInTheDocument();

    expect(mockGetSubscription).not.toHaveBeenCalled();
    expect(mockGetUsage).not.toHaveBeenCalled();
    expect(mockGetBankTransfer).not.toHaveBeenCalled();
    expect(mockListPaymentMethods).not.toHaveBeenCalled();
    expect(
      screen.queryByText(billingCopy.sections.paymentMethod.title),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.manageCards),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.planSummary.estimatedLabel),
    ).not.toBeInTheDocument();
  });
});

describe("BillingSubscriptionPage · H-U09-N02 wayfinding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 0,
      totalOpenCents: 0,
      oldestDueDate: null,
      maxDaysOverdue: 0,
      invoices: [],
      cardRail: { enabled: true, hasSavedCard: true },
    });
    mockListPaymentMethods.mockResolvedValue([DEFAULT_PM]);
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
  });

  it("muestra Volver con from/fromLabel del aviso de plan", async () => {
    function UsersProbe() {
      const location = useLocation();
      return (
        <pre data-testid="users-location">
          {location.pathname}
          {JSON.stringify(location.state)}
        </pre>
      );
    }

    render(
      <TestProviders
        initialEntries={[
          {
            pathname: "/settings/subscription",
            state: { from: "/users", fromLabel: "Usuarios" },
          },
        ]}
      >
        <Routes>
          <Route path="/settings/subscription" element={<BillingSubscriptionPage />} />
          <Route path="/users" element={<UsersProbe />} />
        </Routes>
      </TestProviders>,
    );

    const back = await screen.findByRole("link", {
      name: billingCopy.page.backTo("Usuarios"),
    });
    expect(back).toHaveAttribute("href", "/users");

    await userEvent.click(back);
    expect(screen.getByTestId("users-location")).toHaveTextContent("/users");
  });

  it("C6: el aviso fiscal usa el mismo título y cuerpo que el cobro y centra el botón", async () => {
    mockGetFiscalReceiver.mockResolvedValue({
      legalName: "TRANSPORTES DEL BAJIO",
      rfc: "TBA0903128K1",
      postalCode: null,
      taxRegime: null,
      cfdiUse: "G03",
      billingEmail: "facturas@tbajio.mx",
      complete: false,
      missing: ["postal_code", "tax_regime"],
      errors: [],
      updatedAt: "2026-08-01T16:00:00.000Z",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    const notice = await screen.findByTestId("billing-missing-fiscal");
    const title = screen.getByText(billingCopy.missingFiscal.title);
    expect(title.className).toMatch(/font-semibold/);
    expect(title.className).toMatch(/leading-5/);
    const body = screen.getByText(billingCopy.missingFiscal.description);
    expect(body.className).toMatch(/text-\[13px\]/);
    expect(body.className).toMatch(/leading-5/);
    const cta = within(notice).getByRole("button", {
      name: billingCopy.missingFiscal.cta,
    });
    expect(cta.className).toMatch(/md:self-center/);
    expect(notice.querySelector(".md\\:items-center")).not.toBeNull();
  });

  it("transferencia con cargo muestra los datos y el pie enlaza a Cómo pagas", async () => {
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 1,
      totalOpenCents: 259028,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.paymentMethods.descriptionTransferReady),
    ).toBeInTheDocument();
    expect(screen.getByText("000 123 00045678901 4")).toBeInTheDocument();
    expect(screen.getByText("TLXC26110012")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: billingCopy.arrears.transferWithDataLink,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();

    const arrearsCard = screen.getByTestId("billing-arrears-card");
    const howYouPay = document.getElementById(
      billingCopy.paymentMethods.howYouPayAnchor,
    );
    expect(howYouPay).not.toBeNull();
    expect(
      arrearsCard.compareDocumentPosition(howYouPay!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  describe("fecha límite de pago ya pasada", () => {
    const OPERATE = "Puedes seguir operando y facturando con normalidad.";

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      // El cobro vence el 14 dic en CDMX.
      ["2026-12-13T18:00:00.000Z", "Regulariza el pago antes del 14 dic 2026."],
      ["2026-12-15T05:59:00.000Z", "Regulariza el pago antes del 14 dic 2026."],
      ["2026-12-15T06:00:00.000Z", "Tu pago venció el 14 dic 2026; regularízalo lo antes posible."],
    ])("cobro abierto a las %s", async (now, sentence) => {
      vi.setSystemTime(new Date(now));
      mockGetArrears.mockResolvedValue({
        currency: "MXN",
        openCount: 1,
        totalOpenCents: 259028,
        oldestDueDate: "2026-12-15T05:59:59.999Z",
        maxDaysOverdue: 0,
        cardRail: { enabled: false, hasSavedCard: false },
        invoices: [
          {
            id: "inv-nov",
            periodKey: "2026-11",
            status: "open",
            totalCents: 259028,
            amountDueCents: 259028,
            dueDate: "2026-12-15T05:59:59.999Z",
            daysOverdue: 0,
            issuedAt: "2026-12-01T16:00:00.000Z",
            folio: "TLXC-2611-0012",
          },
        ],
      });
      render(
        <TestProviders>
          <BillingSubscriptionPage />
        </TestProviders>,
      );
      expect(await screen.findByText(`${OPERATE} ${sentence}`)).toBeInTheDocument();
    });

    it.each([
      ["2026-12-15T18:00:00.000Z", "Regulariza el pago con Boeltech antes del 15 dic 2026."],
      ["2026-12-16T18:00:00.000Z", "Regulariza el pago lo antes posible."],
    ])("sin cobro abierto, con la fecha de referencia, a las %s", async (now, sentence) => {
      vi.setSystemTime(new Date(now));
      mockGetSubscription.mockResolvedValue({
        ...SUB,
        status: "past_due",
        currentPeriodStart: "2026-12-01T06:00:00.000Z",
      });
      render(
        <TestProviders>
          <BillingSubscriptionPage />
        </TestProviders>,
      );
      expect(await screen.findByText(`${OPERATE} ${sentence}`)).toBeInTheDocument();
      expect(screen.queryByText(/venció/)).toBeNull();
    });
  });

  it("con dos cargos el monto es el total y el concepto es el más antiguo", async () => {
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 2,
      totalOpenCents: 518056,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-dec",
          periodKey: "2026-12",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2027-01-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-20T16:00:00.000Z",
          folio: "TLXC-2612-0002",
        },
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(await screen.findByText("TLXC26110012")).toBeInTheDocument();
    expect(screen.getAllByText(/\$5,180\.56/).length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(billingCopy.paymentMethods.oneTransfer(2)),
    ).toBeInTheDocument();
    expect(screen.queryByText("TLXC26120002")).not.toBeInTheDocument();
  });

  it("sin configurar conserva el texto de hoy y no muestra la CLABE", async () => {
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 1,
      totalOpenCents: 259028,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.paymentMethods.descriptionTransfer),
    ).toBeInTheDocument();
    expect(screen.queryByText("000 123 00045678901 4")).not.toBeInTheDocument();
    expect(screen.getByText(billingCopy.arrears.transferHint)).toBeInTheDocument();
  });

  it("transferencia al corriente muestra Cómo pagas solo con datos configurados", async () => {
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 0,
      totalOpenCents: 0,
      oldestDueDate: null,
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [],
    });
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.paymentMethods.descriptionTransferReady),
    ).toBeInTheDocument();
    expect(screen.getByText("000 123 00045678901 4")).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.paymentMethods.whenCharge),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.exactAmountLabel),
    ).not.toBeInTheDocument();
  });

  it("con tarjeta activa los datos quedan detrás de Ver datos para transferir", async () => {
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });
    const user = userEvent.setup();

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    const toggle = await screen.findByRole("button", {
      name: billingCopy.paymentMethods.viewTransferData,
    });
    expect(screen.queryByText("000 123 00045678901 4")).not.toBeInTheDocument();
    await user.click(toggle);
    expect(screen.getByText("000 123 00045678901 4")).toBeInTheDocument();
  });

  it("el contador ve los datos y puede copiarlos", async () => {
    authState.user = {
      id: "acc-1",
      role: "accountant",
      tenantId: "t1",
      email: "contador@example.com",
      fullName: "Contador",
    };
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 1,
      totalOpenCents: 259028,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });
    mockGetBankTransfer.mockResolvedValue({
      configured: true,
      bankName: "Banco de prueba",
      beneficiary: "Beneficiario de prueba",
      clabe: "000123000456789014",
    });

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText("000 123 00045678901 4"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingCopy.paymentMethods.copyClabe }),
    ).toBeInTheDocument();
  });

  it("si fallan los datos bancarios conserva el texto de hoy", async () => {
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 1,
      totalOpenCents: 259028,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });
    mockGetBankTransfer.mockRejectedValue(new Error("red"));

    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

    expect(
      await screen.findByText(billingCopy.paymentMethods.descriptionTransfer),
    ).toBeInTheDocument();
    expect(screen.queryByText("000 123 00045678901 4")).not.toBeInTheDocument();
    expect(screen.getByText(billingCopy.arrears.transferHint)).toBeInTheDocument();
  });
});

describe("BillingSubscriptionPage · sin plan (HS-47)", () => {
  const OPERATE = /Puedes seguir operando y facturando con normalidad/;
  const loginAs = (role: string) => {
    authState.user = { ...authState.user, role };
  };
  const renderPage = () =>
    render(
      <TestProviders>
        <BillingSubscriptionPage />
      </TestProviders>,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    loginAs("admin");
    mockGetAccess.mockResolvedValue({
      subscriptionStatus: "canceled",
      isOperational: false,
      trialEndsAt: null,
      planName: "Operación Esencial",
      effectiveModuleCodes: [],
    });
    mockGetSubscription.mockResolvedValue({ ...SUB, status: "canceled" });
    mockGetUsage.mockResolvedValue(USAGE);
    mockGetEntitlements.mockResolvedValue(ENTITLEMENTS);
    mockListPaymentMethods.mockResolvedValue([DEFAULT_PM]);
    mockGetFiscalReceiver.mockResolvedValue(undefined);
    mockGetBankTransfer.mockResolvedValue(undefined);
    mockGetArrears.mockResolvedValue({
      currency: "MXN",
      openCount: 1,
      totalOpenCents: 259028,
      oldestDueDate: "2026-12-15T05:59:59.999Z",
      maxDaysOverdue: 0,
      cardRail: { enabled: false, hasSavedCard: false },
      invoices: [
        {
          id: "inv-nov",
          periodKey: "2026-11",
          status: "open",
          totalCents: 259028,
          amountDueCents: 259028,
          dueDate: "2026-12-15T05:59:59.999Z",
          daysOverdue: 0,
          issuedAt: "2026-12-01T16:00:00.000Z",
          folio: "TLXC-2611-0012",
        },
      ],
    });
    mockListPendingStamps.mockResolvedValue([
      {
        id: "a",
        serie: "A",
        folio: 1042,
        receiverName: "Comercializadora Valle Alto SA de CV",
        sentAt: "2026-12-08T15:14:00.000Z",
        state: "unconfirmed",
        lastCheckedAt: null,
        retryAfterSeconds: null,
        originalInvoice: null,
      },
    ]);
  });

  it("el bloque va entre el aviso del plan y el saldo", async () => {
    renderPage();
    const block = await screen.findByTestId("billing-pending-stamps");
    const notice = screen.getByText(billingCopy.notices.blocked.title);
    const arrears = await screen.findByTestId("billing-arrears-card");
    const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(notice.compareDocumentPosition(block) & FOLLOWING).toBeTruthy();
    expect(block.compareDocumentPosition(arrears) & FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("button", { name: /timbrar/i })).toBeNull();
  });

  it("el Gerente lo ve sin billing.read, antes del contacto", async () => {
    loginAs("manager");
    renderPage();
    const block = await screen.findByTestId("billing-pending-stamps");
    expect(screen.getByTestId("billing-no-commercial-access")).toBeInTheDocument();
    const contact = screen.getByText(billingCopy.contact.prompt, { exact: false });
    expect(
      block.compareDocumentPosition(contact) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(mockGetSubscription).not.toHaveBeenCalled();
  });

  it("sin invoices:execute no se pide ni se muestra", async () => {
    loginAs("dispatcher");
    renderPage();
    await screen.findByText(billingCopy.notices.blocked.title);
    expect(mockListPendingStamps).not.toHaveBeenCalled();
  });

  it("con plan operativo no se pide, y con saldo vencido sí dice que puede operar", async () => {
    mockGetSubscription.mockResolvedValue({ ...SUB, status: "past_due" });
    renderPage();
    expect(await screen.findByText(OPERATE)).toBeInTheDocument();
    expect(mockListPendingStamps).not.toHaveBeenCalled();
  });

  it.each(["canceled", "paused"])(
    "con el plan en %s el saldo no dice que puede operar",
    async (status) => {
      mockGetSubscription.mockResolvedValue({ ...SUB, status });
      renderPage();
      const card = await screen.findByTestId("billing-arrears-card");
      expect(within(card).getAllByText(/\$2,590\.28/).length).toBeGreaterThan(0);
      expect(screen.queryByText(OPERATE)).toBeNull();
    },
  );

  it.each(
    ["soft_cap", "hard_cap"].flatMap((quotaPolicy) =>
      [
        ["canceled", 0],
        ["paused", 0],
        ["sin plan", 0],
        ["past_due", 2],
        ["active", 2],
      ].map(([status, times]) => ({ quotaPolicy, status, times })),
    ),
  )(
    "«Si se acaba la bolsa…» con $quotaPolicy y $status sale $times veces",
    async ({ quotaPolicy, status, times }) => {
      expect(billingCopy.stamps.runOut[quotaPolicy]).toMatch(/^Si se acaba/);
      mockGetSubscription.mockResolvedValue(
        status === "sin plan" ? null : { ...SUB, status },
      );
      mockGetUsage.mockResolvedValue({ ...USAGE, quotaPolicy });
      renderPage();
      await userEvent.click(
        await screen.findByRole("button", { name: /Detalle del plan|Mostrar/ }),
      );
      const summary = billingCopy.stamps.summary(45, 120);
      await waitFor(() =>
        expect(screen.getAllByText(summary)).toHaveLength(
          status === "sin plan" ? 1 : 2,
        ),
      );
      expect(screen.queryAllByText(/Si se acaba la bolsa/)).toHaveLength(
        Number(times),
      );
    },
  );

  it("con una API anterior Tu plan sigue igual, sin el bloque", async () => {
    mockListPendingStamps.mockRejectedValue(
      new ApiError("Se requiere un plan", 402, "SUBSCRIPTION_REQUIRED"),
    );
    renderPage();
    expect(await screen.findByTestId("billing-arrears-card")).toBeInTheDocument();
    await waitFor(() => expect(mockListPendingStamps).toHaveBeenCalled());
    expect(screen.queryByTestId("billing-pending-stamps")).toBeNull();
    expect(screen.queryByTestId("billing-pending-stamps-error")).toBeNull();
  });
});
