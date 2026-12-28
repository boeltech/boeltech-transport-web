import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SettlementDetailPage } from "./SettlementDetailPage";
import type { DriverSettlement } from "../../domain/entities";

const mockUseAuth = vi.fn();
const mockGetSettlementById = vi.fn();
const mockSubmitSettlement = vi.fn();
const mockDownloadReceipt = vi.fn();
const mockToast = vi.fn();
const mockApproveSettlement = vi.fn();
const mockGetAdjustmentContext = vi.fn();

vi.mock("@features/auth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    isLoading: false,
    isAuthenticated: true,
    role: "accountant",
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  };
});

vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    getSettlementById: (...args: unknown[]) => mockGetSettlementById(...args),
    submitSettlement: (...args: unknown[]) => mockSubmitSettlement(...args),
    downloadReceipt: (...args: unknown[]) => mockDownloadReceipt(...args),
    approveSettlement: (...args: unknown[]) => mockApproveSettlement(...args),
    getAdjustmentContext: (...args: unknown[]) => mockGetAdjustmentContext(...args),
    rejectSettlement: vi.fn(),
    disburseSettlement: vi.fn(),
    listOperators: vi.fn().mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 1 },
    }),
    getSettings: vi.fn().mockResolvedValue({
      voboThresholdMxn: 0,
      activeApproverCount: 2,
      activeExecutorCount: 2,
    }),
  },
}));

vi.mock("@features/approvals/application", async () => {
  const hooks = await import(
    "@features/approvals/application/hooks/useSelfApprovalPolicy"
  );
  return {
    invalidateSelfApprovalPolicy: hooks.invalidateSelfApprovalPolicy,
    useSelfActionForbiddenHandler: hooks.useSelfActionForbiddenHandler,
    invalidateApprovalsRelatedQueries: vi.fn(),
    useSelfApprovalPolicy: () => ({
      data: {
        advanceApprove: { allowed: false, activeCounterpartCount: 1 },
        advanceDisburse: { allowed: false, activeCounterpartCount: 1 },
        settlementApprove: { allowed: false, activeCounterpartCount: 1 },
        settlementDisburse: { allowed: false, activeCounterpartCount: 1 },
        tripExpenseApprove: { allowed: false, activeCounterpartCount: 1 },
      },
    }),
  };
});

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

const pendingSettlement: DriverSettlement = {
  id: "set-detail-1",
  tenantId: "tenant-1",
  settlementNumber: "LIQ-202609-0001",
  employeeId: "emp-1",
  employeeFullName: "Pedro Infante",
  agreementSnapshot: { currency: "MXN" },
  periodStart: "2026-09-01",
  periodEnd: "2026-09-15",
  status: "pending_approval",
  totalTripsCommission: 2500,
  totalBaseSalary: 0,
  totalReimbursableExpenses: 0,
  totalBonuses: 0,
  totalAdvancesDeducted: 0,
  totalOtherDeductions: 0,
  grossAmount: 2500,
  netAmount: 2500,
  currency: "MXN",
  submittedBy: "user-creator-123",
  disbursedAt: null,
  disbursedBy: null,
  disbursementMethod: null,
  disbursementReference: null,
  approvedAt: null,
  approvedBy: null,
  rejectionReason: null,
  notes: null,
  createdAt: "2026-09-15T10:00:00Z",
  updatedAt: "2026-09-15T10:00:00Z",
  items: [],
};

