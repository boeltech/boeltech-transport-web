import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { getTodayString } from "@shared/utils/dateUtils";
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
const mockCreateNotice = vi.fn();
const mockCorrectNotice = vi.fn();
const mockWithdrawNotice = vi.fn();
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
    createTransferNotice: (input: unknown) => mockCreateNotice(input),
    correctTransferNotice: (input: unknown) => mockCorrectNotice(input),
    withdrawTransferNotice: (input: unknown) => mockWithdrawNotice(input),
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


const KEY = "2026120940014BMOV000041234567";
const RECEIPT = new File(["x"], "pago.pdf", { type: "application/pdf" });
const OLD_LINE = billingCopy.paymentMethods.alreadyTransferred;
const REPORT = "Ya transferí";
const CORRECT = "Corregir aviso";
const WITHDRAW = "Retirar aviso";

const ITEMS = [OCT, NOV].map((item) => ({
  id: item.id,
  folio: item.folio ?? null,
  periodKey: item.periodKey,
  amountCents: item.amountDueCents,
  pending: true,
}));

function serve(
  invoices: BillingArrearsInvoice[],
  options: {
    notices?: BillingTransferNotice[];
    enabled?: boolean;
    cardRail?: BillingArrears["cardRail"];
  } = {},
) {
  mockGetArrears.mockResolvedValue(
    arrearsOf(invoices, options.cardRail ?? NO_CARD),
  );
  mockGetTransferNotices.mockResolvedValue({
    enabled: options.enabled ?? true,
    notices: options.notices ?? [],
  });
}

const both = (transferNotice: BillingArrearsInvoice["transferNotice"]) => [
  { ...OCT, transferNotice },
  { ...NOV, transferNotice },
];

const button = (name: string) => screen.getByRole("button", { name });
const reportButton = () => screen.queryByRole("button", { name: REPORT });
const sheet = () => screen.findByTestId("billing-transfer-notice-sheet");
const sheetGone = () =>
  waitFor(() =>
    expect(
      screen.queryByTestId("billing-transfer-notice-sheet"),
    ).not.toBeInTheDocument(),
  );

async function openReport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: REPORT }));
  return sheet();
}

async function openCorrect(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: CORRECT }));
  return sheet();
}

/** El día 1 del mes en curso nunca es posterior a hoy. */
async function pickDate(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText("Fecha de la transferencia"));
  const calendar = document.querySelector<HTMLElement>(
    "[data-date-field-calendar]",
  )!;
  await user.click(within(calendar).getAllByText("1", { exact: true })[0]!);
}
const FIRST_DAY = `${getTodayString().slice(0, 8)}01`;

const typeKey = (user: ReturnType<typeof userEvent.setup>, key = KEY) =>
  user.type(screen.getByLabelText("Clave de rastreo"), key);

const upload = (file: File) =>
  fireEvent.change(screen.getByTestId("transfer-receipt-input"), {
    target: { files: [file] },
  });

