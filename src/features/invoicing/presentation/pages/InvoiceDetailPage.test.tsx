import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  InvoiceStatusLabels,
  type ConsultPacResult,
  type Invoice,
  type StampingReadiness,
} from "@features/invoicing/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { invoicingCopy } from "../copy/invoicingCopy";
import { InvoiceDetailPage } from "./InvoiceDetailPage";

type ConsultPacOptions = {
  onSuccess?: (result: ConsultPacResult, invoiceId: string) => void;
};
const consultPacMutateMock = vi.fn();
const toastMock = vi.fn();
let consultPacOptions: ConsultPacOptions = {};
let consultPacData: ConsultPacResult | undefined;

const useInvoiceMock = vi.fn();
const useInvoiceSendRecipientsMock = vi.fn();
const refetchMock = vi.fn();
const retryRepMock = vi.fn();
const defaultStampingReadiness: StampingReadiness = {
  preparation: {
    identity: "ready",
    certificate: "ready",
    certificateDaysRemaining: 120,
    numbering: "ready",
    finkokEmitter: "ready",
    pacPing: "ok",
  },
  stamps: {
    included: 420,
    used: 10,
    overage: 0,
    prepaidRemaining: 0,
    periodEnd: "2026-12-31",
    blocksStamping: false,
  },
  canStamp: true,
  blockReasons: [],
};
const useStampingReadinessMock = vi.fn((..._args: unknown[]) => ({
  data: defaultStampingReadiness,
  isLoading: false,
  isError: false,
}));

vi.mock("@features/invoicing/application", () => ({
  useInvoice: (...args: unknown[]) => useInvoiceMock(...args),
  useRetryRepStamp: () => ({
    mutate: retryRepMock,
    isPending: false,
  }),
  useConsultPac: (options?: ConsultPacOptions) => {
    consultPacOptions = options ?? {};
    return {
      mutate: consultPacMutateMock,
      isPending: false,
      data: consultPacData,
    };
  },
  useConsultSatStatus: () => ({ mutate: vi.fn(), isPending: false }),
  useDownloadCancellationReceipt: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  downloadCancellationReceiptFile: vi.fn(),
  useOpenInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
  useDownloadInvoiceXml: () => ({ mutate: vi.fn(), isPending: false }),
  useDraftCartaPorteCheck: () => ({ readiness: null, check: null }),
  useStampingReadiness: (...args: unknown[]) =>
    useStampingReadinessMock(...args),
  useInvoiceSendRecipients: (...args: unknown[]) =>
    useInvoiceSendRecipientsMock(...args),
}));

vi.mock("@features/finance/presentation/components/StampingReadinessAlert", () => ({
  StampingReadinessAlert: () => null,
}));

vi.mock("@features/finance/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/finance/application")>()),
  buildRegisterCollectionPath: () => "/finance/cobros/new",
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: toastMock }),
  };
});

const mockHasPermission = vi.fn<(resource?: string, action?: string) => boolean>(
  () => false,
);
const mockUseRole = vi.fn(() => "accountant");

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
  }),
  useRole: () => mockUseRole(),
}));

vi.mock("../components/InvoiceActions", () => ({
  InvoiceActions: (props: {
    onStampingChange?: (stamping: boolean) => void;
    stampDisabledReason?: string | null;
    openSendRequestKey?: number;
    openSubstituteRequestKey?: number;
    openSubstituteRealFormRequestKey?: number;
    openCancelRequestKey?: number;
    openResumeCancelRequestKey?: number;
    omitSubstituteFromHeader?: boolean;
    consultPacResult?: { outcome: string | null } | null;
  }) => (
    <div
      data-testid="invoice-actions"
      data-consult-outcome={props.consultPacResult?.outcome ?? ""}
      data-open-send={String(props.openSendRequestKey ?? 0)}
      data-open-substitute={String(props.openSubstituteRequestKey ?? 0)}
      data-open-real-form={String(props.openSubstituteRealFormRequestKey ?? 0)}
      data-open-cancel={String(props.openCancelRequestKey ?? 0)}
      data-open-resume-cancel={String(props.openResumeCancelRequestKey ?? 0)}
      data-stamp-disabled={props.stampDisabledReason ?? ""}
      data-omit-substitute={String(Boolean(props.omitSubstituteFromHeader))}
    >
      <button type="button" onClick={() => props.onStampingChange?.(true)}>
        simular timbrado
      </button>
      <button type="button" onClick={() => props.onStampingChange?.(false)}>
        simular fin
      </button>
    </div>
  ),
}));

vi.mock("../components/InvoiceDetailFiscalLabels", () => ({
  InvoiceDetailComprobanteCard: () => (
    <div data-testid="comprobante-card" />
  ),
  InvoiceDetailPaymentTermsCard: () => (
    <div data-testid="payment-terms-card" />
  ),
  InvoiceDetailAmountsPanel: () => (
    <div data-testid="amounts-panel" />
  ),
  InvoiceDetailFiscalDossierBody: () => (
    <div data-testid="fiscal-dossier-body" />
  ),
  InvoiceDetailIssuerReceiverCards: () => (
    <div data-testid="issuer-receiver-cards" />
  ),
  InvoiceDetailCfdiAmountsCard: () => (
    <div data-testid="cfdi-amounts-card" />
  ),
}));