describe("SettlementDetailPage self-approval (H9)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSettlementById.mockResolvedValue(pendingSettlement);
    mockUseAuth.mockReturnValue({
      user: {
        id: "user-approver-999",
        fullName: "Auditor",
        tenant: { name: "Tenant" },
      },
      isAuthenticated: true,
    });
  });

  it("muestra Autorizar cuando el revisor no es el solicitante", async () => {
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: /Autorizar/i })).toBeInTheDocument();
  });

  it("vuelve a en autorización cuando viene con state.from", async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    function QueueProbe() {
      const location = useLocation();
      return <div>{`${location.pathname}${location.search}`}</div>;
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: "/finance/operator-payments/set-detail-1",
              state: { from: "/finance/operator-payments?bucket=approval" },
            },
          ]}
        >
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
            <Route
              path="/finance/operator-payments"
              element={<QueueProbe />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    // NL2: staff detail uses crumbs; from=approval bucket → link «Pagos».
    await user.click(screen.getByRole("link", { name: "Pagos" }));
    expect(screen.getByText("/finance/operator-payments?bucket=approval")).toBeInTheDocument();
  });

  it("no muestra Autorizar cuando submittedBy === user.id", async () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: "user-creator-123",
        fullName: "Creador",
        tenant: { name: "Tenant" },
      },
      isAuthenticated: true,
    });
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.getByText("Enviada por ti")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Autorizar/i })).not.toBeInTheDocument();
  });

  it("H4: el paso Elaboró muestra el nombre que ahora llena el API", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      createdByName: "Ana Capataz",
      submittedByName: "Ana Capataz",
    });
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.getByText("Elaboró")).toBeInTheDocument();
    expect(screen.getByText("Ana Capataz")).toBeInTheDocument();
  });

  it("H4: sin nombres del API el paso Elaboró queda vacío (regresión previa)", async () => {
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.queryByText("Ana Capataz")).not.toBeInTheDocument();
  });

  it("D3′: muestra evidencia self-segregated en el timeline", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "disbursed",
      approvedAt: "2026-09-16T11:00:00Z",
      approvedBy: "user-solo",
      approvedByName: "Admin Único",
      disbursedAt: "2026-09-16T12:00:00Z",
      disbursedBy: "user-solo",
      disbursedByName: "Admin Único",
      disbursementMethod: "bank_transfer",
      disbursementReference: "SPEI-9",
      selfSegregatedApproval: true,
      approverCountAtApprove: 1,
      selfSegregatedDisbursement: true,
      executorCountAtDisburse: 1,
    });
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(
      screen.getByText("Nadie más podía autorizarlo."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Nadie más podía registrarlo."),
    ).toBeInTheDocument();
    expect(screen.getByText("Autorregistrado")).toBeInTheDocument();
    expect(screen.getByText("Autoaprobado")).toBeInTheDocument();
    expect(screen.queryByText("Enviada por ti")).not.toBeInTheDocument();
  });

  it("P2-2: una liquidación autorrechazada no muestra «Autoaprobado»", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "rejected",
      rejectionReason: "Montos incorrectos",
      selfSegregatedApproval: true,
      approverCountAtApprove: 1,
    });
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.queryByText("Autoaprobado")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Nadie más podía autorizarlo."),
    ).not.toBeInTheDocument();
  });
});

