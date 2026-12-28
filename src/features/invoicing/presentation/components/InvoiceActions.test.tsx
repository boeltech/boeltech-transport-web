import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { TooltipProvider } from "@shared/ui/tooltip";
import type { ConsultPacResult, Invoice } from "@features/invoicing/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";
import { InvoiceActions } from "./InvoiceActions";
import { invoicingCopy } from "../copy/invoicingCopy";

const mockHasPermission = vi.fn();
const mockUseRole = vi.fn(() => "accountant");
const fiscalSheetsMock = {
  requestStamp: vi.fn(),
  retryStamp: vi.fn(),
  isStamping: false,
  isStampBusy: false,
  sheets: null as null,
};

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
  }),
  useRole: () => mockUseRole(),
}));

let fiscalOptions: { getStampErrorDescription?: (error: unknown) => string } = {};

vi.mock("@features/trips/presentation/components/trip-fiscal", () => ({
  useTripFiscalSheets: (options: typeof fiscalOptions) => {
    fiscalOptions = options;
    return fiscalSheetsMock;
  },
  describeStampApiError: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
}));

const mockUseInvoice = vi.fn(() => ({
  data: undefined as { status?: string; activeReplacement?: unknown } | undefined,
}));

vi.mock("@features/invoicing/application", () => ({
  useDeleteInvoice: () => ({ mutate: vi.fn(), isPending: false }),
  useTripRateOnDelete: () => ({
    tripId: "trip-1",
    currentRate: 2_000,
    previousRate: 20_000,
    willRestore: true,
    reason: "restored",
  }),
  useRegisterPayment: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelInvoice: () => ({ mutate: vi.fn(), isPending: false }),
  useSubstituteStampedInvoice: () => ({ mutate: vi.fn(), isPending: false }),
  useResumeSubstitutionCancel: () => ({ mutate: vi.fn(), isPending: false }),
  useInvoice: (...args: unknown[]) => mockUseInvoice(...args),
  useOpenInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
  useDownloadInvoiceXml: () => ({ mutate: vi.fn(), isPending: false }),
  useInvoiceSendRecipients: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSendInvoice: () => ({ mutate: vi.fn(), isPending: false }),
}));

const mockUseTrip = vi.fn(() => ({
  data: undefined as { operationalOutcome?: string } | undefined,
}));

vi.mock("@features/trips/application", () => ({
  useTrip: (...args: unknown[]) => mockUseTrip(...args),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({
      toast: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
      promise: vi.fn(),
      dismiss: vi.fn(),
    }),
  };
});

vi.mock("./SubstituteInvoiceSheet", () => ({
  SubstituteInvoiceSheet: ({
    open,
  }: {
    open: boolean;
  }) =>
    open ? (
      <div role="dialog" aria-label="Sustituir factura">
        Substitute sheet open
      </div>
    ) : null,
}));

vi.mock("./ResumeSubstitutionCancelDialog", () => ({
  ResumeSubstitutionCancelDialog: ({
    open,
    mode = "resume",
  }: {
    open: boolean;
    mode?: "resume" | "update";
  }) =>
    open ? (
      <div
        role="dialog"
        aria-label={
          mode === "update"
            ? "Actualizar estado de la cancelación"
            : "Reintentar cancelación del original"
        }
      >
        Resume cancel dialog open
      </div>
    ) : null,
}));

vi.mock("./CancelInvoiceDialog", () => ({
  CancelInvoiceDialog: ({
    open,
  }: {
    open: boolean;
  }) =>
    open ? (
      <div role="dialog" aria-label="Cancelar factura">
        Cancel dialog open
      </div>
    ) : null,
}));

vi.mock("@features/finance/presentation/components", async () => {
  const actual = await vi.importActual<
    typeof import("@features/finance/presentation/components")
  >("@features/finance/presentation/components");
  return {
    ...actual,
    FinanceDispatchConfirmSheet: ({
      open,
    }: {
      open: boolean;
    }) =>
      open ? (
        <div role="dialog" aria-label="Enviar factura por correo">
          Send dialog open
        </div>
      ) : null,
  };
});

vi.mock("@features/finance/application", async () => {
  const actual = await vi.importActual<
    typeof import("@features/finance/application")
  >("@features/finance/application");
  return {
    ...actual,
    buildRegisterCollectionPath: vi.fn(
      (params: {
        channel: string;
        invoiceId?: string | null;
        receiverRfc?: string | null;
      }) =>
        `/finance/collections/new?channel=${params.channel}&invoiceId=${params.invoiceId ?? ""}&receiverRfc=${params.receiverRfc ?? ""}`,
    ),
  };
});

function buildInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    tenantId: "tenant-1",
    serie: "A",
    folio: 100,
    cfdiUuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
    invoiceType: "ingreso",
    parentInvoiceId: null,
    activeReplacement: null,
    issuerRfc: "AAA010101AAA",
    issuerName: "Emisor",
    issuerTaxRegime: "601",
    issueLocation: "26015",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente",
    cfdiUsage: "S01",
    receiverTaxRegime: "616",
    receiverPostalCode: "26015",
    issuedAt: "2026-06-01T12:00:00.000Z",
    paymentForm: "03",
    paymentMethod: "PUE",
    currency: "MXN",
    exchangeRate: 1,
    subtotal: 1000,
    discount: 0,
    totalTax: 160,
    retainedTax: 0,
    total: 1160,
    status: "stamped",
    satCancellationStatus: "none",
    satCancellationMessage: null,
    satCancellationUpdatedAt: null,
    pacProvider: "finkok",
    xmlContent: "<xml/>",
    hasStampedXml: true,
    qrCode: null,
    pdfUrl: null,
    stampedAt: "2026-06-01T12:05:00.000Z",
    dispatchSentAt: null,
    cancelledAt: null,
    cancellationReason: null,
    cancellationCode: null,
    replacementCfdiUuid: null,
    notes: null,
    customerNotes: null,
    trips: [],
    concepts: [],
    payments: [],
    totalPaid: 0,
    balanceDue: 1160,
    canSubstituteInvoice: false,
    canCancelInvoice: undefined,
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-01T12:05:00.000Z",
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin",
    updatedByName: "Admin",
    ...overrides,
  };
}

function renderActions(
  invoice: Invoice,
  options?: {
    openResumeCancelRequestKey?: number;
    omitSubstituteFromHeader?: boolean;
    consultPacResult?: ConsultPacResult | null;
    onStampingChange?: (stamping: boolean) => void;
    stampDisabledReason?: string | null;
  },
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter>
          <InvoiceActions
            variant="buttons"
            invoiceId={invoice.id}
            invoiceSerie={invoice.serie}
            invoiceFolio={invoice.folio}
            invoiceStatus={invoice.status}
            fullInvoice={invoice}
            openResumeCancelRequestKey={options?.openResumeCancelRequestKey}
            omitSubstituteFromHeader={options?.omitSubstituteFromHeader}
            consultPacResult={options?.consultPacResult}
            onStampingChange={options?.onStampingChange}
            stampDisabledReason={options?.stampDisabledReason}
          />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const actionsCopy = invoicingCopy.detail.actions;

async function openMoreMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", {
      name: new RegExp(actionsCopy.moreActions, "i"),
    }),
  );
}

async function openDownloadMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", {
      name: new RegExp(actionsCopy.downloadMenu, "i"),
    }),
  );
}

describe("InvoiceActions register payment visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fiscalSheetsMock.isStamping = false;
    fiscalSheetsMock.isStampBusy = false;
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "delete",
    );
    mockUseTrip.mockReturnValue({ data: undefined });
  });

  it("shows Registrar cobro in Más for stamped PUE with pending balance", async () => {
    renderActions(buildInvoice());

    // W7: el encabezado es Descargar ▾ · Enviar · Más; el cobro vive en Más.
    await openMoreMenu(userEvent.setup());
    expect(
      screen.getByRole("menuitem", { name: /Registrar cobro/i }),
    ).toBeInTheDocument();
  });

  it("hides Registrar cobro for stamped PUE when fully paid", () => {
    renderActions(
      buildInvoice({
        totalPaid: 1160,
        balanceDue: 0,
      }),
    );

    expect(
      screen.queryByRole("button", { name: /Registrar cobro/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Registrar cobro in Más for stamped PPD with balance when execute", async () => {
    renderActions(
      buildInvoice({
        paymentMethod: "PPD",
        balanceDue: 660,
        totalPaid: 500,
      }),
    );

    await openMoreMenu(userEvent.setup());
    expect(
      screen.getByRole("menuitem", { name: /Registrar cobro/i }),
    ).toBeInTheDocument();
  });

  it("hides Registrar cobro when only create (not execute)", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "create",
    );

    renderActions(
      buildInvoice({
        paymentMethod: "PPD",
        balanceDue: 660,
        totalPaid: 500,
      }),
    );

    expect(
      screen.queryByRole("button", { name: /Registrar cobro/i }),
    ).not.toBeInTheDocument();
  });

  it("hides Registrar cobro for stamped PPD without balance", () => {
    renderActions(
      buildInvoice({
        paymentMethod: "PPD",
        balanceDue: 0,
        totalPaid: 1160,
      }),
    );

    expect(
      screen.queryByRole("button", { name: /Registrar cobro/i }),
    ).not.toBeInTheDocument();
  });
});