describe("BillingSubscriptionPage · avisar, corregir y retirar", () => {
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
    mockCreateNotice.mockResolvedValue(NOTICE);
    mockCorrectNotice.mockResolvedValue(NOTICE);
    mockWithdrawNotice.mockResolvedValue(undefined);
  });

  describe("cuándo aparece «Ya transferí»", () => {
    it.each([
      ["interruptor apagado", () => serve([OCT, NOV], { enabled: false })],
      ...(["404", "403", "500"] as const).map(
        (status) =>
          [
            `la API responde ${status}`,
            () => {
              serve([OCT, NOV]);
              mockGetTransferNotices.mockRejectedValue(
                new ApiError("x", Number(status), "X"),
              );
            },
          ] as [string, () => void],
      ),
    ] as Array<[string, () => void]>)(
      "%s: queda como hoy",
      async (_label, setup) => {
        setup();
        renderPage();
        const receipt = await screen.findByRole("link", {
          name: billingCopy.paymentMethods.sendReceipt,
        });
        expect(receipt.closest("p")).toHaveTextContent(OLD_LINE);
        expect(reportButton()).not.toBeInTheDocument();
        expect(
          screen.queryByText(/Avísanos para no pagar de nuevo/),
        ).not.toBeInTheDocument();
        expect(mockToastError).not.toHaveBeenCalled();
      },
    );

    it("sin permiso no se piden avisos ni aparece el botón", async () => {
      serve([OCT, NOV]);
      authState.user = { ...authState.user, role: "manager" };
      renderPage();
      await screen.findByTestId("billing-no-commercial-access");
      expect(mockGetTransferNotices).not.toHaveBeenCalled();
      expect(reportButton()).not.toBeInTheDocument();
    });

    it("mientras carga no pinta la línea de hoy", async () => {
      serve([OCT, NOV]);
      mockGetTransferNotices.mockReturnValue(new Promise(() => {}));
      renderPage();
      await screen.findByText("[BANCO]");
      expect(
        screen.queryByRole("link", {
          name: billingCopy.paymentMethods.sendReceipt,
        }),
      ).not.toBeInTheDocument();
      expect(reportButton()).not.toBeInTheDocument();
    });

    it("por transferencia, reemplaza la línea de hoy", async () => {
      serve([OCT, NOV]);
      renderPage();
      expect(await screen.findByRole("button", { name: REPORT })).toBeVisible();
      expect(
        screen.getByText("¿Ya transferiste? Avísanos para no pagar de nuevo."),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", {
          name: billingCopy.paymentMethods.sendReceipt,
        }),
      ).not.toBeInTheDocument();
    });

    it("con tarjeta activa, sin abrir los datos", async () => {
      serve([OCT, NOV], { cardRail: { enabled: true, hasSavedCard: true } });
      renderPage();
      expect(await screen.findByRole("button", { name: REPORT })).toBeVisible();
      expect(screen.queryByText("[BANCO]")).not.toBeInTheDocument();
    });

    it("sin datos bancarios, junto a «Escribir a Boeltech»", async () => {
      serve([OCT, NOV]);
      mockGetBankTransfer.mockRejectedValue(new ApiError("x", 500, "X"));
      renderPage();
      const report = await screen.findByRole("button", { name: REPORT });
      const card = document.getElementById("como-pagas")!;
      expect(card).toContainElement(report);
      expect(
        await within(card).findByRole("link", { name: "Escribir a Boeltech" }),
      ).toBeInTheDocument();
    });

    it("pago con tarjeta en curso: no aparece", async () => {
      serve(
        [
          {
            ...NOV,
            collection: {
              ...COLLECTION_NONE,
              state: "confirming",
              waitingSince: "2026-12-10T16:00:00.000Z",
            },
          },
        ],
        { cardRail: { enabled: true, hasSavedCard: true } },
      );
      renderPage();
      await screen.findAllByText(billingCopy.arrears.confirmingPay);
      await waitFor(() => expect(mockGetTransferNotices).toHaveBeenCalled());
      expect(reportButton()).not.toBeInTheDocument();
    });

    it("con el interruptor apagado, un aviso vivo se corrige y se retira", async () => {
      const user = userEvent.setup();
      serve([{ ...OCT, transferNotice: IN_REVIEW }, NOV], {
        enabled: false,
        notices: [NOTICE],
      });
      renderPage();
      const panel = await openCorrect(user);
      expect(
        within(panel).getByRole("button", { name: WITHDRAW }),
      ).toBeInTheDocument();
      expect(reportButton()).not.toBeInTheDocument();
    });
  });

  describe("avisar", () => {
    it("abre con todo marcado y sin fecha; envía, actualiza y lleva el foco al aviso", async () => {
      const user = userEvent.setup();
      serve([OCT, NOV]);
      renderPage();
      const panel = await openReport(user);
      expect(
        within(panel).getByRole("heading", { name: "Avisar transferencia" }),
      ).toHaveFocus();
      const boxes = within(panel).getAllByRole("checkbox");
      expect(boxes).toHaveLength(2);
      for (const box of boxes) expect(box).toBeChecked();
      expect(screen.getByTestId("transfer-notice-total")).toHaveTextContent(
        "Total transferido $5,180.56",
      );
      expect(screen.getByTestId("transfer-notice-total")).toHaveAttribute(
        "aria-live",
        "polite",
      );

      await user.click(boxes[1]!);
      expect(screen.getByTestId("transfer-notice-total")).toHaveTextContent(
        "$2,590.28",
      );
      await user.click(boxes[1]!);
      await pickDate(user);
      await typeKey(user, KEY.toLowerCase());
      upload(RECEIPT);
      expect(screen.getByText("Comprobante elegido: pago.pdf")).toHaveAttribute(
        "role",
        "status",
      );
      mockCreateNotice.mockImplementation(async () => {
        serve(both(IN_REVIEW), { notices: [NOTICE] });
        return NOTICE;
      });
      await user.click(button("Enviar aviso"));
      await sheetGone();
      expect(mockCreateNotice).toHaveBeenCalledTimes(1);
      expect(mockCreateNotice).toHaveBeenCalledWith({
        invoiceIds: ["inv-oct", "inv-1"],
        paidOn: FIRST_DAY,
        trackingKey: KEY,
        receipt: RECEIPT,
        idempotencyKey: expect.any(String),
      });
      const status = screen.getByRole("status", {
        name: "Transferencia en revisión",
      });
      await waitFor(() => expect(status).toHaveFocus());
      expect(reportButton()).not.toBeInTheDocument();
    });

    it("si no se puede volver a leer, la página ya no pide pagar", async () => {
      const user = userEvent.setup();
      serve([OCT, NOV]);
      renderPage();
      await openReport(user);
      await pickDate(user);
      await typeKey(user);
      mockCreateNotice.mockImplementation(async () => {
        mockGetArrears.mockRejectedValue(new ApiError("x", 500, "X"));
        return { ...NOTICE, items: ITEMS };
      });
      await user.click(button("Enviar aviso"));
      await sheetGone();
      expect(screen.getAllByText("En revisión")).toHaveLength(2);
      expect(screen.queryByText("[BANCO]")).not.toBeInTheDocument();
    });

    it("dice lo que falta, enfoca el primer campo y no envía", async () => {
      const user = userEvent.setup();
      serve([OCT, NOV]);
      renderPage();
      await openReport(user);
      await user.click(button("Enviar aviso"));
      const date = screen.getByLabelText("Fecha de la transferencia");
      expect(date).toHaveFocus();
      expect(date).toHaveAccessibleDescription(
        "Elige la fecha de la transferencia.",
      );

      await pickDate(user);
      await user.click(button("Enviar aviso"));
      const missing = "Escribe la clave de rastreo o sube el comprobante.";
      expect(screen.getAllByText(missing)).toHaveLength(1);
      const key = screen.getByLabelText("Clave de rastreo");
      expect(key).toHaveFocus();
      expect(key).toHaveAccessibleDescription(new RegExp(missing));
      expect(key).toBeInvalid();
      expect(
        screen.getByRole("button", { name: /Subir comprobante/ }),
      ).toHaveAccessibleDescription(new RegExp(missing));

      for (const box of screen.getAllByRole("checkbox")) await user.click(box);
      await user.click(button("Enviar aviso"));
      expect(
        screen.getByRole("group", { name: "¿Qué cargos pagaste?" }),
      ).toHaveFocus();
      expect(screen.getByText("Marca al menos un cargo.")).toBeInTheDocument();
      expect(mockCreateNotice).not.toHaveBeenCalled();
    });

    it("rechaza un archivo que no sirve y conserva lo escrito", async () => {
      const user = userEvent.setup();
      serve([NOV]);
      renderPage();
      await openReport(user);
      await typeKey(user);
      upload(new File(["x"], "foto.webp", { type: "image/webp" }));
      const drop = await screen.findByRole("button", {
        name: /Subir comprobante/,
      });
      expect(drop).toHaveAccessibleDescription(
        /Usa un PDF, JPG o PNG de hasta 10 MB\./,
      );
      expect(drop).toHaveFocus();
      expect(screen.getByLabelText("Clave de rastreo")).toHaveValue(KEY);
    });

    it("el nombre del comprobante se lee completo y no va en atributos", async () => {
      const user = userEvent.setup();
      const name =
        "comprobante_de_transferencia_bancaria_diciembre_2026_v02.pdf";
      serve([NOV]);
      renderPage();
      const panel = await openReport(user);
      upload(new File(["x"], name, { type: "application/pdf" }));
      const text = within(panel).getByText(name);
      expect(text).not.toHaveClass("truncate");
      for (const node of document.querySelectorAll("*")) {
        for (const attribute of Array.from(node.attributes)) {
          expect(attribute.value).not.toContain(name);
        }
      }
    });

    it("doble clic: un solo envío", async () => {
      const user = userEvent.setup();
      serve([NOV]);
      renderPage();
      await openReport(user);
      await pickDate(user);
      await typeKey(user);
      mockCreateNotice.mockReturnValue(new Promise(() => {}));
      const send = button("Enviar aviso");
      const form = send.closest("form")!;
      fireEvent.submit(form);
      fireEvent.submit(form);
      await waitFor(() => expect(send).toBeDisabled());
      expect(send).toHaveAttribute("aria-busy", "true");
      expect(mockCreateNotice).toHaveBeenCalledTimes(1);
      await user.keyboard("{Escape}");
      expect(
        screen.getByTestId("billing-transfer-notice-sheet"),
      ).toBeInTheDocument();
    });

    it("corte de red: reintentar usa la misma llave; con un dato distinto, otra", async () => {
      const user = userEvent.setup();
      serve([NOV]);
      renderPage();
      await openReport(user);
      await pickDate(user);
      await typeKey(user);
      mockCreateNotice.mockRejectedValue(
        new ApiError("Error de conexión.", 0, "NETWORK_ERROR"),
      );
      await user.click(button("Enviar aviso"));
      const alert = await screen.findByText(
        "No pudimos enviar el aviso. Intenta de nuevo.",
      );
      expect(alert.closest('[role="alert"]')).toHaveFocus();
      expect(screen.getByLabelText("Clave de rastreo")).toHaveValue(KEY);
      await user.click(button("Enviar aviso"));
      await waitFor(() => expect(mockCreateNotice).toHaveBeenCalledTimes(2));
      await screen.findByText("No pudimos enviar el aviso. Intenta de nuevo.");
      await typeKey(user, "9");
      await user.click(button("Enviar aviso"));
      await waitFor(() => expect(mockCreateNotice).toHaveBeenCalledTimes(3));
      const keys = mockCreateNotice.mock.calls.map(
        ([input]) => (input as { idempotencyKey: string }).idempotencyKey,
      );
      expect(keys[1]).toBe(keys[0]);
      expect(keys[2]).not.toBe(keys[0]);
    });

    it("un cargo que ya no está pendiente se señala, y lo demás sigue", async () => {
      const user = userEvent.setup();
      serve([OCT, NOV]);
      renderPage();
      await openReport(user);
      await pickDate(user);
      await typeKey(user);
      mockCreateNotice.mockImplementationOnce(async () => {
        serve([NOV]);
        throw new ApiError("x", 409, "SAAS_TRANSFER_CHARGE_NOT_OPEN", {
          invoice_ids: ["inv-oct"],
        });
      });
      await user.click(button("Enviar aviso"));
      expect(
        await screen.findByText("Este cargo ya no está pendiente."),
      ).toBeInTheDocument();
      const [october, november] = screen.getAllByRole("checkbox");
      expect(october).toBeDisabled();
      expect(october).not.toBeChecked();
      expect(october).toHaveAccessibleDescription(
        "Este cargo ya no está pendiente.",
      );
      expect(november).toBeChecked();
      expect(screen.getByLabelText("Clave de rastreo")).toHaveValue(KEY);
      await user.click(button("Enviar aviso"));
      await sheetGone();
      expect(mockCreateNotice.mock.calls[1]?.[0]).toMatchObject({
        invoiceIds: ["inv-1"],
      });
    });

    it("se apagaron los avisos: lo dice, no reenvía y «Ya transferí» se va", async () => {
      const user = userEvent.setup();
      serve([NOV]);
      renderPage();
      await openReport(user);
      await pickDate(user);
      await typeKey(user);
      mockCreateNotice.mockImplementation(async () => {
        serve([NOV], { enabled: false });
        throw new ApiError("x", 409, "SAAS_TRANSFER_NOTICE_DISABLED");
      });
      await user.click(button("Enviar aviso"));
      const text = await screen.findByText(
        "Por ahora no se puede avisar desde aquí. Escríbenos.",
      );
      await waitFor(() =>
        expect(text.closest('[role="alert"]')).toHaveFocus(),
      );
      expect(button("Enviar aviso")).toBeDisabled();
      await user.click(button("Cancelar"));
      await sheetGone();
      expect(reportButton()).not.toBeInTheDocument();
      await waitFor(() =>
        expect(document.getElementById("como-pagas")).toHaveFocus(),
      );
    });

    it("cancelar regresa el foco a «Ya transferí»", async () => {
      const user = userEvent.setup();
      serve([NOV]);
      renderPage();
      const opener = await screen.findByRole("button", { name: REPORT });
      opener.focus();
      await user.keyboard("{Enter}");
      await sheet();
      await user.keyboard("{Escape}");
      await sheetGone();
      await waitFor(() => expect(button(REPORT)).toHaveFocus());
      expect(mockCreateNotice).not.toHaveBeenCalled();
    });

    it("uno no encontrado y otro sin aviso: solo ofrece el segundo", async () => {
      const user = userEvent.setup();
      serve(
        [{ ...OCT, transferNotice: { id: "n-1", status: "not_found" } }, NOV],
        {
          notices: [{ ...NOTICE, status: "not_found", totalCents: 259028 }],
        },
      );
      renderPage();
      await user.click(
        await screen.findByRole("button", {
          name: billingCopy.paymentMethods.viewTransferData,
        }),
      );
      expect(
        screen.getByText(
          "Incluye octubre 2026, que avisaste y no encontramos. Si ya lo transferiste, corrige el aviso antes de pagar.",
        ),
      ).toBeInTheDocument();
      const review = screen.getByTestId("billing-transfer-review");
      expect(review).toHaveTextContent(
        "No encontramos tu transferencia de $2,590.28 de octubre 2026. Antes de pagar, revisa tu aviso en Cómo pagas.",
      );
      expect(
        screen.queryByText(/Paga por transferencia con los datos/),
      ).not.toBeInTheDocument();
      const panel = await openReport(user);
      expect(within(panel).getAllByRole("checkbox")).toHaveLength(1);
      expect(within(panel).getByText("Noviembre 2026")).toBeInTheDocument();
      expect(
        within(panel).getByText(
          "¿También transferiste octubre 2026? No lo avises aquí: usa «Corregir aviso» y marca ahí todos los cargos que pagaste.",
        ),
      ).toBeInTheDocument();
    });
  });

  describe("corregir", () => {
    const LIVE = { ...NOTICE, version: 4, items: ITEMS };

    it("abre con lo enviado y conserva el comprobante", async () => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      const panel = await openCorrect(user);
      expect(within(panel).getByText("184 KB")).toBeInTheDocument();
      expect(screen.getByLabelText("Clave de rastreo")).toHaveValue(KEY);
      await user.click(button("Guardar cambios"));
      await sheetGone();
      expect(mockCorrectNotice).toHaveBeenCalledWith({
        noticeId: "n-1",
        expectedVersion: 4,
        receiptAction: "keep",
        receipt: null,
        invoiceIds: ["inv-oct", "inv-1"],
        paidOn: "2026-12-09",
        trackingKey: KEY,
        idempotencyKey: expect.any(String),
      });
    });

    it("cambiar el comprobante manda el nuevo", async () => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      await openCorrect(user);
      await user.click(button("Quitar comprobante"));
      expect(screen.getByText("Comprobante quitado")).toBeInTheDocument();
      upload(RECEIPT);
      await user.click(button("Guardar cambios"));
      await sheetGone();
      expect(mockCorrectNotice.mock.calls[0]?.[0]).toMatchObject({
        receiptAction: "replace",
        receipt: RECEIPT,
      });
    });

    it("quitarlo: con clave se manda; sin clave, falta algo y no se envía", async () => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      await openCorrect(user);
      await user.click(button("Quitar comprobante"));
      await user.clear(screen.getByLabelText("Clave de rastreo"));
      await user.click(button("Guardar cambios"));
      expect(
        screen.getByText("Escribe la clave de rastreo o sube el comprobante."),
      ).toBeInTheDocument();
      expect(mockCorrectNotice).not.toHaveBeenCalled();
      await typeKey(user);
      await user.click(button("Guardar cambios"));
      await sheetGone();
      expect(mockCorrectNotice.mock.calls[0]?.[0]).toMatchObject({
        receiptAction: "remove",
        receipt: null,
      });
    });

    it("no encontrado: acción principal, datos cerrados y «Enviar de nuevo»", async () => {
      const user = userEvent.setup();
      serve(both({ id: "n-1", status: "not_found" }), {
        notices: [
          {
            ...LIVE,
            status: "not_found",
            responseMessage: "No aparece en el banco con esa clave.",
          },
        ],
      });
      renderPage();
      expect(
        await screen.findByText("No aparece en el banco con esa clave."),
      ).toBeInTheDocument();
      expect(
        await screen.findByText("Pagas por transferencia."),
      ).toBeInTheDocument();
      expect(screen.queryByText("[BANCO]")).not.toBeInTheDocument();
      expect(reportButton()).not.toBeInTheDocument();
      const panel = await openCorrect(user);
      expect(button("Enviar de nuevo")).toBeInTheDocument();
      expect(
        within(panel).queryByRole("button", { name: WITHDRAW }),
      ).not.toBeInTheDocument();
      mockCorrectNotice.mockRejectedValue(new ApiError("x", 500, "X"));
      await user.click(button("Enviar de nuevo"));
      expect(
        await screen.findByText("No pudimos enviar el aviso. Intenta de nuevo."),
      ).toBeInTheDocument();
    });

    it("no encontrado con tarjeta: no invita a pagar por transferencia", async () => {
      serve(both({ id: "n-1", status: "not_found" }), {
        notices: [{ ...LIVE, status: "not_found", cardWillResume: true }],
        cardRail: { enabled: true, hasSavedCard: true },
      });
      renderPage();
      expect(
        await screen.findByText(
          "El cargo de cada mes se cobra solo a tu tarjeta.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/^Volveremos a cobrar estos cargos a tu tarjeta\./),
      ).toBeInTheDocument();
    });

    it("otro monto: el dinero ya llegó, así que no se retira", async () => {
      const user = userEvent.setup();
      serve(both({ id: "n-1", status: "other_amount" }), {
        notices: [
          { ...LIVE, status: "other_amount", receivedAmountCents: 500000 },
        ],
      });
      renderPage();
      const panel = await openCorrect(user);
      expect(
        within(panel).getByText(
          "Recibimos $5,000.00. Marca los cargos que pagaste con ese dinero.",
        ),
      ).toBeInTheDocument();
      expect(
        within(panel).queryByRole("button", { name: WITHDRAW }),
      ).not.toBeInTheDocument();
      mockCorrectNotice.mockRejectedValue(new ApiError("x", 500, "X"));
      await user.click(button("Guardar cambios"));
      expect(
        await screen.findByText(
          "No pudimos guardar los cambios. Intenta de nuevo.",
        ),
      ).toBeInTheDocument();
    });

    it.each([
      ["registered", "Tu pago ya quedó registrado. No hace falta corregir el aviso."],
      ["closed", "Cerramos este aviso sin registrar un pago. Escríbenos antes de transferir de nuevo."],
    ])("ya resuelto (%s): muestra el texto de la API", async (status, text) => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      await openCorrect(user);
      mockCorrectNotice.mockRejectedValue(
        new ApiError(text, 409, "SAAS_TRANSFER_NOTICE_RESOLVED", { status }),
      );
      const before = mockGetArrears.mock.calls.length;
      await user.click(button("Guardar cambios"));
      expect(await screen.findByText(text)).toBeInTheDocument();
      await waitFor(() => expect(button("Guardar cambios")).toBeDisabled());
      expect(mockGetArrears.mock.calls.length).toBeGreaterThan(before);
    });
  });

  describe("retirar", () => {
    const LIVE = { ...NOTICE, version: 4, items: ITEMS, cardWillResume: true };

    async function openWithdraw(user: ReturnType<typeof userEvent.setup>) {
      await openCorrect(user);
      await user.click(button(WITHDRAW));
      return screen.findByRole("alertdialog");
    }

    it("pide confirmar, retira y lleva el foco a «Ya transferí»", async () => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      const dialog = await openWithdraw(user);
      expect(dialog).toHaveTextContent(
        "Úsalo solo si no hiciste la transferencia. Los cargos vuelven a quedar por pagar. El cobro automático a tu tarjeta se reanuda.",
      );
      expect(
        within(dialog).getByRole("button", { name: "Conservar aviso" }),
      ).toHaveFocus();
      mockWithdrawNotice.mockImplementation(async () => serve([OCT, NOV]));
      await user.click(within(dialog).getByRole("button", { name: WITHDRAW }));
      await sheetGone();
      expect(mockWithdrawNotice).toHaveBeenCalledWith({
        noticeId: "n-1",
        expectedVersion: 4,
      });
      await waitFor(() => expect(button(REPORT)).toHaveFocus());
    });

    it("«Conservar aviso» regresa a la hoja", async () => {
      const user = userEvent.setup();
      serve([{ ...NOV, transferNotice: IN_REVIEW }], {
        notices: [{ ...LIVE, items: [ITEMS[1]!], cardWillResume: false }],
      });
      renderPage();
      const dialog = await openWithdraw(user);
      expect(dialog).toHaveTextContent(
        "Úsalo solo si no hiciste la transferencia. El cargo vuelve a quedar por pagar.",
      );
      expect(dialog).not.toHaveTextContent("cobro automático");
      await user.click(
        within(dialog).getByRole("button", { name: "Conservar aviso" }),
      );
      await waitFor(() => expect(button(WITHDRAW)).toHaveFocus());
      expect(mockWithdrawNotice).not.toHaveBeenCalled();
    });

    it("si falla, lo dice ahí; si el aviso cambió, en la hoja", async () => {
      const user = userEvent.setup();
      serve(both(IN_REVIEW), { notices: [LIVE] });
      renderPage();
      const dialog = await openWithdraw(user);
      const confirm = within(dialog).getByRole("button", { name: WITHDRAW });
      mockWithdrawNotice.mockRejectedValueOnce(new ApiError("x", 500, "X"));
      await user.click(confirm);
      expect(
        await within(dialog).findByText(
          "No pudimos retirar el aviso. Intenta de nuevo.",
        ),
      ).toBeInTheDocument();
      mockWithdrawNotice.mockRejectedValueOnce(
        new ApiError("x", 409, "SAAS_TRANSFER_NOTICE_CHANGED", {}),
      );
      await user.click(confirm);
      const text = await screen.findByText(
        "Este aviso cambió mientras lo tenías abierto. Revísalo antes de continuar.",
      );
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
      await waitFor(() =>
        expect(text.closest('[role="alert"]')).toHaveFocus(),
      );
      expect(button("Guardar cambios")).toBeDisabled();
    });
  });

  describe("pagar un cargo no encontrado", () => {
    const CARD = { enabled: true, hasSavedCard: true };
    const NOT_FOUND = { id: "n-1", status: "not_found" } as const;
    const PAY = billingCopy.arrears.payNow;
    const missing = {
      ...NOTICE,
      items: ITEMS,
      status: "not_found" as const,
      cardWillResume: true,
    };
    const payButtons = () => screen.findAllByRole("button", { name: PAY });

    it("pide confirmar, con el foco en «Revisar aviso», y ningún botón es sólido", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: [missing], cardRail: CARD });
      renderPage();
      const buttons = await payButtons();
      expect(buttons).toHaveLength(2);
      for (const item of buttons) expect(item).not.toHaveClass("bg-primary");
      await user.click(buttons[0]!);
      const dialog = await screen.findByRole("alertdialog", {
        name: "¿Pagar octubre 2026 con tu tarjeta?",
      });
      expect(dialog).toHaveTextContent(
        "Avisaste una transferencia de este cargo y no la encontramos. Si ya la hiciste, corrige el aviso: si pagas ahora, pagarías dos veces.",
      );
      expect(
        within(dialog).getByRole("button", { name: "Revisar aviso" }),
      ).toHaveFocus();
      expect(mockPaySaasInvoice).not.toHaveBeenCalled();
    });

    it("confirmar cobra una sola vez, también con doble clic", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: [missing], cardRail: CARD });
      renderPage();
      await user.click((await payButtons())[0]!);
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: PAY });
      act(() => {
        confirm.click();
        confirm.click();
      });
      await waitFor(() =>
        expect(mockSyncSaasInvoicePayment).toHaveBeenCalled(),
      );
      expect(mockPaySaasInvoice).toHaveBeenCalledTimes(1);
      expect(mockPaySaasInvoice).toHaveBeenCalledWith("inv-oct");
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("«Revisar aviso» no cobra y lleva al aviso en «Cómo pagas»", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: [missing], cardRail: CARD });
      renderPage();
      await user.click((await payButtons())[0]!);
      await user.click(
        await screen.findByRole("button", { name: "Revisar aviso" }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("status", {
            name: "No encontramos tu transferencia",
          }),
        ).toHaveFocus(),
      );
      expect(mockPaySaasInvoice).not.toHaveBeenCalled();
    });

    it("Escape no cobra y regresa el foco al botón", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: [missing], cardRail: CARD });
      renderPage();
      const [first] = await payButtons();
      await user.click(first!);
      await screen.findByRole("alertdialog");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(first).toHaveFocus());
      expect(mockPaySaasInvoice).not.toHaveBeenCalled();
    });

    it("un cargo sin aviso se cobra sin preguntar", async () => {
      const user = userEvent.setup();
      serve([{ ...OCT, transferNotice: NOT_FOUND }, NOV], {
        notices: [missing],
        cardRail: CARD,
      });
      renderPage();
      await user.click((await payButtons())[1]!);
      await waitFor(() =>
        expect(mockPaySaasInvoice).toHaveBeenCalledWith("inv-1"),
      );
      expect(mockPaySaasInvoice).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("confirmar con el banco un cargo no encontrado también pregunta", async () => {
      const user = userEvent.setup();
      serve(
        [
          {
            ...OCT,
            transferNotice: NOT_FOUND,
            collection: { ...COLLECTION_NONE, state: "authentication" },
          },
        ],
        { notices: [missing], cardRail: CARD },
      );
      renderPage();
      await user.click(
        await screen.findByRole("button", {
          name: billingCopy.arrears.confirmPay,
        }),
      );
      const dialog = await screen.findByRole("alertdialog", {
        name: "¿Pagar octubre 2026 con tu tarjeta?",
      });
      expect(
        within(dialog).queryByRole("button", { name: PAY }),
      ).not.toBeInTheDocument();
      expect(mockPaySaasInvoice).not.toHaveBeenCalled();
      await user.click(
        within(dialog).getByRole("button", { name: "Confirmar pago" }),
      );
      await waitFor(() => expect(mockPaySaasInvoice).toHaveBeenCalledTimes(1));
      expect(mockPaySaasInvoice).toHaveBeenCalledWith("inv-oct");
    });

    it("el texto bajo la tabla lleva a «Cómo pagas»", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: [missing], cardRail: CARD });
      renderPage();
      const review = await screen.findByTestId("billing-transfer-review");
      await user.click(within(review).getByRole("link", { name: "Cómo pagas" }));
      expect(document.getElementById("como-pagas")).toHaveFocus();
    });
  });

  describe("frases que no invitan a pagar un cargo no encontrado", () => {
    const NOT_FOUND = { id: "n-1", status: "not_found" } as const;
    const lost = [{ ...NOTICE, items: ITEMS, status: "not_found" as const }];
    const CARD = { enabled: true, hasSavedCard: true };
    const DATA = billingCopy.paymentMethods.viewTransferData;

    it("los datos dicen que incluyen lo no encontrado, sin «Una sola transferencia»", async () => {
      const user = userEvent.setup();
      serve(both(NOT_FOUND), { notices: lost });
      renderPage();
      await user.click(await screen.findByRole("button", { name: DATA }));
      expect(
        screen.getByText(
          "Incluye octubre y noviembre 2026, que avisaste y no encontramos. Si ya los transferiste, corrige el aviso antes de pagar.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(billingCopy.paymentMethods.oneTransfer(2)),
      ).not.toBeInTheDocument();
    });

    it("sin datos bancarios solo dice «Pagas por transferencia.»", async () => {
      serve(both(NOT_FOUND), {
        notices: lost,
        cardRail: { enabled: false, hasSavedCard: true },
      });
      mockGetBankTransfer.mockRejectedValue(new ApiError("x", 500, "X"));
      renderPage();
      expect(
        await screen.findByText("Pagas por transferencia."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(billingCopy.paymentMethods.descriptionTransferSaved),
      ).not.toBeInTheDocument();
    });

    it.each([
      [
        "no encontrado",
        NOT_FOUND,
        "El pago con tarjeta no está disponible para esta cuenta.",
      ],
      ["sin aviso", null, billingCopy.arrears.payCardRailOff],
    ])("tarjeta no disponible al pagar, %s", async (_label, ref, text) => {
      const user = userEvent.setup();
      serve([{ ...OCT, transferNotice: ref }], {
        notices: ref ? lost : [],
        cardRail: CARD,
      });
      mockPaySaasInvoice.mockRejectedValue(
        new ApiError("x", 409, "SAAS_CARD_RAIL_NOT_ENABLED"),
      );
      renderPage();
      const pay = billingCopy.arrears.payNow;
      await user.click(await screen.findByRole("button", { name: pay }));
      if (ref) {
        const dialog = await screen.findByRole("alertdialog");
        await user.click(within(dialog).getByRole("button", { name: pay }));
      }
      await waitFor(() => expect(mockToastError).toHaveBeenCalledWith(text));
    });

    it("quien solo consulta puede corregir el aviso, como dice la alerta", async () => {
      const user = userEvent.setup();
      authState.user = { ...authState.user, role: "accountant" };
      serve(
        [
          {
            ...OCT,
            transferNotice: NOT_FOUND,
            collection: { ...COLLECTION_NONE, state: "new_card" },
          },
        ],
        { notices: lost, cardRail: CARD },
      );
      renderPage();
      expect(
        await screen.findByText(
          "Si ya transferiste, corrige el aviso. Si no, pide a un administrador que pague.",
        ),
      ).toBeInTheDocument();
      await openCorrect(user);
      expect(button("Enviar de nuevo")).toBeEnabled();
    });

    it.each([
      ["apagados y sin avisos: como hoy", { enabled: false }, null, true],
      ["encendidos", { enabled: true }, null, false],
      [
        "apagados con un aviso vivo",
        { enabled: false, notices: lost },
        NOT_FOUND,
        false,
      ],
    ])(
      "renglón de «Ver datos para transferir», %s",
      async (_label, options, ref, inline) => {
        serve([{ ...OCT, transferNotice: ref }], { ...options, cardRail: CARD });
        renderPage();
        const toggle = await screen.findByRole("button", { name: DATA });
        await waitFor(() =>
          expect(toggle).toHaveClass(inline ? "inline-flex" : "w-fit"),
        );
        await screen.findByRole("button", { name: "Cambiar tarjeta" });
        if (inline) {
          expect(toggle.className).toBe(
            "inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-foreground sm:min-h-8",
          );
        }
      },
    );
  });

  describe("cambiar de tarjeta con un cargo no encontrado", () => {
    const NOT_FOUND = { id: "n-1", status: "not_found" } as const;
    const charges = (
      state: BillingCollection["state"],
      chargesOnCardUpdate = true,
    ): BillingCollection => ({
      ...COLLECTION_NONE,
      state,
      chargesOnCardUpdate,
    });

    async function openCards(invoices: BillingArrearsInvoice[]) {
      const user = userEvent.setup();
      mockListPaymentMethods.mockResolvedValue([
        PM_DEFAULT,
        { ...PM_DEFAULT, id: "pm_2", last4: "5555", isDefault: false },
      ]);
      serve(invoices, {
        notices: [{ ...NOTICE, items: ITEMS, status: "not_found" }],
        cardRail: { enabled: true, hasSavedCard: true },
      });
      renderPage();
      await screen.findByText("No encontramos tu transferencia");
      await user.click(
        (await screen.findAllByRole("button", { name: "Cambiar tarjeta" }))[0]!,
      );
      const cards = await screen.findByTestId("billing-manage-cards-sheet");
      return { user, cards };
    }

    it("avisa antes de «Usar por defecto», que sí cambia la tarjeta", async () => {
      const { user, cards } = await openCards([
        { ...OCT, transferNotice: NOT_FOUND, collection: charges("retry") },
      ]);
      const warning = within(cards).getByRole("note");
      expect(warning).toHaveTextContent(
        "Al guardar o elegir otra tarjeta intentaremos cobrar octubre 2026, que avisaste y no encontramos. Si ya lo transferiste, corrige el aviso antes.",
      );
      const choose = await within(cards).findByRole("button", {
        name: "Usar por defecto",
      });
      expect(
        warning.compareDocumentPosition(choose) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        within(cards).getByRole("button", { name: "Agregar tarjeta" }),
      ).toBeInTheDocument();
      await user.click(choose);
      await waitFor(() =>
        expect(mockSetDefaultPaymentMethod).toHaveBeenCalledWith("pm_2"),
      );
    });

    it("nombra todos los meses que se cobrarían", async () => {
      const { cards } = await openCards([
        { ...OCT, transferNotice: NOT_FOUND, collection: charges("retry") },
        {
          ...NOV,
          transferNotice: NOT_FOUND,
          collection: charges("authentication"),
        },
      ]);
      expect(within(cards).getByRole("note")).toHaveTextContent(
        "Al guardar o elegir otra tarjeta intentaremos cobrar octubre y noviembre 2026, que avisaste y no encontramos. Si ya los transferiste, corrige el aviso antes.",
      );
    });

    it("no sale si solo se cobraría un cargo sin aviso", async () => {
      const { cards } = await openCards([
        { ...OCT, transferNotice: NOT_FOUND },
        { ...NOV, collection: charges("retry") },
      ]);
      expect(within(cards).queryByRole("note")).not.toBeInTheDocument();
    });

    it("no sale si cambiar la tarjeta no cobra", async () => {
      const { cards } = await openCards([
        {
          ...OCT,
          transferNotice: NOT_FOUND,
          collection: charges("retry", false),
        },
      ]);
      expect(within(cards).queryByRole("note")).not.toBeInTheDocument();
    });
  });

  describe("última línea de «Saldo pendiente»", () => {
    const NOT_FOUND = { id: "n-1", status: "not_found" } as const;
    const OLD_OCT = { ...OCT, dueDate: "2020-11-16T05:59:59.999Z" };
    const line = async () =>
      within(await screen.findByTestId("billing-arrears-card")).findByText(
        /^Puedes seguir operando/,
      );

    it("todo no encontrado: no pide regularizar", async () => {
      serve(
        [
          { ...OLD_OCT, transferNotice: NOT_FOUND },
          { ...NOV, transferNotice: NOT_FOUND },
        ],
        { notices: [{ ...NOTICE, status: "not_found", items: ITEMS }] },
      );
      renderPage();
      expect(await line()).toHaveTextContent(
        /^Puedes seguir operando y facturando con normalidad\.$/,
      );
      expect(screen.queryByText(/regularízalo/)).not.toBeInTheDocument();
    });

    it("con otro cargo sin aviso, usa solo la fecha de ese cargo", async () => {
      serve(
        [
          { ...OLD_OCT, transferNotice: NOT_FOUND },
          { ...NOV, dueDate: "2021-03-16T05:59:59.999Z" },
        ],
        { notices: [{ ...NOTICE, status: "not_found" }] },
      );
      renderPage();
      expect(await line()).toHaveTextContent(
        "Tu pago venció el 15 mar 2021; regularízalo lo antes posible.",
      );
    });
  });

  it("«Llegó otro monto»: «Escribir a Boeltech» sale una vez en «Cómo pagas»", async () => {
    serve(both({ id: "n-1", status: "other_amount" }), {
      notices: [
        {
          ...NOTICE,
          items: ITEMS,
          status: "other_amount",
          receivedAmountCents: 500000,
        },
      ],
    });
    renderPage();
    await screen.findByText("Llegó otro monto");
    expect(
      within(document.getElementById("como-pagas")!).getAllByRole("link", {
        name: "Escribir a Boeltech",
      }),
    ).toHaveLength(1);
  });

  describe("pago vencido mientras no se conoce el saldo", () => {
    /** «Pago pendiente» también es el estado del plan: se busca el aviso. */
    const pastDue = () =>
      screen
        .queryAllByRole("alert")
        .filter((item) =>
          item.textContent?.includes(billingCopy.notices.pastDue.title),
        );

    beforeEach(() => {
      mockGetSubscription.mockResolvedValue({ ...SUB, status: "past_due" });
    });

    it("no sale hasta que atrasos responde", async () => {
      serve([OCT]);
      let answer: (value: BillingArrears) => void = () => {};
      mockGetArrears.mockReturnValue(
        new Promise<BillingArrears>((resolve) => {
          answer = resolve;
        }),
      );
      renderPage();
      await screen.findByText(/^Operación Esencial/);
      expect(pastDue()).toHaveLength(0);
      answer(arrearsOf([], NO_CARD));
      await waitFor(() => expect(pastDue()).toHaveLength(1));
    });

    it.each([
      ["con un aviso en revisión, no sale", [NOTICE], false],
      [
        "con un aviso no encontrado, no sale",
        [{ ...NOTICE, status: "not_found" as const }],
        false,
      ],
      ["sin avisos, sale como hoy", [], true],
    ])("si atrasos falla, %s", async (_label, notices, shown) => {
      serve([OCT], { notices });
      mockGetArrears.mockRejectedValue(new ApiError("x", 500, "X"));
      renderPage();
      await screen.findByText(/^Operación Esencial/);
      if (shown) {
        await waitFor(() => expect(pastDue()).toHaveLength(1));
      } else {
        await waitFor(() => expect(mockGetTransferNotices).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(pastDue()).toHaveLength(0);
      }
    });
  });
});