describe("SettlementDetailPage F6c (ADR-0085 E10)", () => {
  function CreateProbe() {
    const location = useLocation();
    return <div data-testid="create-probe">{`${location.pathname}${location.search}`}</div>;
  }

  function renderDetail() {
    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/new" element={<CreateProbe />} />
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: "user-approver-999", fullName: "Auditor", tenant: { name: "Tenant" } },
      isAuthenticated: true,
    });
    mockSubmitSettlement.mockResolvedValue({ ...pendingSettlement });
  });

  it("D25 / H1–H3: pendiente ofrece Devolver · Autorizar · Más (Corregir en ⋯, sin recibo)", async () => {
    const user = userEvent.setup();
    mockGetSettlementById.mockResolvedValue(pendingSettlement);
    renderDetail();

    await waitFor(() => {
      expect(screen.getAllByText("LIQ-202609-0001").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: /Autorizar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Más acciones/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Devolver para corregir/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Corregir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Rechazar$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /recibo/i })).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Si solo hay un error corregible, devuelve el pago/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Más acciones/i }));
    expect(await screen.findByRole("menuitem", { name: "Corregir" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /recibo/i })).not.toBeInTheDocument();
  });

  const approvedSettlement: DriverSettlement = {
    ...pendingSettlement,
    status: "approved",
    approvedAt: "2026-09-16T10:00:00Z",
    approvedBy: "user-approver-999",
    approvedByName: "Auditor",
  };
  const paidSettlement: DriverSettlement = {
    ...approvedSettlement,
    status: "disbursed",
    disbursedAt: "2026-09-17T10:00:00Z",
    disbursedBy: "user-executor-1",
    disbursedByName: "Tesorería",
    disbursementMethod: "cash",
  };

  it("pagado: «Recibo para firma» es primaria, descarga del API y no se duplica", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    mockDownloadReceipt.mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve)),
    );
    mockGetSettlementById.mockResolvedValue(paidSettlement);
    renderDetail();

    const button = await screen.findByRole("button", { name: "Recibo para firma" });
    expect(button.className).toMatch(/bg-primary/);
    await user.dblClick(button);

    expect(mockDownloadReceipt).toHaveBeenCalledTimes(1);
    expect(mockDownloadReceipt).toHaveBeenCalledWith("set-detail-1", "LIQ-202609-0001");
    expect(screen.getByRole("button", { name: "Preparando recibo…" })).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    finish();
    expect(await screen.findByRole("button", { name: "Recibo para firma" })).toBeEnabled();
  });

  it("autorizado: «Recibo pendiente de pago» es secundaria y va después de la primaria", async () => {
    mockGetSettlementById.mockResolvedValue(approvedSettlement);
    renderDetail();

    const receipt = await screen.findByRole("button", { name: "Recibo pendiente de pago" });
    expect(receipt.className).toMatch(/border-input/);
    const more = screen.getByRole("button", { name: /Más acciones/i });
    expect(
      receipt.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Recibo para firma" })).not.toBeInTheDocument();
  });

  it("si el recibo falla, avisa con el motivo y deja reintentar", async () => {
    const user = userEvent.setup();
    mockDownloadReceipt.mockRejectedValue(new Error("Pago no disponible."));
    mockGetSettlementById.mockResolvedValue(paidSettlement);
    renderDetail();

    await user.click(await screen.findByRole("button", { name: "Recibo para firma" }));

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({
        title: "No se pudo descargar el recibo",
        description: "Pago no disponible.",
        variant: "destructive",
      }),
    );
    expect(screen.getByRole("button", { name: "Recibo para firma" })).toBeEnabled();
  });

  it("criterio 6: rechazada ofrece «Armar pago nuevo con este periodo»", async () => {
    const user = userEvent.setup();
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "rejected",
      rejectionReason: "Montos incorrectos",
    });
    renderDetail();

    await user.click(
      await screen.findByRole("button", { name: /Armar pago nuevo con este periodo/i }),
    );

    const target = screen.getByTestId("create-probe").textContent ?? "";
    expect(target).toContain("/finance/operator-payments/new?");
    expect(target).toContain("employeeId=emp-1");
    expect(target).toContain("periodStart=2026-09-01");
    expect(target).toContain("periodEnd=2026-09-15");
    expect(screen.queryByRole("button", { name: "Corregir" })).not.toBeInTheDocument();
  });

  it("criterio 1: devuelta muestra el motivo, abre el Sheet y permite reenviar sin cambios", async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      user: { id: "user-creator-123", fullName: "Creador", tenant: { name: "Tenant" } },
      isAuthenticated: true,
    });
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "draft",
      advancesReserved: true,
      approval: {
        flowStatus: "returned",
        stepCurrent: null,
        stepsTotal: 1,
        pendingFor: { roles: [], users: [] },
        signedSteps: [],
        routedBy: {
          tierIndex: null,
          minAmount: null,
          matchedConditions: [],
          policyVersion: null,
          lazy: false,
        },
        canAct: false,
        cannotActReason: null,
        escalated: false,
        reapproval: null,
        returned: {
          reason: "Falta el bono de puntualidad",
          reasonCode: "other",
          returnedBy: "user-approver-999",
          returnedByName: "Ana",
          returnedAt: "2026-09-16T11:00:00Z",
        },
      },
    });
    renderDetail();

    expect(await screen.findByText(/Falta el bono de puntualidad/)).toBeInTheDocument();
    // D15: el reenvío vive en la alerta, no se duplica en el header.
    expect(screen.queryByRole("button", { name: /Enviar a autorización/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Corregir y reenviar" }));
    expect(
      await screen.findByText("Corregir pago LIQ-202609-0001"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar y reenviar" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await user.click(screen.getByRole("button", { name: "Reenviar sin cambios" }));
    await waitFor(() => expect(mockSubmitSettlement).toHaveBeenCalledWith("set-detail-1"));
  });
});

describe("SettlementDetailPage F2 DetailAlertCard.action (D7)", () => {
  function CreateProbe() {
    const location = useLocation();
    return <div data-testid="create-probe">{`${location.pathname}${location.search}`}</div>;
  }

  function renderDetail() {
    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/new" element={<CreateProbe />} />
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: "user-approver-999", fullName: "Auditor", tenant: { name: "Tenant" } },
      isAuthenticated: true,
    });
  });

  it("cancelado: CTA en DetailAlertCard.action arma pago nuevo", async () => {
    const user = userEvent.setup();
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "cancelled",
    });
    renderDetail();

    const alert = await screen.findByTestId("settlement-cancelled-alert");
    expect(alert).toHaveTextContent("Pago cancelado");
    expect(alert).toHaveTextContent(
      "Sus viajes, sueldo y reembolsos quedaron libres para armar un pago nuevo.",
    );

    await user.click(
      screen.getByRole("button", { name: /Armar pago nuevo con este período/i }),
    );

    const target = screen.getByTestId("create-probe").textContent ?? "";
    expect(target).toContain("/finance/operator-payments/new?");
    expect(target).toContain("employeeId=emp-1");
    expect(target).toContain("periodStart=2026-09-01");
    expect(target).toContain("periodEnd=2026-09-15");
  });

  it("rechazado: CTA en DetailAlertCard.action (job) sin tocar ReturnedAlert", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "rejected",
      rejectionReason: "Montos incorrectos",
    });
    renderDetail();

    const alert = await screen.findByTestId("settlement-rejected-alert");
    expect(alert).toHaveTextContent("Pago rechazado por gerencia");
    expect(alert).toHaveTextContent("Montos incorrectos");
    expect(
      screen.getByRole("button", { name: /Armar pago nuevo con este periodo/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Devuelta para corregir/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archivar" })).toBeInTheDocument();
  });

  it("rechazado ya pagado con otro folio: enlaza al folio y no ofrece armarlo otra vez", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "rejected",
      rejectionReason: "Montos incorrectos",
      coveredBySettlement: {
        id: "stl-9",
        settlementNumber: "LIQ-9",
        status: "disbursed",
      },
    });
    renderDetail();

    const alert = await screen.findByTestId("settlement-rejected-alert");
    expect(alert).toHaveTextContent("Este periodo ya se pagó con LIQ-9");
    expect(alert).toHaveTextContent("Si quedó un viaje sin pagar, lo verás en «Por armar».");
    expect(screen.getByRole("button", { name: "Ver LIQ-9" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archivar" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Armar pago nuevo/i }),
    ).not.toBeInTheDocument();
  });

  it("rechazado archivado: no dice que sus viajes quedaron libres ni ofrece rearmar", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      status: "cancelled",
      rejectionReason: "Montos incorrectos",
    });
    renderDetail();

    const alert = await screen.findByTestId("settlement-cancelled-alert");
    expect(alert).toHaveTextContent("Pago rechazado, archivado");
    expect(
      screen.queryByRole("button", { name: /Armar pago nuevo/i }),
    ).not.toBeInTheDocument();
  });
});