describe("InvoiceActions RBAC execute/delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fiscalSheetsMock.isStamping = false;
    fiscalSheetsMock.isStampBusy = false;
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({ data: undefined });
    mockUseInvoice.mockReturnValue({ data: undefined });
  });

  it("manager with execute sees Cancelar and Sustituir but not Eliminar borrador", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", { name: actionsCopy.cancel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: actionsCopy.substitute }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.deleteDraft }),
    ).not.toBeInTheDocument();
  });

  it("opens SubstituteInvoiceSheet from Más → Sustituir factura", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);
    await user.click(
      screen.getByRole("menuitem", { name: actionsCopy.substitute }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Sustituir factura" }),
    ).toBeInTheDocument();
  });

  it("A1-10: does not elevate Sustituir; keeps it in Más under fiscal attention", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        paymentMethod: "PPD",
        balanceDue: 660,
        totalPaid: 500,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    // Header: no Sustituir primary (la sólida vive en Qué sigue).
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: actionsCopy.registerPayment }),
    ).not.toBeInTheDocument();

    await openMoreMenu(user);
    await user.click(
      screen.getByRole("menuitem", { name: actionsCopy.substitute }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Sustituir factura" }),
    ).toBeInTheDocument();
  });

  it("A1-10: omitSubstituteFromHeader hides Sustituir from Más when Qué sigue owns it", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        paymentMethod: "PPD",
        balanceDue: 660,
        totalPaid: 500,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
      { omitSubstituteFromHeader: true },
    );

    const user = userEvent.setup();
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    await openMoreMenu(user);
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("does not elevate Sustituir when activeReplacement; elevates Reintentar cancelación", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "inv-55",
          serie: "A",
          folio: 55,
          cfdiUuid: null,
          status: "stamped",
        },
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    const resumePrimary = screen.getByRole("button", {
      name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
    });
    expect(resumePrimary).toBeInTheDocument();
    await user.click(resumePrimary);
    expect(
      await screen.findByRole("dialog", {
        name: "Reintentar cancelación del original",
      }),
    ).toBeInTheDocument();
  });

  it("cancellation_pending: Consultar en el SAT vive en Qué sigue, no en el toolbar", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({ data: undefined });

    renderActions(
      buildInvoice({
        status: "cancellation_pending",
        satCancellationStatus: "pending_receiver",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "inv-58",
          serie: "A",
          folio: 58,
          cfdiUuid: "6a0f148d-750b-516d-b7dc-d9b8c923a2b9",
          status: "stamped",
        },
      }),
    );

    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingCtaUpdate,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.consultSatCta,
      }),
    ).not.toBeInTheDocument();
  });

  describe("cancellation_pending con sub-estado SAT (pedido 2026-12-09)", () => {
    const replacement = {
      id: "inv-73",
      serie: "A",
      folio: 9173,
      cfdiUuid: "6a0f148d-750b-516d-b7dc-d9b8c923a2b9",
      status: "stamped" as const,
    };

    beforeEach(() => {
      mockHasPermission.mockImplementation(
        (_module: string, action: string) =>
          action === "execute" || action === "read",
      );
      mockUseRole.mockReturnValue("manager");
      mockUseTrip.mockReturnValue({ data: undefined });
    });

    async function expectNoCancelInMore() {
      const more = screen.queryByRole("button", {
        name: new RegExp(actionsCopy.moreActions, "i"),
      });
      if (more) await userEvent.setup().click(more);
      expect(
        screen.queryByRole("menuitem", { name: actionsCopy.cancel }),
      ).not.toBeInTheDocument();
    }

    it.each(["in_process", "unconfirmed", null] as const)(
      "%s: sin Cancelar ni Reintentar aunque el API permita reenvío",
      async (satCancellationSatState) => {
        renderActions(
          buildInvoice({
            status: "cancellation_pending",
            satCancellationStatus: "pending_receiver",
            satCancellationSatState,
            cancellationResendAllowed: true,
            activeReplacement: replacement,
          }),
          { openResumeCancelRequestKey: 1 },
        );
        expect(
          screen.queryByRole("button", {
            name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
          }),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByRole("dialog", {
            name: "Reintentar cancelación del original",
          }),
        ).not.toBeInTheDocument();
        await expectNoCancelInMore();
      },
    );

    it("rejected + permitido + sustituta: Reintentar abre el dialog del mismo folio", async () => {
      renderActions(
        buildInvoice({
          status: "cancellation_pending",
          satCancellationStatus: "pending_receiver",
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
          activeReplacement: replacement,
        }),
      );
      const resume = screen.getByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
      });
      await userEvent.setup().click(resume);
      expect(
        await screen.findByRole("dialog", {
          name: "Reintentar cancelación del original",
        }),
      ).toBeInTheDocument();
    });

    it("rejected sin pista del API: sin Cancelar ni Reintentar", async () => {
      renderActions(
        buildInvoice({
          status: "cancellation_pending",
          satCancellationStatus: "pending_receiver",
          satCancellationSatState: "rejected",
          cancellationResendAllowed: false,
          activeReplacement: replacement,
        }),
      );
      expect(
        screen.queryByRole("button", {
          name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
        }),
      ).not.toBeInTheDocument();
      await expectNoCancelInMore();
    });

    it("rejected + permitido sin sustituta: Cancelar en Más", async () => {
      renderActions(
        buildInvoice({
          status: "cancellation_pending",
          satCancellationStatus: "pending_receiver",
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
        }),
      );
      await openMoreMenu(userEvent.setup());
      expect(
        screen.getByRole("menuitem", { name: actionsCopy.cancel }),
      ).toBeInTheDocument();
    });

    it("rejected + permitido pero contador: sin Cancelar", async () => {
      mockUseRole.mockReturnValue("accountant");
      renderActions(
        buildInvoice({
          status: "cancellation_pending",
          satCancellationStatus: "pending_receiver",
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
        }),
      );
      await expectNoCancelInMore();
    });

    it("API previa (sin campos): Cancelar en Más como en 12-07", async () => {
      renderActions(
        buildInvoice({
          status: "cancellation_pending",
          satCancellationStatus: "pending_receiver",
        }),
      );
      await openMoreMenu(userEvent.setup());
      expect(
        screen.getByRole("menuitem", { name: actionsCopy.cancel }),
      ).toBeInTheDocument();
    });
  });

  it("disables reclaim CTA when requesting and reclaim is absent or false", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({ data: undefined });

    const replacement = {
      id: "inv-59",
      serie: "A",
      folio: 59,
      cfdiUuid: null,
      status: "stamped" as const,
    };

    const { unmount } = renderActions(
      buildInvoice({
        status: "stamped",
        satCancellationStatus: "requesting",
        activeReplacement: replacement,
      }),
      { openResumeCancelRequestKey: 1 },
    );

    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingRequestingHelper,
      }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("dialog", {
        name: "Reintentar cancelación del original",
      }),
    ).not.toBeInTheDocument();
    unmount();

    renderActions(
      buildInvoice({
        status: "stamped",
        satCancellationStatus: "requesting",
        cancellationReclaimAllowed: false,
        activeReplacement: replacement,
      }),
      { openResumeCancelRequestKey: 1 },
    );

    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingRequestingHelper,
      }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("dialog", {
        name: "Reintentar cancelación del original",
      }),
    ).not.toBeInTheDocument();
  });

  it("enables reclaim CTA and opens the dialog when requesting and reclaim is allowed", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({ data: undefined });

    const invoice = buildInvoice({
      status: "stamped",
      satCancellationStatus: "requesting",
      cancellationReclaimAllowed: true,
      satCancellationAttemptCode: "708",
      activeReplacement: {
        id: "inv-59",
        serie: "A",
        folio: 59,
        cfdiUuid: null,
        status: "stamped",
      },
    });

    const { unmount } = renderActions(invoice);
    const resumePrimary = screen.getByRole("button", {
      name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
    });
    expect(resumePrimary).toBeEnabled();
    await userEvent.setup().click(resumePrimary);
    expect(
      await screen.findByRole("dialog", {
        name: "Reintentar cancelación del original",
      }),
    ).toBeInTheDocument();
    unmount();

    renderActions(invoice, { openResumeCancelRequestKey: 1 });
    expect(
      screen.getByRole("dialog", {
        name: "Reintentar cancelación del original",
      }),
    ).toBeInTheDocument();
  });

  it("T-4: hijo en stamping no ofrece Reintentar cancelación ni Sustituir", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseRole.mockReturnValue("manager");
    mockUseTrip.mockReturnValue({ data: undefined });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "inv-80",
          serie: "A",
          folio: 80,
          cfdiUuid: null,
          status: "stamping",
        },
      }),
    );

    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("elevates Cancelar (not Sustituir) when linked trip is cancelled + fiscal attention", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "standard",
        status: "cancelled",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        canCancelInvoice: true,
        totalPaid: 0,
        payments: [],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
    );

    const primaryCancel = screen.getByRole("button", {
      name: actionsCopy.cancel,
    });
    expect(primaryCancel).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(primaryCancel);
    expect(
      await screen.findByRole("dialog", { name: "Cancelar factura" }),
    ).toBeInTheDocument();
  });

  it("post-cancel with cobros: no Sustituir primary; blocked Cancel path", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "standard",
        status: "cancelled",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        canCancelInvoice: false,
        totalPaid: 500,
        payments: [],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
    );

    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: actionsCopy.cancelBlockedTitle }),
    ).toBeInTheDocument();
  });

  it("opens substitute sheet when openSubstituteRequestKey increments", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });

    const invoice = buildInvoice({
      status: "stamped",
      canSubstituteInvoice: true,
      trips: [
        {
          tripId: "trip-1",
          tripCode: "TRP-1",
          clientName: "Cliente",
          scheduledDeparture: "2026-06-01T12:00:00.000Z",
          baseRate: 1000,
          billingScope: "primary_transport",
          originCity: "Mty",
          originState: "NL",
          destinationCity: "Gdl",
          destinationState: "JAL",
        },
      ],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openSubstituteRequestKey={0}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("dialog", { name: "Sustituir factura" }),
    ).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openSubstituteRequestKey={1}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("dialog", { name: "Sustituir factura" }),
    ).toBeInTheDocument();
  });

  it("accountant with execute does not see Cancelar or Sustituir", async () => {
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
      }),
    );

    const user = userEvent.setup();
    // W7: Enviar es botón del encabezado, no ítem de Más.
    expect(
      screen.getByRole("button", { name: actionsCopy.sendByEmail }),
    ).toBeInTheDocument();
    // Más existe por Registrar cobro (saldo pendiente), sin Cancelar/Sustituir.
    await openMoreMenu(user);

    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.cancel }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("accountant with fiscal attention does not get elevated Sustituir", () => {
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
    );

    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("hides Sustituir when trip is false_trip and linked CFDI is primary_transport freight", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: { operationalOutcome: "false_trip" },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            originCity: "QRO",
            originState: "QRO",
            destinationCity: "CDMX",
            destinationState: "CMX",
            baseRate: 1000,
            billingScope: "primary_transport",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", { name: actionsCopy.cancel }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("shows Sustituir in Más for billing_scope false_trip when canSubstituteInvoice", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: { operationalOutcome: "false_trip" },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            originCity: "QRO",
            originState: "QRO",
            destinationCity: "CDMX",
            destinationState: "CMX",
            baseRate: 1000,
            billingScope: "false_trip",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", { name: actionsCopy.substitute }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: actionsCopy.cancel }),
    ).toBeInTheDocument();
  });

  it("blocks Sustituir and Cancelar with cobros on billing_scope false_trip", async () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        (module === "invoices" &&
          (action === "execute" || action === "read")) ||
        (module === "finance" && action === "read"),
    );
    mockUseTrip.mockReturnValue({
      data: { operationalOutcome: "false_trip" },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        paymentMethod: "PPD",
        canSubstituteInvoice: false,
        canCancelInvoice: false,
        totalPaid: 500,
        balanceDue: 660,
        payments: [
          {
            id: "pay-1",
            invoiceId: "inv-1",
            amount: 500,
            currency: "MXN",
            exchangeRate: 1,
            amountMxn: 500,
            paymentDate: "2026-06-02",
            paymentTime: "12:00:00",
            paymentForm: "03",
            paymentFormName: null,
            reference: null,
            notes: null,            createdAt: "2026-06-02T12:00:00.000Z",
            createdByName: null,
            repCfdiUuid: null,
            repStampedAt: null,
            repDispatchSentAt: null,
            repStatus: "pending",
            repAttempts: 1,
            repLastError: null,
            hasRepXml: false,
            repNumParcialidad: 1,
            repImpSaldoAnt: null,
            repImpSaldoInsoluto: null,
            repImpPagado: null,
          },
        ],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            originCity: "QRO",
            originState: "QRO",
            destinationCity: "CDMX",
            destinationState: "CMX",
            baseRate: 1000,
            billingScope: "false_trip",
          },
        ],
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", {
        name: actionsCopy.substituteBlockedTitle,
      }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByRole("menuitem", { name: actionsCopy.cancelBlockedTitle }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
  });

  it("elevates Cancelar as primary when false_trip needs cancel CFDI (no Sustituir)", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        operationalOutcome: "false_trip",
        requiresFiscalAttention: true,
        invoicing: tripInvoicingFixture({
          hasActivePrimaryInvoice: true,
          hasActivePrincipalInvoice: true,
          primaryTransportInvoiceId: "inv-1",
          invoiceId: "inv-1",
          invoiceStatus: "stamped",
        }),
      },
    });

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
            clientName: "Cliente",
            scheduledDeparture: "2026-06-01T12:00:00.000Z",
            originCity: "QRO",
            originState: "QRO",
            destinationCity: "CDMX",
            destinationState: "CMX",
            baseRate: 1000,
            billingScope: "primary_transport",
          },
        ],
      }),
    );

    const primaryCancel = screen.getByRole("button", {
      name: actionsCopy.cancel,
    });
    expect(primaryCancel).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.substitute }),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(primaryCancel);
    expect(
      await screen.findByRole("dialog", { name: "Cancelar factura" }),
    ).toBeInTheDocument();
  });

  it("opens cancel dialog when openCancelRequestKey increments", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );
    mockUseTrip.mockReturnValue({
      data: {
        operationalOutcome: "false_trip",
        requiresFiscalAttention: true,
        invoicing: tripInvoicingFixture({
          hasActivePrimaryInvoice: true,
          hasActivePrincipalInvoice: true,
          primaryTransportInvoiceId: "inv-1",
          invoiceId: "inv-1",
          invoiceStatus: "stamped",
        }),
      },
    });

    const invoice = buildInvoice({
      status: "stamped",
      canSubstituteInvoice: true,
      trips: [
        {
          tripId: "trip-1",
          tripCode: "V-1",
          clientName: "Cliente",
          scheduledDeparture: "2026-06-01T12:00:00.000Z",
          originCity: "QRO",
          originState: "QRO",
          destinationCity: "CDMX",
          destinationState: "CMX",
          baseRate: 1000,
          billingScope: "primary_transport",
        },
      ],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openCancelRequestKey={0}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("dialog", { name: "Cancelar factura" }),
    ).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openCancelRequestKey={1}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("dialog", { name: "Cancelar factura" }),
    ).toBeInTheDocument();
  });

  it("opens send dialog when openSendRequestKey increments", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    const invoice = buildInvoice({ status: "stamped" });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openSendRequestKey={0}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("dialog", { name: "Enviar factura por correo" }),
    ).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openSendRequestKey={1}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("dialog", { name: "Enviar factura por correo" }),
    ).toBeInTheDocument();
  });

  it("navigates to register collection when openPaymentRequestKey increments", async () => {
    const { buildRegisterCollectionPath } = await import(
      "@features/finance/application"
    );
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    const invoice = buildInvoice({
      status: "stamped",
      paymentMethod: "PPD",
      totalPaid: 0,
      balanceDue: 1160,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openPaymentRequestKey={0}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(buildRegisterCollectionPath).not.toHaveBeenCalled();

    rerender(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openPaymentRequestKey={1}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(buildRegisterCollectionPath).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: "with_invoice",
          invoiceId: invoice.id,
          receiverRfc: invoice.receiverRfc,
        }),
      );
    });
  });

  it("manager with cobros sees Sustituir and Cancelar disabled instead of opening SAT dialogs", async () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        (module === "invoices" &&
          (action === "execute" || action === "read")) ||
        (module === "finance" && action === "read"),
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        paymentMethod: "PPD",
        canSubstituteInvoice: false,
        canCancelInvoice: false,
        totalPaid: 500,
        balanceDue: 660,
        payments: [
          {
            id: "pay-1",
            invoiceId: "inv-1",
            amount: 500,
            currency: "MXN",
            exchangeRate: 1,
            amountMxn: 500,
            paymentDate: "2026-06-02",
            paymentTime: "12:00:00",
            paymentForm: "03",
            paymentFormName: null,
            reference: null,
            notes: null,            createdAt: "2026-06-02T12:00:00.000Z",
            createdByName: null,
            repCfdiUuid: null,
            repStampedAt: null,
            repDispatchSentAt: null,
            repStatus: "pending",
            repAttempts: 1,
            repLastError: null,
            hasRepXml: false,
            repNumParcialidad: 1,
            repImpSaldoAnt: null,
            repImpSaldoInsoluto: null,
            repImpPagado: null,
          },
        ],
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);
    const substitute = screen.getByRole("menuitem", {
      name: actionsCopy.substituteBlockedTitle,
    });
    const cancel = screen.getByRole("menuitem", {
      name: actionsCopy.cancelBlockedTitle,
    });

    expect(substitute).toHaveAttribute("aria-disabled", "true");
    expect(cancel).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Cancelar factura" }),
    ).not.toBeInTheDocument();

    await user.hover(substitute.closest("span")!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      invoicingCopy.detail.actions.substituteBlocked,
    );
  });

  it("does not open CancelInvoiceDialog when openCancelRequestKey fires with cobros", async () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        (module === "invoices" &&
          (action === "execute" || action === "read")) ||
        (module === "finance" && action === "read"),
    );
    mockUseTrip.mockReturnValue({
      data: {
        operationalOutcome: "false_trip",
        requiresFiscalAttention: true,
        invoicing: tripInvoicingFixture({
          hasActivePrimaryInvoice: true,
          hasActivePrincipalInvoice: true,
          primaryTransportInvoiceId: "inv-1",
          invoiceId: "inv-1",
          invoiceStatus: "stamped",
        }),
      },
    });

    const invoice = buildInvoice({
      status: "stamped",
      canSubstituteInvoice: false,
      canCancelInvoice: false,
      totalPaid: 500,
      balanceDue: 660,
      payments: [
        {
          id: "pay-1",
          invoiceId: "inv-1",
          amount: 500,
          currency: "MXN",
          exchangeRate: 1,
          amountMxn: 500,
          paymentDate: "2026-06-02",
          paymentTime: "12:00:00",
          paymentForm: "03",
          paymentFormName: null,
          reference: null,
          notes: null,          createdAt: "2026-06-02T12:00:00.000Z",
          createdByName: null,
          repCfdiUuid: null,
          repStampedAt: null,
          repDispatchSentAt: null,
          repStatus: "pending",
          repAttempts: 1,
          repLastError: null,
          hasRepXml: false,
          repNumParcialidad: 1,
          repImpSaldoAnt: null,
          repImpSaldoInsoluto: null,
          repImpPagado: null,
        },
      ],
      trips: [
        {
          tripId: "trip-1",
          tripCode: "V-1",
          clientName: "Cliente",
          scheduledDeparture: "2026-06-01T12:00:00.000Z",
          baseRate: 1000,
          // Flete CP a cancelar tras declarar falso (no el ingreso false_trip).
          billingScope: "primary_transport",
          originCity: "Mty",
          originState: "NL",
          destinationCity: "Gdl",
          destinationState: "JAL",
        },
      ],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openCancelRequestKey={0}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const primaryCancel = screen.getByRole("button", {
      name: actionsCopy.cancelBlockedTitle,
    });
    expect(primaryCancel).toBeDisabled();
    expect(
      screen.queryByRole("dialog", { name: "Cancelar factura" }),
    ).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter>
            <InvoiceActions
              variant="buttons"
              invoiceId={invoice.id}
              invoiceSerie={invoice.serie}
              invoiceFolio={invoice.folio}
              invoiceStatus={invoice.status}
              fullInvoice={invoice}
              openCancelRequestKey={1}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("alertdialog", {
        name: actionsCopy.cancelBlockedTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(actionsCopy.cancelBlocked),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: actionsCopy.cancelBlockedViewPayments,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: actionsCopy.cancelBlockedGoToCobros,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Cancelar factura" }),
    ).not.toBeInTheDocument();
  });

  it("blocks cancel with defensive fallback when API omits canCancelInvoice but cobros exist", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "read",
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        canSubstituteInvoice: true,
        canCancelInvoice: undefined,
        totalPaid: 100,
        balanceDue: 1060,
        payments: [
          {
            id: "pay-2",
            invoiceId: "inv-1",
            amount: 100,
            currency: "MXN",
            exchangeRate: 1,
            amountMxn: 100,
            paymentDate: "2026-06-02",
            paymentTime: "12:00:00",
            paymentForm: "03",
            paymentFormName: null,
            reference: null,
            notes: null,            createdAt: "2026-06-02T12:00:00.000Z",
            createdByName: null,
            repCfdiUuid: null,
            repStampedAt: null,
            repDispatchSentAt: null,
            repStatus: "pending",
            repAttempts: 0,
            repLastError: null,
            hasRepXml: false,
            repNumParcialidad: 1,
            repImpSaldoAnt: null,
            repImpSaldoInsoluto: null,
            repImpPagado: null,
          },
        ],
      }),
    );

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", { name: actionsCopy.cancelBlockedTitle }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.queryByRole("menuitem", { name: actionsCopy.cancel }),
    ).not.toBeInTheDocument();
  });

  it("user with delete but not execute does not see Cancelar on stamped invoice", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "delete",
    );

    renderActions(buildInvoice({ status: "stamped" }));

    expect(
      screen.queryByRole("button", {
        name: new RegExp(actionsCopy.moreActions, "i"),
      }),
    ).not.toBeInTheDocument();
  });

  it("user with delete sees Eliminar borrador on draft", async () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "delete",
    );

    renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));

    const user = userEvent.setup();
    await openMoreMenu(user);

    expect(
      screen.getByRole("menuitem", { name: actionsCopy.deleteDraft }),
    ).toBeInTheDocument();
  });

  it.each(["buttons", "dropdown"] as const)(
    "HS-18: el diálogo de eliminar (%s) dice qué pasa con la tarifa del viaje",
    async (variant) => {
      mockHasPermission.mockReturnValue(true);
      const user = userEvent.setup();
      if (variant === "buttons") {
        renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));
        await openMoreMenu(user);
      } else {
        render(
          <MemoryRouter>
            <InvoiceActions
              variant="dropdown"
              invoiceId="inv-1"
              invoiceSerie="A"
              invoiceFolio={1}
              invoiceStatus="draft"
            />
          </MemoryRouter>,
        );
        await user.click(screen.getByRole("button"));
      }
      await user.click(
        await screen.findByRole("menuitem", { name: actionsCopy.deleteDraft }),
      );

      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent("La tarifa del viaje volverá a $20,000.00.");
      expect(dialog).toHaveTextContent("Esta acción no se puede deshacer.");
    },
  );

  it("Timbrar requires invoices.create and invoices.execute", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "create",
    );

    renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));

    expect(
      screen.queryByRole("button", { name: /Timbrar/i }),
    ).not.toBeInTheDocument();

    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "create" || action === "execute",
    );

    renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));

    expect(
      screen.getByRole("button", { name: /Timbrar/i }),
    ).toBeInTheDocument();
  });

  it("disables Timbrar while stamp flow is busy (preflight/prepare)", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "create" || action === "execute",
    );
    fiscalSheetsMock.isStampBusy = true;
    fiscalSheetsMock.isStamping = false;

    renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));

    expect(screen.getByRole("button", { name: /Timbrar/i })).toBeDisabled();
  });

  it("HS-47: con la revisión previa bloqueada, Timbrar se apaga y dice por qué", async () => {
    const reason = invoicingCopy.detail.whatNext.stampDisabledReason;
    const user = userEvent.setup();
    renderActions(buildInvoice({ status: "draft" }), { stampDisabledReason: reason });
    const button = screen.getByRole("button", { name: `Timbrar: ${reason}` });
    expect(button).toBeDisabled();
    await user.hover(button.parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  });

  it("avisa a la página solo mientras se timbra", () => {
    const onStampingChange = vi.fn();
    fiscalSheetsMock.isStampBusy = true;
    renderActions(buildInvoice({ status: "draft" }), { onStampingChange });
    expect(onStampingChange).toHaveBeenLastCalledWith(true);
    fiscalSheetsMock.isStampBusy = false;
  });

  it("sin respuesta al timbrar no afirma si llegó", () => {
    renderActions(buildInvoice({ status: "draft" }));
    expect(
      fiscalOptions.getStampErrorDescription?.(
        new ApiError("Error de conexión.", 0, "NETWORK_ERROR"),
      ),
    ).toBe(UNCONFIRMED_REQUEST_COPY.description);
    expect(
      fiscalOptions.getStampErrorDescription?.(new Error("RFC inválido")),
    ).toBe("RFC inválido");
  });

  it("HS-43: con «Más» abierto, el toque que lo cierra no llega a Timbrar", async () => {
    mockHasPermission.mockReturnValue(true);
    renderActions(buildInvoice({ status: "draft", cfdiUuid: null }));
    const user = userEvent.setup();
    const stamp = screen.getByRole("button", { name: /Timbrar/i });

    await openMoreMenu(user);
    expect(stamp).toHaveClass("pointer-events-none");

    await user.keyboard("{Escape}");
    expect(stamp).not.toHaveClass("pointer-events-none");
  });

  it.each([
    ["borrador", { status: "draft", cfdiUuid: null }, 2],
    ["timbrada", { canSubstituteInvoice: true, canCancelInvoice: true }, 3],
  ] as [string, Partial<Invoice>, number][])(
    "HS-43: «Más» abre durante un timbrado y no deja nada activo (%s)",
    async (_name, overrides, options) => {
      mockUseRole.mockReturnValue("admin");
      mockHasPermission.mockReturnValue(true);
      fiscalSheetsMock.isStampBusy = true;

      renderActions(buildInvoice(overrides));
      await openMoreMenu(userEvent.setup());

      const items = screen.getAllByRole("menuitem");
      expect(items).toHaveLength(options);
      for (const item of items) {
        expect(item).toHaveAttribute("aria-disabled", "true");
      }
    },
  );
});