vi.mock("../components/InvoiceDetailFiscalDossier", () => ({
  InvoiceDetailFiscalDossier: () => (
    <div data-testid="fiscal-dossier" />
  ),
}));

vi.mock("@features/trips", () => ({
  TripListRouteLabel: () => <span data-testid="trip-route-label" />,
}));

const useTripMock = vi.fn();
vi.mock("@features/trips/application", () => ({
  useTrip: (...args: unknown[]) => useTripMock(...args),
}));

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
    xmlContent: null,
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
    totalPaid: 1160,
    balanceDue: 0,
    canSubstituteInvoice: false,
    pueCollection: null,
    lastStampError: null,
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-01T12:05:00.000Z",
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin",
    updatedByName: "Admin",
    ...overrides,
  };
}

function renderPage(
  invoiceId = "inv-1",
  locationState?: { from?: string; openSubstituteRealForm?: boolean },
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/invoices/${invoiceId}`,
            state: locationState,
          },
        ]}
      >
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          <Route
            path="/invoices/:id/edit"
            element={<div data-testid="invoice-edit-page" />}
          />
          <Route path="/settings/subscription" element={<div>Tu plan</div>} />
          <Route path="/settings/billing" element={<div>Datos para facturar</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Scope al card «Qué sigue» (DetailAlertCard sin role=alert). */
function whatNextCard() {
  const title = screen.getByText(invoicingCopy.detail.whatNext.sendTitle);
  const card = title.closest(".min-w-0")?.parentElement ?? title.parentElement;
  return within(card as HTMLElement);
}

describe("InvoiceDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    consultPacOptions = {};
    consultPacData = undefined;
    mockUseRole.mockReturnValue("accountant");
    // F6 / X19: montos con finance.read (contador lo tiene en RBAC).
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "finance" && action === "read",
    );
    refetchMock.mockResolvedValue(undefined);
    useInvoiceSendRecipientsMock.mockReturnValue({ data: undefined, isError: false });
    useTripMock.mockReturnValue({ data: undefined });
    useStampingReadinessMock.mockReturnValue({
      data: {
        preparation: {
          identity: "ready",
          certificate: "ready",
          certificateDaysRemaining: 120,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 420,
          used: 10,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
      },
      isLoading: false,
      isError: false,
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice(),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
  });

  it("passes pausePolling option to useInvoice", () => {
    renderPage();

    expect(useInvoiceMock).toHaveBeenCalledWith("inv-1", {
      pausePolling: false,
    });
  });

  it("shows above-the-fold banner when cancellation is waiting for the receiver", () => {
    mockUseRole.mockReturnValue("admin");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "invoices" && action === "execute",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ status: "cancellation_pending" }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.consultSatTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.consultSatCta,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(InvoiceStatusLabels.cancellation_pending),
    ).toBeInTheDocument();
  });

  it("shows Cancelada ante el SAT label when cancelled", () => {
    mockUseRole.mockReturnValue("admin");
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ status: "cancelled" }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getAllByText(InvoiceStatusLabels.cancelled).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.consultSatTitle),
    ).not.toBeInTheDocument();
  });

  it("A1-19 / P2-20: cancelled Qué sigue shows date, motivo 02 and trip returned", () => {
    mockUseRole.mockReturnValue("admin");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "cancelled",
        cancelledAt: "2026-10-28T18:00:00.000Z",
        cancellationCode: "02",
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TR-0915",
            clientName: "Cliente",
            scheduledDeparture: "2026-10-20T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Saltillo",
            destinationState: "COA",
          },
        ],
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getAllByText(invoicingCopy.detail.whatNext.cancelledTitle).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/motivo 02/i)).toBeInTheDocument();
    expect(
      screen.getByText(/TR-0915 volvió a Por facturar/i),
    ).toBeInTheDocument();
    // Q-13: CTA del acuse en Qué sigue.
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.cancelledCta,
      }),
    ).toBeInTheDocument();
  });

  it("A1-10: passes omitSubstituteFromHeader when Qué sigue is Sustituir", () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    const actions = screen.getByTestId("invoice-actions");
    expect(actions).toHaveAttribute("data-omit-substitute", "true");
  });

  it("HS-51: en enero el contador registra el cobro de diciembre desde el detalle", async () => {
    const user = userEvent.setup();
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockReturnValue(true);
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        paymentForm: "03",
        totalPaid: 0,
        balanceDue: 1160,
        payments: [],
        pueCollection: { phase: "overdue_unpaid", deadline: "2026-12-31" },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(screen.getByText("PUE sin cobro")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sustituir por PPD" }),
    ).not.toBeInTheDocument();
    const register = screen.getByRole("button", {
      name: "Registrar cobro de diciembre",
    });
    expect(register).toBeEnabled();
    await user.click(register);
    expect(toastMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("invoice-actions")).not.toBeInTheDocument();
  });

  it("HS-51: abre la sustitución con la forma real desde el formulario de cobro", () => {
    mockUseRole.mockReturnValue("admin");
    mockHasPermission.mockReturnValue(true);
    renderPage("inv-1", { openSubstituteRealForm: true });

    expect(screen.getByTestId("invoice-actions")).toHaveAttribute(
      "data-open-real-form",
      "1",
    );
  });

  it("accountant on stamped invoice sees Qué sigue · Enviar without trip banners", () => {
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "finance" && action === "read",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ status: "stamped" }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.sendCta,
      }),
    ).not.toBeInTheDocument();
  });

  it("R9: borrador con readiness bloqueante muestra Qué sigue · No puedes timbrar", () => {
    mockUseRole.mockReturnValue("accountant");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "finance" && action === "read",
    );
    useStampingReadinessMock.mockReturnValue({
      data: {
        preparation: {
          identity: "ready",
          certificate: "expired",
          certificateDaysRemaining: 0,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: null,
        canStamp: false,
        blockReasons: ["certificate_expired"],
      },
      isLoading: false,
      isError: false,
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        stampedAt: null,
        cfdiUuid: null,
        lastStampError: null,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampBlockedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampBlockedOwnerHint),
    ).toBeInTheDocument();
  });

  it.each([
    [["STAMP_QUOTA_BLOCKED", "TRIAL_ENDED"], "Tu plan"],
    [["STAMP_QUOTA_BLOCKED", "CERTIFICATE_MISSING"], "Datos para facturar"],
  ])("HS-47: bloqueado por %j apaga Timbrar y resuelve en %s", async (blockReasons, destination) => {
    const user = userEvent.setup();
    mockUseRole.mockReturnValue("admin");
    mockHasPermission.mockReturnValue(true);
    useStampingReadinessMock.mockReturnValue({
      data: {
        ...defaultStampingReadiness,
        stamps: null,
        canStamp: false,
        blockReasons,
      },
      isLoading: false,
      isError: false,
    } as never);
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ status: "draft", stampedAt: null, cfdiUuid: null }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
    renderPage();
    expect(screen.getByTestId("invoice-actions")).toHaveAttribute(
      "data-stamp-disabled",
      invoicingCopy.detail.whatNext.stampDisabledReason,
    );
    await user.click(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.stampBlockedCtaAdmin,
      }),
    );
    expect(screen.getByText(destination)).toBeInTheDocument();
  });

  it("«Qué sigue» se apaga mientras se timbra y vuelve al terminar", async () => {
    const user = userEvent.setup();
    mockHasPermission.mockReturnValue(true);
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ status: "draft", stampedAt: null, cfdiUuid: null }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
    renderPage();
    const next = screen.getByRole("button", {
      name: invoicingCopy.detail.whatNext.stampCta,
    });
    expect(next).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "simular timbrado" }));
    expect(next).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "simular fin" }));
    expect(next).toBeEnabled();
  });

  it("shows PUE settled hint in balance stat when fully paid at stamp", () => {
    renderPage();

    // AmountsPanel is mocked in this suite; balance $0 comes from header stats.
    expect(screen.getByTestId("amounts-panel")).toBeInTheDocument();
    expect(screen.getByText("$0.00")).toBeInTheDocument();
  });

  it("shows situation subtitle with client and issuer without UUID above the fold", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText(/Cliente · XAXX010101000/i)).toBeInTheDocument();
    expect(screen.getByText(/Factura de Emisor/i)).toBeInTheDocument();
    expect(screen.queryByText(/c9b54a4b-c44f-4fd6-afeb-a6889f4ad073/i)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.expediente }),
    );
    expect(screen.getByTestId("fiscal-dossier-body")).toBeInTheDocument();
  });

  it("shows Flete badge for primary billing scope", () => {
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.getAllByText("Flete").length).toBeGreaterThan(0);
  });

  it("sustituta con original ya cancelado: sin banner de reintento; Qué sigue · Enviar", () => {
    useInvoiceMock.mockImplementation((id: string) => {
      if (id === "parent-inv-1") {
        return {
          data: buildInvoice({
            id: "parent-inv-1",
            status: "cancelled",
            parentInvoiceId: null,
          }),
          isLoading: false,
          isError: false,
          error: null,
          refetch: refetchMock,
        };
      }
      return {
        data: buildInvoice({ parentInvoiceId: "parent-inv-1", status: "stamped" }),
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      };
    });

    renderPage();

    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
  });

  it("A-54: shows substitution-cancel-pending banner and hides mid-trip Sustituir", async () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (_module?: string, action?: string) =>
        action === "execute" || action === "read",
    );
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "inv-55",
          serie: "A",
          folio: 55,
          cfdiUuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          status: "stamped",
        },
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    const user = userEvent.setup();
    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Revisión de facturación pendiente"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sustituir$/i }),
    ).not.toBeInTheDocument();

    const resumeBtn = screen.getByRole("button", {
      name: invoicingCopy.detail.whatNext.resumeCancelCta,
    });
    expect(resumeBtn).toBeInTheDocument();
    const actions = screen.getByTestId("invoice-actions");
    expect(actions).toHaveAttribute("data-open-resume-cancel", "0");
    await user.click(resumeBtn);
    expect(actions).toHaveAttribute("data-open-resume-cancel", "1");
  });

  it("T-4: hijo en stamping ofrece Ver factura sustituta y no Reintentar cancelación", () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (_module?: string, action?: string) =>
        action === "execute" || action === "read",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampUnconfirmedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampUnconfirmedBody),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.stampUnconfirmedCta,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.resumeCancelCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).not.toBeInTheDocument();
  });

  it("A-73 pending_receiver: Actualizar estado CTA syncs when original awaits receptor", async () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (_module?: string, action?: string) =>
        action === "execute" || action === "read",
    );
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: false,
        operationalOutcome: "false_trip",
        status: "completed",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "cancellation_pending",
        satCancellationStatus: "pending_receiver",
        canCancelInvoice: true,
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "inv-58",
          serie: "A",
          folio: 58,
          cfdiUuid: "6a0f148d-750b-516d-b7dc-d9b8c923a2b9",
          status: "stamped",
        },
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-260927-0001",
            clientName: "INMOBILIARIA CVA",
            scheduledDeparture: "2026-09-27T12:00:00.000Z",
            baseRate: 28500,
            billingScope: "false_trip",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Gdl",
            destinationState: "JAL",
          },
        ],
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.consultSatTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.consultSatCta,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.resumeCancelCta,
      }),
    ).not.toBeInTheDocument();
  });

  it("A-73 requesting without reclaim: Qué sigue no abre el diálogo", () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (_module?: string, action?: string) =>
        action === "execute" || action === "read",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "stamped",
        satCancellationStatus: "requesting",
        activeReplacement: {
          id: "inv-59",
          serie: "A",
          folio: 59,
          cfdiUuid: null,
          status: "stamped",
        },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelBody),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.resumeCancelCta,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("invoice-actions")).toHaveAttribute(
      "data-open-resume-cancel",
      "0",
    );
  });

  it("requesting with reclaim: Qué sigue abre el resume", async () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (_module?: string, action?: string) =>
        action === "execute" || action === "read",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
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
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(
        invoicingCopy.detail.substitute.cancelFailedNoSatConnection,
      ),
    ).toBeInTheDocument();
    const actions = screen.getByTestId("invoice-actions");
    expect(actions).toHaveAttribute("data-open-resume-cancel", "0");
    await userEvent.setup().click(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.resumeCancelCta,
      }),
    );
    expect(actions).toHaveAttribute("data-open-resume-cancel", "1");
  });

  it("A-55: orients to original and does not show mid-trip Sustituir", () => {
    mockUseRole.mockReturnValue("manager");
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });
    useInvoiceMock.mockImplementation((id: string) => {
      if (id === "parent-inv-54") {
        return {
          data: buildInvoice({
            id: "parent-inv-54",
            status: "stamped",
            parentInvoiceId: null,
            activeReplacement: {
              id: "inv-1",
              serie: "A",
              folio: 55,
              cfdiUuid: null,
              status: "stamped",
            },
          }),
          isLoading: false,
          isError: false,
          error: null,
          refetch: refetchMock,
        };
      }
      return {
        data: buildInvoice({
          id: "inv-1",
          parentInvoiceId: "parent-inv-54",
          status: "stamped",
          trips: [
            {
              tripId: "trip-1",
              tripCode: "V-1",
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
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      };
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelBodySubstitute),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: invoicingCopy.detail.hint.substitutionCancelPendingLinkOriginal,
      }),
    ).toHaveAttribute("href", "/invoices/parent-inv-54");
    expect(
      screen.queryByText("Revisión de facturación pendiente"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sustituir$/i }),
    ).not.toBeInTheDocument();
  });

  it("accountant with partial substitution sees ask-manager hole, not Sustituir/Cancelar CTA", () => {
    mockUseRole.mockReturnValue("accountant");
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "stamped",
        activeReplacement: {
          id: "inv-55",
          serie: "A",
          folio: 55,
          cfdiUuid: null,
          status: "stamped",
        },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.resumeCancelTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.ownerHintAdminManager),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.resumeCancelCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.sendTitle),
    ).not.toBeInTheDocument();
  });

  it("hides substitution alert when cancelled substitute still has parentInvoiceId", () => {
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        parentInvoiceId: "parent-inv-1",
        status: "cancelled",
        hasStampedXml: false,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.queryByText(/Esta factura sustituye a/i)).not.toBeInTheDocument();
  });

  it("shows forbidden state on Axios 403", () => {
    useInvoiceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      // Interceptor leaves 403 as Axios (not ApiError) for auth handling.
      error: {
        isAxiosError: true,
        response: { status: 403 },
        message: "Request failed with status code 403",
      },
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.getByText("Acceso denegado")).toBeInTheDocument();
    expect(
      screen.getByText("No tienes permiso para ver esta factura."),
    ).toBeInTheDocument();
  });

  it("shows not found state on 404", () => {
    useInvoiceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new ApiError("Not found", 404),
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.getByText("Factura no encontrada")).toBeInTheDocument();
  });

  it("Qué sigue · Enviar sin enlaces a módulos (R13)", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendBody),
    ).toBeInTheDocument();
    expect(
      whatNextCard().getByRole("button", {
        name: invoicingCopy.detail.whatNext.sendCta,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ir a Envíos/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ir a Cobros/i })).not.toBeInTheDocument();
  });

  it("manager ve el mismo Qué sigue · Enviar", () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
  });

  it("sin permiso execute: Qué sigue · Enviar sin CTA", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "finance" && action === "read",
    );
    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.sendCta,
      }),
    ).not.toBeInTheDocument();
  });

  it("Qué sigue Enviar incrementa openSendRequestKey del toolbar", async () => {
    const user = userEvent.setup();
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    renderPage();

    const actions = screen.getByTestId("invoice-actions");
    expect(actions).toHaveAttribute("data-open-send", "0");

    await user.click(
      whatNextCard().getByRole("button", {
        name: invoicingCopy.detail.whatNext.sendCta,
      }),
    );

    expect(actions).toHaveAttribute("data-open-send", "1");
  });

  it("timbrada con saldo: Qué sigue prioriza Enviar sobre cobro", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        paymentMethod: "PPD",
        totalPaid: 0,
        balanceDue: 1160,
        dispatchSentAt: null,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();
  });

  it("timbrada ya enviada con saldo: Qué sigue · Registrar cobro", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        paymentMethod: "PPD",
        totalPaid: 0,
        balanceDue: 1160,
        dispatchSentAt: "2026-09-11T12:00:00.000Z",
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.collectTitle),
    ).toBeInTheDocument();
  });

  it("tabs Resumen · Cobros · Expediente · Historial (staff)", () => {
    renderPage();
    expect(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.summary }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.cobros }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.expediente }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.historial }),
    ).toBeInTheDocument();
  });

  it("R4: panel de error de timbrado en borrador", () => {
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        stampedAt: null,
        cfdiUuid: null,
        lastStampError: {
          code: "CP140",
          message: "CP inválido",
          pacCode: "301",
          hint: "Corrige el CP del destino",
          at: "2026-11-01T10:00:00.000Z",
          fieldRef: { kind: "stop", stopId: "stop-1" },
        },
        stampAttempts: [
          {
            id: "att-1",
            attemptedAt: "2026-11-01T10:00:00.000Z",
            attemptedBy: "u1",
            attemptedByName: "Rosa",
            outcome: "rejected",
            satCode: "CP140",
            pacCode: "301",
            pacMessage: "raw",
            fieldRef: { kind: "stop", stopId: "stop-1" },
          },
        ],
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.stampError.panelTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.stampError.noStampCost),
    ).toBeInTheDocument();
  });

  it.each([
    ["PAC_CONFIG_ERROR", 0],
    ["CODIGO_NUEVO", 0],
    ["PERSONA_MORAL_RETENTION_REQUIRED", 1],
  ])("HS-45: el panel con %s ofrece «Corregir y timbrar» %i veces", (code, times) => {
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        stampedAt: null,
        cfdiUuid: null,
        lastStampError: { code, message: "Falló", pacCode: null, hint: null, at: null },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    const panel = screen
      .getByText(invoicingCopy.detail.stampError.notSat.panelTitle)
      .closest("section")!;
    expect(
      within(panel).queryAllByRole("button", {
        name: invoicingCopy.detail.stampError.actionCorrectGeneric,
      }),
    ).toHaveLength(times);
  });

  it("M2-0 O-2: borrador con PAC_TRANSPORT_ERROR no muestra rechazo SAT; sí Timbrar", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        stampedAt: null,
        cfdiUuid: null,
        hasStampedXml: false,
        lastStampError: {
          code: "PAC_TRANSPORT_ERROR",
          message: "No se pudo conectar con el PAC",
          pacCode: null,
          hint: null,
          at: "2026-12-17T12:00:00.000Z",
        },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.queryByText(invoicingCopy.detail.stampError.panelTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.stampError.notStampedChip),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.stampErrorCta),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.stampCta,
      }),
    ).toBeInTheDocument();
  });

  it("R5: Historial muestra timeline con fuente", async () => {
    const user = userEvent.setup();
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        timeline: [
          {
            type: "stamped",
            at: "2026-06-01T12:05:00.000Z",
            by: null,
            byName: null,
          },
          {
            type: "draft_created",
            at: "2026-06-01T12:00:00.000Z",
            by: "user-1",
            byName: "Admin",
          },
        ],
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();
    await user.click(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.historial }),
    );
    expect(
      screen.getByText(invoicingCopy.detail.timeline.stamped),
    ).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.timeline.draftCreated),
    ).toBeInTheDocument();
  });

  it("portal no muestra tip de correo ni Historial (O6: el API no manda timeline)", () => {
    mockUseRole.mockReturnValue("client");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "invoices" && action === "execute",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({ timeline: undefined }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
    renderPage();
    expect(
      screen.getByRole("tab", { name: invoicingCopy.detail.tabs.datosComprobante }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: invoicingCopy.detail.tabs.historial }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.sendTitle),
    ).not.toBeInTheDocument();
  });

  it("auto-dispatch failed: badge + Qué sigue · Enviar (sin alert apilado)", async () => {
    const user = userEvent.setup();
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        dispatchSentAt: null,
        autoDispatch: {
          enabledForClient: true,
          lastScheduledRunId: "run-99",
          lastItemStatus: "failed",
          lastError: "smtp timeout",
        },
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.getByText(/Envío auto falló/i)).toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.send.autoDispatchFailedTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
    ).toBeInTheDocument();

    const actions = screen.getByTestId("invoice-actions");
    expect(actions).toHaveAttribute("data-open-send", "0");
    await user.click(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.sendCta,
      }),
    );
    expect(actions).toHaveAttribute("data-open-send", "1");
  });

  it("shows fiscal attention banner with textual Sustituir link for manager", () => {
    mockUseRole.mockReturnValue("manager");
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-260904-0004",
            clientName: "XENON",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.fiscalAttentionTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.fiscalAttentionCta,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sustituir factura$/i }),
    ).not.toBeInTheDocument();
  });

  it("accountant with fiscal attention does not see Sustituir; asks a manager", () => {
    mockUseRole.mockReturnValue("accountant");
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "completed",
        status: "in_progress",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        canSubstituteInvoice: true,
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-260904-0004",
            clientName: "XENON",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.fiscalAttentionTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sustituir$/i }),
    ).not.toBeInTheDocument();
    // F6 / RL2: mismo Qué sigue sin CTA; dueño en el cuerpo.
    expect(
      screen.getByText(/gerente o administrador/i),
    ).toBeInTheDocument();
  });

  it("hides fiscal attention Sustituir banner for false_trip and shows cancel CFDI banner instead", () => {
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "false_trip",
        invoicing: {
          hasActivePrimaryInvoice: true,
          hasActivePrincipalInvoice: true,
          primaryTransportInvoiceId: "inv-1",
          invoiceId: "inv-1",
          invoiceStatus: "stamped",
        },
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        canCancelInvoice: true,
        totalPaid: 0,
        balanceDue: 1160,
        payments: [],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.fiscalAttentionTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.fiscalAttentionCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.cancelOpTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.cancelOpCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.ownerHintAdminManager),
    ).toBeInTheDocument();
  });

  it("hides false_trip cancel CFDI banner when principal is no longer active (#32)", () => {
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "false_trip",
        invoicing: {
          hasActivePrimaryInvoice: false,
          hasActivePrincipalInvoice: false,
          primaryTransportInvoiceId: null,
          invoiceId: "inv-1",
          invoiceStatus: "cancelled",
        },
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.queryByText("Cancela la factura de flete"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Atención fiscal")).not.toBeInTheDocument();
  });

  it("post-cancel + cobros: blocked notice + Ver pagos, nunca Sustituir", () => {
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "standard",
        status: "cancelled",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        canCancelInvoice: false,
        canSubstituteInvoice: true,
        totalPaid: 500,
        payments: [],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.cancelBlockedTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.fiscalAttentionCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.fiscalAttentionTitle),
    ).not.toBeInTheDocument();
  });

  it("post-cancel sin cobros: orienta a Cancelar (no Sustituir)", () => {
    useTripMock.mockReturnValue({
      data: {
        requiresFiscalAttention: true,
        operationalOutcome: "standard",
        status: "cancelled",
      },
    });
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        canCancelInvoice: true,
        canSubstituteInvoice: true,
        totalPaid: 0,
        payments: [],
        trips: [
          {
            tripId: "trip-1",
            tripCode: "V-1",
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
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.cancelOpTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.cancelOpCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.whatNext.ownerHintAdminManager),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.fiscalAttentionCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(invoicingCopy.detail.whatNext.fiscalAttentionTitle),
    ).not.toBeInTheDocument();
  });

  it("cliente F7: estados por pago y oculta badge de envío", () => {
    mockUseRole.mockReturnValue("client");
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        portalPaymentStatus: "por_pagar",
        totalPaid: 0,
        balanceDue: 1160,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
    renderPage();

    expect(screen.getAllByText("Por pagar").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Facturado")).not.toBeInTheDocument();
    expect(screen.queryByText("Timbrada")).not.toBeInTheDocument();
    expect(screen.queryByText("Enviada")).not.toBeInTheDocument();
    expect(screen.queryByText("No enviada")).not.toBeInTheDocument();
  });

  it("cliente: el aviso de vencida lleva la fecha de la factura (HS-76)", () => {
    mockUseRole.mockReturnValue("client");
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "stamped",
        portalPaymentStatus: "vencida",
        dueDate: "2026-10-29",
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });
    renderPage();
    expect(screen.getByText(/Venció el 29 oct\.? 2026\./)).toBeInTheDocument();
    expect(screen.queryByText(/Venció el —/)).toBeNull();
  });

  it("cliente F7: cancelación pedida explicada (CP5)", () => {
    mockUseRole.mockReturnValue("client");
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "cancellation_pending",
        portalPaymentStatus: "cancelada",
        satCancellationStatus: "pending_receiver",
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getAllByText(invoicingCopy.detail.hint.portalCancelRequestedTitle)
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(invoicingCopy.detail.hint.portalCancelRequestedBody),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Timbrar$/i }),
    ).not.toBeInTheDocument();
  });

  it("cliente 403: no es tuya o pide vínculo; back a Mis facturas", () => {
    mockUseRole.mockReturnValue("client");
    useInvoiceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: {
        isAxiosError: true,
        response: { status: 403 },
        message: "Request failed with status code 403",
      },
      refetch: refetchMock,
    });

    renderPage();

    expect(screen.getByText("Acceso denegado")).toBeInTheDocument();
    expect(
      screen.getByText(invoicingCopy.detail.forbidden.descriptionClient),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.header.backToClientInvoices,
      }),
    ).toBeInTheDocument();
  });

  it("borrador listo: Qué sigue · Timbrar (R9)", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        (resource === "invoices" && action === "execute") ||
        (resource === "finance" && action === "read"),
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        cfdiUuid: null,
        hasStampedXml: false,
        stampedAt: null,
        lastStampError: null,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: invoicingCopy.detail.whatNext.stampCta,
      }),
    ).toBeInTheDocument();
  });

  it("borrador sin execute: Qué sigue · Timbrar sin CTA", () => {
    mockHasPermission.mockImplementation(
      (resource?: string, action?: string) =>
        resource === "finance" && action === "read",
    );
    useInvoiceMock.mockReturnValue({
      data: buildInvoice({
        status: "draft",
        cfdiUuid: null,
        hasStampedXml: false,
        stampedAt: null,
        lastStampError: null,
      }),
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchMock,
    });

    renderPage();

    expect(
      screen.getByText(invoicingCopy.detail.whatNext.stampTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: invoicingCopy.detail.whatNext.stampCta,
      }),
    ).not.toBeInTheDocument();
  });

  it("retries load on server error", async () => {
    const user = userEvent.setup();
    useInvoiceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new ApiError("Server error", 500),
      refetch: refetchMock,
    });

    renderPage();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(refetchMock).toHaveBeenCalled();
  });

  describe("Qué sigue sin destinatarios (pedido enviar-cliente-sin-destinatarios)", () => {
    const noRecipients = {
      data: {
        clientId: "client-1",
        clientName: "PUBLICO EN GENERAL",
        recipients: [],
        isGlobalInvoice: false,
      },
      isError: false,
    };

    it("gerente: ámbar «Falta a quién enviar» con botón a la ficha", () => {
      mockUseRole.mockReturnValue("manager");
      mockHasPermission.mockImplementation(
        (resource?: string, action?: string) =>
          (resource === "finance" && action === "read") ||
          (resource === "invoices" && action === "execute") ||
          (resource === "clients" && action === "update"),
      );
      useInvoiceSendRecipientsMock.mockReturnValue(noRecipients);
      useInvoiceMock.mockReturnValue({
        data: buildInvoice({ status: "stamped" }),
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      });

      renderPage();

      expect(
        screen.getByText(invoicingCopy.detail.whatNext.noRecipientsTitle),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(invoicingCopy.detail.whatNext.sendTitle),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name: invoicingCopy.detail.whatNext.noRecipientsCta,
        }),
      ).toBeInTheDocument();
    });

    it("contador: sin botón primario, aviso de quién lo agrega y enlace a la ficha", () => {
      mockUseRole.mockReturnValue("accountant");
      mockHasPermission.mockImplementation(
        (resource?: string, action?: string) =>
          (resource === "finance" && action === "read") ||
          (resource === "invoices" && action === "execute"),
      );
      useInvoiceSendRecipientsMock.mockReturnValue(noRecipients);
      useInvoiceMock.mockReturnValue({
        data: buildInvoice({ status: "stamped" }),
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      });

      renderPage();

      expect(
        screen.getByText(invoicingCopy.detail.whatNext.noRecipientsTitle),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", {
          name: invoicingCopy.detail.whatNext.noRecipientsCta,
        }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(invoicingCopy.detail.whatNext.noRecipientsOwnerHint),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: invoicingCopy.detail.whatNext.noRecipientsViewClient,
        }),
      ).toHaveAttribute("href", "/clients/client-1");
    });

    // Pulido 2026-12-06-envio-sin-destinatarios-pulido (H-1 / H-3).
    const stampedWithExecute = () => {
      mockHasPermission.mockImplementation(
        (resource?: string, action?: string) =>
          (resource === "finance" && action === "read") ||
          (resource === "invoices" && action === "execute"),
      );
      useInvoiceMock.mockReturnValue({
        data: buildInvoice({ status: "stamped" }),
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      });
    };
    const stripCopy = invoicingCopy.detail.strip;

    it("H-1: factura global sin destinatarios → franja «Sin envío por correo»", () => {
      stampedWithExecute();
      useInvoiceSendRecipientsMock.mockReturnValue({
        ...noRecipients,
        data: { ...noRecipients.data, isGlobalInvoice: true },
      });

      renderPage();

      const cell = within(screen.getByTestId("invoice-strip-dispatch"));
      expect(cell.getByText(stripCopy.notRequired)).toBeInTheDocument();
      expect(cell.getByText(stripCopy.notRequiredDetail)).toBeInTheDocument();
      expect(cell.queryByText(stripCopy.unsent)).not.toBeInTheDocument();
    });

    it("H-1: no global sin destinatarios → franja sigue «Sin enviar»", () => {
      stampedWithExecute();
      useInvoiceSendRecipientsMock.mockReturnValue(noRecipients);

      renderPage();

      const cell = within(screen.getByTestId("invoice-strip-dispatch"));
      expect(cell.getByText(stripCopy.unsent)).toBeInTheDocument();
      expect(cell.queryByText(stripCopy.notRequired)).not.toBeInTheDocument();
    });

    it("H-3 / D5: al volver de la ficha con correo nuevo, Qué sigue pasa a Enviar", () => {
      stampedWithExecute();
      useInvoiceSendRecipientsMock.mockReturnValue(noRecipients);

      const first = renderPage();
      expect(
        screen.getByText(invoicingCopy.detail.whatNext.noRecipientsTitle),
      ).toBeInTheDocument();
      // El detalle pide destinatarios siempre frescos (refetch al montar).
      expect(useInvoiceSendRecipientsMock).toHaveBeenCalledWith(
        "inv-1",
        true,
        { alwaysFresh: true },
      );
      first.unmount(); // sale a la ficha del cliente

      useInvoiceSendRecipientsMock.mockReturnValue({
        ...noRecipients,
        data: {
          ...noRecipients.data,
          recipients: [
            { key: "billing", kind: "billing_email", label: "Correo de facturación", email: "facturas@cliente.example.com" },
          ],
        },
      });
      renderPage("inv-1", { from: "/clients/client-1" });

      expect(
        screen.getByText(invoicingCopy.detail.whatNext.sendTitle),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(invoicingCopy.detail.whatNext.noRecipientsTitle),
      ).not.toBeInTheDocument();
    });
  });

  describe("M2-0 salida del timbrado colgado", () => {
    const cp = invoicingCopy.detail.whatNext;

    function consultResult(
      overrides: Partial<ConsultPacResult> = {},
    ): ConsultPacResult {
      return {
        invoice: buildInvoice({
          status: "stamping",
          cfdiUuid: null,
          stampedAt: null,
        }),
        recovered: false,
        pacMessage: null,
        outcome: "unresponsive",
        canRetryStamp: false,
        retryAfterSeconds: null,
        ...overrides,
      };
    }

    function renderStamping() {
      mockUseRole.mockReturnValue("admin");
      mockHasPermission.mockImplementation(
        (resource?: string, action?: string) =>
          resource === "invoices" && action === "execute",
      );
      useInvoiceMock.mockReturnValue({
        data: buildInvoice({ status: "stamping", cfdiUuid: null, stampedAt: null }),
        isLoading: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      });
      return renderPage();
    }

    function emit(result: ConsultPacResult) {
      act(() => {
        consultPacOptions.onSuccess?.(result, "inv-1");
      });
    }

    it("«Consultar en el PAC» dispara la consulta de esa factura", async () => {
      const user = userEvent.setup();
      renderStamping();

      await user.click(screen.getByRole("button", { name: cp.consultPacCta }));

      expect(consultPacMutateMock).toHaveBeenCalledWith("inv-1");
    });

    it("stamped: aviso de timbre recuperado", () => {
      renderStamping();
      emit(consultResult({ outcome: "stamped", recovered: true }));

      expect(toastMock).toHaveBeenCalledWith({
        variant: "success",
        title: "La factura ya estaba timbrada. Se recuperó el timbre.",
        description: undefined,
      });
    });

    it("released_to_draft: avisa que volvió a borrador (no lo trata como timbrada)", () => {
      renderStamping();
      emit(consultResult({ outcome: "released_to_draft" }));

      expect(toastMock).toHaveBeenCalledTimes(1);
      expect(toastMock).toHaveBeenCalledWith({
        variant: "info",
        title:
          "El PAC confirmó que no se timbró. La factura volvió a borrador.",
        description: undefined,
      });
    });

    it("unresponsive con plazo: avisa y pide volver a consultar en minutos redondeados hacia arriba", () => {
      renderStamping();
      emit(consultResult({ retryAfterSeconds: 61 }));

      expect(toastMock).toHaveBeenCalledWith({
        variant: "warning",
        title: "El PAC todavía no confirma esta factura.",
        description: "Vuelve a consultar en 2 minutos.",
      });
    });

    it("unresponsive sin plazo ni reintento: remite a soporte, sin frase de minutos", () => {
      renderStamping();
      emit(consultResult());

      const toast = toastMock.mock.calls[0][0] as { description?: string };
      expect(toast.description).not.toMatch(/Vuelve a consultar/);
      expect(toast.description).toMatch(/soporte o a administración/);
    });

    it("API anterior a M2-0 sin timbre recuperado: conserva el aviso previo", () => {
      renderStamping();
      emit(
        consultResult({ outcome: null, pacMessage: "Sin respuesta del PAC" }),
      );

      expect(toastMock).toHaveBeenCalledWith({
        title: cp.consultPacCta,
        description: "Sin respuesta del PAC",
      });
    });

    it("tras unresponsive deja el plazo en «Qué sigue» y pasa el resultado a las acciones", () => {
      consultPacData = consultResult({ retryAfterSeconds: 120 });
      renderStamping();

      expect(
        screen.getByText(/Vuelve a consultar en 2 minutos\./),
      ).toBeInTheDocument();
      expect(screen.getByTestId("invoice-actions")).toHaveAttribute(
        "data-consult-outcome",
        "unresponsive",
      );
    });

    it("no muestra el estado interno ni «Timbrar» en una factura colgada", () => {
      consultPacData = consultResult({ canRetryStamp: true });
      renderStamping();

      expect(screen.queryByText(/stamping/i)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Timbrar$/ }),
      ).not.toBeInTheDocument();
    });
  });
});