describe("SettlementDetailPage F4 fórmula 5 términos + Regla aplicada", () => {
  function settlementItem(
    overrides: Partial<NonNullable<DriverSettlement["items"]>[number]>,
  ): NonNullable<DriverSettlement["items"]>[number] {
    return {
      id: "item",
      settlementId: "set-detail-1",
      itemType: "bonus",
      tripId: null,
      tripExpenseId: null,
      advanceId: null,
      description: "",
      quantity: 1,
      unitRate: 0,
      amount: 0,
      isDeduction: false,
      createdAt: "2026-09-15T10:00:00Z",
      ...overrides,
    };
  }

  function renderDetail() {
    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/finance/operator-payments/set-detail-1"]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: "user-approver-999", fullName: "Auditor", tenant: { name: "Tenant" } },
      isAuthenticated: true,
    });
  });

  it("muestra fórmula 5 términos, columna Regla aplicada e inspector (CA F4.7–F4.9)", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...pendingSettlement,
      totalTripsCommission: 2733,
      totalBaseSalary: 4500,
      totalAdvancesDeducted: 2500,
      totalOtherDeductions: 200,
      grossAmount: 8033,
      netAmount: 5333,
      items: [
        settlementItem({
          id: "trip",
          itemType: "trip_commission",
          tripId: "trip-1",
          tripCode: "TRP-260908-0003",
          description: "Comisión de viaje TRP-260908-0003 (Amazon México → Estadio BBVA · Foráneo)",
          unitRate: 2733,
          amount: 2733,
          calculationDetails: {
            appliedRule: "920 km × $3.00",
            routeType: "long_haul",
            distanceKm: 920,
          },
        }),
        settlementItem({
          id: "salary",
          itemType: "base_salary",
          description: "Sueldo base fijo (Semanal)",
          unitRate: 4500,
          amount: 4500,
        }),
        settlementItem({
          id: "advance",
          itemType: "advance_deduction",
          advanceId: "adv-1",
          description: "Descuento de anticipo",
          unitRate: 2500,
          amount: 2500,
          isDeduction: true,
        }),
      ],
    });
    renderDetail();

    await screen.findAllByText("LIQ-202609-0001");

    const formula = screen.getByTestId("settlement-payment-formula");
    expect(formula).toHaveTextContent("Por viajes");
    expect(formula).toHaveTextContent("Sueldo y fijos");
    expect(formula).toHaveTextContent("Reembolsos");
    expect(formula).toHaveTextContent("Anticipos y descuentos");
    expect(formula).toHaveTextContent("A pagar");
    expect(formula).toHaveTextContent("$5,333.00");

    expect(screen.getByTestId("settlement-trips-rule-table")).toHaveTextContent(
      "Regla aplicada",
    );
    expect(screen.getByText("920 km × $3.00")).toBeInTheDocument();
    expect(screen.getByTestId("settlement-detail-inspector")).toHaveTextContent(
      "Por qué este monto",
    );
  });
});