describe("InvoiceActions M2-0 Reintentar timbrado", () => {
  const retryLabel = actionsCopy.retryStamp;

  function consultResult(
    overrides: Partial<ConsultPacResult> = {},
  ): ConsultPacResult {
    return {
      invoice: buildInvoice({ status: "stamping", stampedAt: null }),
      recovered: false,
      pacMessage: null,
      outcome: "unresponsive",
      canRetryStamp: true,
      retryAfterSeconds: null,
      ...overrides,
    };
  }

  function renderStamping(options?: {
    consultPacResult?: ConsultPacResult | null;
    invoice?: Partial<Invoice>;
  }) {
    return renderActions(
      buildInvoice({ status: "stamping", stampedAt: null, ...options?.invoice }),
      { consultPacResult: options?.consultPacResult },
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    fiscalSheetsMock.isStamping = false;
    fiscalSheetsMock.isStampBusy = false;
    mockUseRole.mockReturnValue("admin");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "execute" || action === "create" || action === "read",
    );
  });

  it("unresponsive + can_retry_stamp + invoices.execute: ofrece el reintento y llama al mismo timbrado", async () => {
    const user = userEvent.setup();
    renderStamping({ consultPacResult: consultResult() });

    await user.click(screen.getByRole("button", { name: retryLabel }));

    expect(fiscalSheetsMock.retryStamp).toHaveBeenCalledWith("inv-1");
    expect(fiscalSheetsMock.requestStamp).not.toHaveBeenCalled();
  });

  it("HS-47: el motivo que apaga Timbrar no apaga el reintento", () => {
    renderActions(buildInvoice({ status: "stamping", stampedAt: null }), {
      consultPacResult: consultResult(),
      stampDisabledReason: "No puedes timbrar hasta resolver el aviso",
    });
    expect(
      screen.getByRole("button", { name: retryLabel }),
    ).toBeEnabled();
  });

  it("sin invoices.execute no se ofrece", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "create" || action === "read",
    );
    renderStamping({ consultPacResult: consultResult() });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it("sin can_retry_stamp no se ofrece", () => {
    renderStamping({
      consultPacResult: consultResult({ canRetryStamp: false }),
    });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it.each(["stamped", "released_to_draft", null] as const)(
    "con outcome %s no se ofrece",
    (outcome) => {
      renderStamping({ consultPacResult: consultResult({ outcome }) });

      expect(
        screen.queryByRole("button", { name: retryLabel }),
      ).not.toBeInTheDocument();
    },
  );

  it("sin consulta previa no se ofrece", () => {
    renderStamping({ consultPacResult: null });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it("no hay «Timbrar» normal en una factura colgada, aunque se ofrezca el reintento", () => {
    renderStamping({ consultPacResult: consultResult() });

    expect(
      screen.queryByRole("button", { name: actionsCopy.stamp }),
    ).not.toBeInTheDocument();
  });

  it("una consulta de otra factura no habilita el reintento", () => {
    renderStamping({
      consultPacResult: consultResult({
        invoice: buildInvoice({ id: "otra", status: "stamping" }),
      }),
    });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it("se bloquea mientras el timbrado está en curso", () => {
    fiscalSheetsMock.isStampBusy = true;
    renderStamping({ consultPacResult: consultResult() });

    expect(
      screen.getByRole("button", { name: retryLabel }),
    ).toBeDisabled();
  });

  it("no se ofrece si la factura ya no está colgada", () => {
    renderStamping({
      consultPacResult: consultResult(),
      invoice: { status: "draft" },
    });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });
});

describe("InvoiceActions portal client export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fiscalSheetsMock.isStamping = false;
    fiscalSheetsMock.isStampBusy = false;
    mockUseRole.mockReturnValue("client");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "read",
    );
    mockUseTrip.mockReturnValue({ data: undefined });
  });

  it("client with invoices.read sees PDF/XML without invoices.export", async () => {
    renderActions(buildInvoice({ status: "stamped", hasStampedXml: true }));

    const user = userEvent.setup();
    await openDownloadMenu(user);

    expect(
      screen.getByRole("menuitem", {
        name: invoicingCopy.detail.header.pdf,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", {
        name: invoicingCopy.detail.header.xml,
      }),
    ).toBeInTheDocument();
  });

  it("dispatcher with invoices.read sees PDF/XML (API lockstep)", async () => {
    mockUseRole.mockReturnValue("dispatcher");
    mockHasPermission.mockImplementation(
      (_module: string, action: string) => action === "read",
    );

    renderActions(buildInvoice({ status: "stamped", hasStampedXml: true }));

    const user = userEvent.setup();
    await openDownloadMenu(user);

    expect(
      screen.getByRole("menuitem", {
        name: invoicingCopy.detail.header.pdf,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", {
        name: invoicingCopy.detail.header.xml,
      }),
    ).toBeInTheDocument();
  });

  it("shows Enviar for stamped invoice with execute", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "read" || action === "execute",
    );

    renderActions(buildInvoice({ status: "stamped", hasStampedXml: true }));

    expect(
      screen.getByRole("button", { name: invoicingCopy.send.cta }),
    ).toBeInTheDocument();
  });

  it("shows Reenviar when stamped invoice was already sent", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "read" || action === "execute",
    );

    renderActions(
      buildInvoice({
        status: "stamped",
        hasStampedXml: true,
        dispatchSentAt: "2026-09-11T12:00:00.000Z",
      }),
    );

    expect(
      screen.getByRole("button", { name: invoicingCopy.send.ctaResend }),
    ).toBeInTheDocument();
  });

  it("shows disabled Enviar with reason when invoice is not stamped", () => {
    mockHasPermission.mockImplementation(
      (_module: string, action: string) =>
        action === "read" || action === "execute",
    );

    renderActions(buildInvoice({ status: "draft" }));

    const sendButton = screen.getByRole("button", {
      name: invoicingCopy.send.cta,
    });
    expect(sendButton).toBeDisabled();
  });
});
