import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { PermissionProvider } from "@app/providers/PermissionProvider";
import { TooltipProvider } from "@shared/ui/tooltip";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  BillingArrears,
  BillingArrearsInvoice,
  BillingCollection,
  BillingEntitlements,
  BillingSubscription,
  BillingTransferNotice,
  BillingUsage,
} from "../../domain/entities";
import { formatDate } from "@shared/utils/dateUtils";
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
const mockGetTransferNotices = vi.fn();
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
    getTransferNotices: (...args: unknown[]) => mockGetTransferNotices(...args),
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

const NOV = invoice({ folio: "TLXC-2611-0012" });
const OCT = invoice({
  id: "inv-oct",
  periodKey: "2026-10",
  folio: "TLXC-2610-0011",
  dueDate: "2026-11-15T05:59:59.999Z",
  issuedAt: "2026-11-01T16:00:00.000Z",
  daysOverdue: 25,
});
const IN_REVIEW = { id: "n-1", status: "in_review" } as const;
const NO_CARD = { enabled: false, hasSavedCard: false };

const NOTICE: BillingTransferNotice = {
  id: "n-1",
  status: "in_review",
  totalCents: 518056,
  paidOn: "2026-12-09",
  trackingKey: "2026120940014BMOV000041234567",
  fileName: "comprobante.pdf",
  version: 1,
  items: [],
  fileSize: 188416,
  responseMessage: null,
  receivedAmountCents: null,
  cardWillResume: false,
  reportedByName: "Rosa Alcántara",
  reportedAt: "2026-12-10T16:00:00.000Z",
};

function renderPage() {
  return render(
    <TestProviders>
      <BillingSubscriptionPage />
    </TestProviders>,
  );
}

const payButtons = () =>
  screen.queryAllByRole("button", { name: billingCopy.arrears.payNow });
const clabeButton = () =>
  screen.queryByRole("button", { name: billingCopy.paymentMethods.copyClabe });