describe("SettlementDetailPage · ajustes", () => {
  const paid: DriverSettlement = {
    ...pendingSettlement,
    settlementKind: "regular",
    status: "disbursed",
    disbursedAt: "2026-09-16T12:00:00Z",
    disbursementMethod: "cash",
    correctedNetAmount: 2900,
    adjustments: [
      {
        id: "adj-1",
        settlementNumber: "LIQ-202609-0008",
        status: "disbursed",
        delta: 400,
        resolution: "separate_payment",
        reason: "Faltó la maniobra",
        takenBy: null,
        balanceRemaining: null,
      },
      {
        id: "adj-2",
        settlementNumber: "LIQ-202609-0009",
        status: "rejected",
        delta: -100,
        resolution: "deduct",
        reason: "No procedía",
        takenBy: null,
        balanceRemaining: null,
      },
    ],
  };
  const adjustment: DriverSettlement = {
    ...pendingSettlement,
    id: "adj-9",
    settlementNumber: "LIQ-202609-0020",
    settlementKind: "adjustment",
    grossAmount: 0,
    netAmount: 0,
    adjusts: { id: "set-detail-1", settlementNumber: "LIQ-202609-0001" },
    adjustment: {
      delta: -1200,
      resolution: "deduct",
      reason: "Se capturó mal el sueldo",
      periodCap: 500,
      agreedOn: null,
    },
  };

  const renderDetail = (search = "") =>
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={[`/finance/operator-payments/set-detail-1${search}`]}>
          <Routes>
            <Route path="/finance/operator-payments/:id" element={<SettlementDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: "user-approver-999", fullName: "Auditor", tenant: { name: "Tenant" } },
      isAuthenticated: true,
    });
  });

  it("muestra el total vigente y dice qué ajuste no cuenta", async () => {
    mockGetSettlementById.mockResolvedValue(paid);
    renderDetail();
    const card = await screen.findByTestId("settlement-adjustments-card");
    expect(card).toHaveTextContent("LIQ-202609-0008");
    expect(screen.getAllByText("No cuenta en el total")).toHaveLength(1);
    expect(screen.getByTestId("settlement-corrected-total")).toHaveTextContent("$2,900.00");
  });

  it("«Ajustar este pago» abre la hoja; `?adjust=1` la abre de entrada", async () => {
    mockGetSettlementById.mockResolvedValue(paid);
    mockGetAdjustmentContext.mockReturnValue(new Promise(() => {}));
    const first = renderDetail();
    await userEvent.click(await screen.findByRole("button", { name: "Ajustar este pago" }));
    expect(await screen.findByTestId("adjust-payment-sheet")).toBeInTheDocument();
    first.unmount();

    renderDetail("?adjust=1");
    expect(await screen.findByTestId("adjust-payment-sheet")).toBeInTheDocument();
  });

  it("un pago sin entregar no se ajusta, aunque la URL lo pida", async () => {
    mockGetSettlementById.mockResolvedValue(pendingSettlement);
    renderDetail("?adjust=1");
    await screen.findAllByText("LIQ-202609-0001");
    expect(screen.queryByTestId("adjust-payment-sheet")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajustar este pago" })).not.toBeInTheDocument();
  });

  it("al autorizar un descuento se ve el aviso legal y se manda cuál se vio", async () => {
    mockGetSettlementById.mockResolvedValue(adjustment);
    let answer: (value: unknown) => void = () => {};
    mockGetAdjustmentContext.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockApproveSettlement.mockResolvedValue({ ...adjustment, status: "approved" });
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: /Autorizar/ }));
    const confirm = await screen.findByRole("button", { name: "Sí, autorizar ajuste" });
    expect(confirm).toBeDisabled();
    answer({ deductionNotice: { code: "contractor", version: "v2" } });

    expect(await screen.findByTestId("deduction-notice")).toHaveTextContent(
      "está registrado como contratista",
    );
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    await waitFor(() => expect(mockApproveSettlement).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(mockApproveSettlement.mock.calls[0])).toContain(
      '"deductionNoticeSeen":{"code":"contractor","version":"v2"}',
    );
  });

  it("H4: un pago de más ya descontado lo dice en su propio detalle", async () => {
    const approved: DriverSettlement = { ...adjustment, id: "set-detail-1", status: "approved", adjusts: { id: "orig-1", settlementNumber: "LIQ-202609-0001" } };
    const original = (balanceRemaining: number): DriverSettlement => ({
      ...paid,
      id: "orig-1",
      adjustments: [
        { ...paid.adjustments![0]!, id: "set-detail-1", status: "approved", delta: -1200, resolution: "deduct", balanceRemaining },
      ],
    });
    mockGetSettlementById.mockImplementation((id: string) =>
      Promise.resolve(id === "orig-1" ? original(0) : approved),
    );
    const first = renderDetail();
    expect(await screen.findByTestId("adjustment-progress")).toHaveTextContent("Ya se descontó completo");
    expect(screen.getByText("Descontado")).toBeInTheDocument();
    expect(screen.queryByText("Por descontar")).not.toBeInTheDocument();
    first.unmount();

    mockGetSettlementById.mockImplementation((id: string) =>
      Promise.resolve(id === "orig-1" ? original(700) : approved),
    );
    renderDetail();
    expect(await screen.findByTestId("adjustment-progress")).toHaveTextContent("Faltan $700.00 por descontar");
    expect(screen.getByText("Por descontar")).toBeInTheDocument();
  });

  it("H3: «Por qué este monto» nombra los otros conceptos", async () => {
    mockGetSettlementById.mockResolvedValue({
      ...paid,
      grossAmount:
        paid.totalTripsCommission + paid.totalBaseSalary + paid.totalReimbursableExpenses + 200.35,
      items: [],
    });
    renderDetail();
    expect(await screen.findByTestId("settlement-detail-inspector")).toHaveTextContent(
      "Se suman $200.35 de ajustes y otros conceptos.",
    );
  });
});