describe("BillingSubscriptionPage · transferencia en revisión", () => {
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
      configured: true,
      bankName: "[BANCO]",
      beneficiary: "[BENEFICIARIO]",
      clabe: "000000000000000000",
    });
    mockGetTransferNotices.mockResolvedValue({
      enabled: true,
      notices: [NOTICE],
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

  it("todos avisados, sin tarjeta: en revisión, sin datos para pagar y el total no baja", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf(
        [
          { ...OCT, transferNotice: IN_REVIEW },
          { ...NOV, transferNotice: IN_REVIEW },
        ],
        NO_CARD,
      ),
    );
    renderPage();

    const block = await screen.findByTestId("billing-transfer-notice");
    expect(within(block).getByText("comprobante.pdf")).toBeInTheDocument();
    expect(screen.getAllByText("En revisión")).toHaveLength(2);
    expect(screen.getByTestId("billing-transfer-review")).toHaveTextContent(
      "Avisaste una transferencia por $5,180.56. No transfieras de nuevo:",
    );
    expect(screen.queryByText(/días de atraso/)).not.toBeInTheDocument();
    expect(payButtons()).toHaveLength(0);
    expect(clabeButton()).not.toBeInTheDocument();
    expect(screen.queryByText("[BANCO]")).not.toBeInTheDocument();
    expect(screen.getAllByText(/\$5,180\.56/).length).toBeGreaterThan(1);
    expect(
      screen.getByRole("button", { name: "Corregir aviso" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ya transferí" }),
    ).not.toBeInTheDocument();
  });

  it("todos avisados, con tarjeta activa: no se cobra y la tarjeta se puede cambiar", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf([
        { ...OCT, transferNotice: IN_REVIEW, collection: null },
        { ...NOV, transferNotice: IN_REVIEW, collection: null },
      ]),
    );
    renderPage();

    expect(
      await screen.findByText(
        "No cobraremos estos cargos a tu tarjeta mientras buscamos tu pago.",
      ),
    ).toBeInTheDocument();
    expect(payButtons()).toHaveLength(0);
    expect(clabeButton()).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).toBeInTheDocument();
  });

  it("uno de dos avisado: monto y concepto solo del otro", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf([{ ...OCT, transferNotice: IN_REVIEW }, NOV], NO_CARD),
    );
    mockGetTransferNotices.mockResolvedValue({
      enabled: true,
      notices: [{ ...NOTICE, totalCents: 259028 }],
    });
    renderPage();

    expect(
      await screen.findByText("1 transferencia en revisión"),
    ).toBeInTheDocument();
    expect(await screen.findByText("TLXC26110012")).toBeInTheDocument();
    expect(screen.queryByText("TLXC26100011")).not.toBeInTheDocument();
    const amountRow = screen
      .getByRole("button", { name: billingCopy.paymentMethods.copyAmount })
      .closest("li");
    expect(amountRow).toHaveTextContent("$2,590.28");
    expect(screen.getByTestId("billing-transfer-review")).toHaveTextContent(
      "Paga el resto con los datos de Cómo pagas.",
    );
    const paidMonthDue = formatDate(OCT.dueDate);
    expect(
      screen.queryByText(new RegExp(`Tu pago venció el ${paidMonthDue}`)),
    ).not.toBeInTheDocument();
  });

  it("uno de dos avisado, con tarjeta: solo el otro conserva su botón", async () => {
    mockGetArrears.mockResolvedValue(
      arrearsOf([{ ...OCT, transferNotice: IN_REVIEW }, NOV]),
    );
    renderPage();
    const line = await screen.findByTestId("billing-transfer-review");
    expect(payButtons()).toHaveLength(1);
    await screen.findByRole("button", {
      name: billingCopy.paymentMethods.viewTransferData,
    });
    expect(line).toHaveTextContent(/registre tu pago\.$/);
    expect(line).not.toHaveTextContent("Paga el resto");
  });

  it("uno de dos avisado, sin datos bancarios: no manda a buscarlos", async () => {
    mockGetBankTransfer.mockResolvedValue({
      configured: false,
      bankName: null,
      beneficiary: null,
      clabe: null,
    });
    mockGetArrears.mockResolvedValue(
      arrearsOf([{ ...OCT, transferNotice: IN_REVIEW }, NOV], NO_CARD),
    );
    renderPage();
    await screen.findByText(billingCopy.paymentMethods.descriptionTransfer);
    expect(screen.getByTestId("billing-transfer-review")).toHaveTextContent(
      /registre tu pago\.$/,
    );
  });

  it.each([
    ["con los datos bancarios listos", false],
    ["mientras cargan los datos bancarios", true],
  ])(
    "todo en revisión y con tarjeta, %s: no ofrece pagar por transferencia",
    async (_label, loading) => {
      if (loading) mockGetBankTransfer.mockReturnValue(new Promise(() => {}));
      mockGetArrears.mockResolvedValue(
        arrearsOf([{ ...NOV, transferNotice: IN_REVIEW }]),
      );
      renderPage();
      expect(
        await screen.findByText(
          "El cargo de cada mes se cobra solo a tu tarjeta.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/También puedes pagar por transferencia/),
      ).not.toBeInTheDocument();
    },
  );

  it("not_found: vuelve el botón y los datos, cerrados, incluyen el cargo", async () => {
    const user = userEvent.setup();
    const lost = {
      ...NOV,
      transferNotice: { id: "n-1", status: "not_found" as const },
    };
    mockGetTransferNotices.mockResolvedValue({
      enabled: true,
      notices: [{ ...NOTICE, status: "not_found" }],
    });
    mockGetArrears.mockResolvedValue(arrearsOf([lost]));
    const { unmount } = renderPage();
    await waitFor(() => expect(payButtons()).toHaveLength(1));
    unmount();

    mockGetArrears.mockResolvedValue(arrearsOf([lost], NO_CARD));
    renderPage();
    await user.click(
      await screen.findByRole("button", {
        name: billingCopy.paymentMethods.viewTransferData,
      }),
    );
    expect(screen.getByText("TLXC26110012")).toBeInTheDocument();
    expect(screen.queryByText("En revisión")).not.toBeInTheDocument();
  });

  it.each([
    ["SAAS_CHARGE_TRANSFER_IN_REVIEW", { transferNotice: IN_REVIEW }],
    ["SAAS_CHARGE_PAUSED", { paymentUnderReview: true }],
  ])(
    "409 %s al pagar en una pantalla atrasada: dice por qué y se actualiza",
    async (code, over) => {
      const user = userEvent.setup();
      mockPaySaasInvoice.mockRejectedValue(new ApiError("x", 409, code));
      mockGetArrears
        .mockResolvedValueOnce(arrearsOf([NOV]))
        .mockResolvedValue(arrearsOf([{ ...NOV, ...over }]));
      renderPage();
      await waitFor(() => expect(payButtons()).toHaveLength(1));
      const noticesBefore = mockGetTransferNotices.mock.calls.length;
      await user.click(payButtons()[0]!);

      expect(await screen.findByText("En revisión")).toBeInTheDocument();
      expect(mockToastError.mock.calls).toEqual([
        [
          code === "SAAS_CHARGE_PAUSED"
            ? "Estamos revisando un pago de este cargo. Por ahora no se cobrará a tu tarjeta."
            : "Este cargo tiene una transferencia en revisión.",
        ],
      ]);
      expect(mockGetTransferNotices.mock.calls.length).toBeGreaterThan(
        noticesBefore,
      );
      expect(payButtons()).toHaveLength(0);
      expect(
        screen.queryByText(billingCopy.arrears.notice.s4Title),
      ).not.toBeInTheDocument();
      expect(mockSyncSaasInvoicePayment).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["ya estaba avisado", true],
    ["se avisó con la pantalla abierta", false],
  ])(
    "al cambiar de tarjeta, un cargo que %s no pasa a Confirmando",
    async (_label, noticedBefore) => {
      const user = userEvent.setup();
      mockListPaymentMethods.mockResolvedValue([PM_DEFAULT, PM_OTHER]);
      const rejected = {
        ...COLLECTION_NONE,
        state: "new_card" as const,
        chargesOnCardUpdate: true,
        attemptedAt: "2026-12-01T18:00:00.000Z",
      };
      const noticed = {
        ...NOV,
        collection: rejected,
        transferNotice: IN_REVIEW,
      };
      mockGetArrears
        .mockResolvedValueOnce(
          arrearsOf([noticedBefore ? noticed : { ...noticed, transferNotice: null }]),
        )
        .mockResolvedValue(arrearsOf([noticed]));
      renderPage();
      const buttons = await screen.findAllByRole("button", {
        name: noticedBefore
          ? billingCopy.paymentMethods.manageCards
          : billingCopy.arrears.changeCard,
      });
      await user.click(buttons[0]!);
      await user.click(
        await screen.findByRole("button", {
          name: billingCopy.paymentMethods.setDefault,
        }),
      );
      await waitFor(() =>
        expect(mockToastSuccess).toHaveBeenCalledWith(
          billingCopy.paymentMethods.cardSaved,
        ),
      );
      expect(
        screen.queryByText(billingCopy.arrears.notice.s4Title),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    ["404", new ApiError("x", 404, "NOT_FOUND")],
    ["403", new ApiError("x", 403, "FORBIDDEN")],
    ["500", new ApiError("x", 500, "INTERNAL")],
  ])(
    "si la lista de avisos da %s, sigue en revisión y no muestra error",
    async (_label, error) => {
      mockGetTransferNotices.mockRejectedValue(error);
      mockGetArrears.mockResolvedValue(
        arrearsOf([{ ...NOV, transferNotice: IN_REVIEW }], NO_CARD),
      );
      renderPage();
      expect(await screen.findByText("En revisión")).toBeInTheDocument();
      await waitFor(() => expect(mockGetTransferNotices).toHaveBeenCalled());
      expect(screen.getByTestId("billing-transfer-review")).toHaveTextContent(
        "$2,590.28",
      );
      expect(
        screen.queryByTestId("billing-transfer-notice"),
      ).not.toBeInTheDocument();
      expect(clabeButton()).not.toBeInTheDocument();
      expect(mockToastError).not.toHaveBeenCalled();
    },
  );

  it("con el interruptor apagado, el aviso vivo se sigue viendo", async () => {
    mockGetTransferNotices.mockResolvedValue({
      enabled: false,
      notices: [NOTICE],
    });
    mockGetArrears.mockResolvedValue(
      arrearsOf([{ ...NOV, transferNotice: IN_REVIEW }], NO_CARD),
    );
    renderPage();
    expect(
      await screen.findByTestId("billing-transfer-notice"),
    ).toBeInTheDocument();
  });

  it("con la API anterior, la pantalla queda como hoy", async () => {
    mockGetTransferNotices.mockRejectedValue(
      new ApiError("x", 404, "NOT_FOUND"),
    );
    mockGetArrears.mockResolvedValue(arrearsOf([OCT, NOV], NO_CARD));
    renderPage();
    expect(await screen.findByText("TLXC26100011")).toBeInTheDocument();
    expect(screen.getByText(/25 días de atraso/)).toBeInTheDocument();
    expect(screen.queryByText("En revisión")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("billing-transfer-review"),
    ).not.toBeInTheDocument();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it.each([
    ["admin", true],
    ["accountant", true],
    ["manager", false],
  ])("%s pide los avisos: %s", async (role, asks) => {
    authState.user = { ...authState.user, role };
    mockGetArrears.mockResolvedValue(
      arrearsOf([{ ...NOV, transferNotice: IN_REVIEW }], NO_CARD),
    );
    renderPage();
    if (asks) {
      expect(
        await screen.findByTestId("billing-transfer-notice"),
      ).toBeInTheDocument();
    } else {
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(mockGetTransferNotices).not.toHaveBeenCalled();
    }
  });
});
