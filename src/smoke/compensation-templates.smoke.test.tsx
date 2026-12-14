/**
 * Smoke ADR-0089 — Plantillas de compensación, corredores y preview de liquidación.
 *
 * Cubre:
 * 1. Hub de plantillas y corredores foráneos.
 * 1c. Alta de esquema → Builder (ADR-0091).
 * 1d. «Editar configuración» (menú ···) abre Builder con prosa + puente preview.
 * 2. Catálogo denso (sin master-detail); corredores en tab del hub.
 * 3. Redirect legacy /finance/agreements → hub de plantillas.
 * 4. Redirect legacy detalle → Sheet operadores.
 * 5. Sheet de operadores desde la fila del catálogo → enlace canónico a Operadores (R-07).
 * 6–7. Preview liquidación con plantilla, badge de corredor (E1) y prestaciones (E3).
 * 8–9. Versión reemplazada: catálogo → Builder bloqueado → versión activa; 409 en carrera (api#59 W5).
 * 12. «Terminada» en el sheet y «2 · +1 programada» en el listado (api#63, criterios 8, 10, 11).
 */
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OperatorPaymentsTariffsPage } from "@features/compensation/presentation/pages/OperatorPaymentsTariffsPage";
import { CompensationSchemeBuilderPage } from "@features/compensation/presentation/pages/CompensationSchemeBuilderPage";
import { CompensationTemplateDetailRedirect } from "@features/compensation/presentation/pages/CompensationTemplateDetailRedirect";
import { AgreementsLegacyRedirect } from "@features/compensation/presentation/routes/AgreementsLegacyRedirect";
import { CompensationLegacyRedirect } from "@features/compensation/presentation/routes/CompensationLegacyRedirect";
import { FinanceSettlementsLegacyRedirect } from "@features/settlements/presentation/routes/FinanceSettlementsLegacyRedirect";
import { SettlementCreatePage } from "@features/settlements/presentation/pages/SettlementCreatePage";
import { compensationCopy } from "@features/compensation/presentation/copy/compensationCopy";
import { settlementsCopy } from "@features/settlements/presentation/copy/settlementsCopy";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { TemplateAssignment } from "@features/compensation/domain";

const {
  mockPreviewBatchAssignments,
  mockGetAssignment,
  mockUpdateAssignment,
  mockDeleteAssignment,
  mockListTemplates,
  mockGetTemplate,
  mockCreateTemplate,
  mockUpdateTemplate,
  mockListCorridors,
  mockListAssignments,
  mockBatchAssignments,
  mockPreviewSettlement,
  mockListAgreements,
  mockFetchEmployees,
  mockGetEmployeeBasic,
  mockListTemplateVersions,
} = vi.hoisted(() => ({
  mockPreviewBatchAssignments: vi.fn(),
  mockGetAssignment: vi.fn(),
  mockUpdateAssignment: vi.fn(),
  mockDeleteAssignment: vi.fn(),
  mockListTemplateVersions: vi.fn(),
  mockListTemplates: vi.fn(),
  mockGetTemplate: vi.fn(),
  mockCreateTemplate: vi.fn(),
  mockUpdateTemplate: vi.fn(),
  mockListCorridors: vi.fn(),
  mockListAssignments: vi.fn(),
  mockBatchAssignments: vi.fn(),
  mockPreviewSettlement: vi.fn(),
  mockListAgreements: vi.fn(),
  mockFetchEmployees: vi.fn(),
  mockGetEmployeeBasic: vi.fn(),
}));

vi.mock("@features/compensation/infrastructure/compensationApi", () => ({
  compensationApi: {
    listTemplates: (...args: unknown[]) => mockListTemplates(...args),
    getTemplateById: (...args: unknown[]) => mockGetTemplate(...args),
    createTemplate: (...args: unknown[]) => mockCreateTemplate(...args),
    updateTemplate: (...args: unknown[]) => mockUpdateTemplate(...args),
    replaceTemplateConfiguration: vi.fn(),
    deleteTemplate: vi.fn(),
    activateTemplate: vi.fn(),
    deactivateTemplate: vi.fn(),
    createTemplateVersion: vi.fn(),
    listTemplateVersions: (...args: unknown[]) => mockListTemplateVersions(...args),
    listTemplateActivity: vi.fn().mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
    listCorridors: (...args: unknown[]) => mockListCorridors(...args),
    getCorridorById: vi.fn(),
    createCorridor: vi.fn(),
    updateCorridor: vi.fn(),
    deleteCorridor: vi.fn(),
    listAssignments: (...args: unknown[]) => mockListAssignments(...args),
    batchCreateAssignments: (...args: unknown[]) => mockBatchAssignments(...args),
    previewBatchAssignments: (...args: unknown[]) => mockPreviewBatchAssignments(...args),
    getAssignment: (...args: unknown[]) => mockGetAssignment(...args),
    updateAssignment: (...args: unknown[]) => mockUpdateAssignment(...args),
    deleteAssignment: (...args: unknown[]) => mockDeleteAssignment(...args),
  },
}));

vi.mock("@features/settlements/infrastructure/settlementsApi", () => ({
  settlementsApi: {
    previewSettlement: (...args: unknown[]) => mockPreviewSettlement(...args),
    listAgreements: (...args: unknown[]) => mockListAgreements(...args),
    createSettlement: vi.fn(),
    createAgreement: vi.fn(),
    updateAgreement: vi.fn(),
    getSettings: vi.fn().mockResolvedValue({
      voboThresholdMxn: 0,
      activeApproverCount: 1,
      activeExecutorCount: 1,
    }),
  },
}));

vi.mock("@features/employees/infrastructure/employeeRepository", () => ({
  fetchEmployees: (...args: unknown[]) => mockFetchEmployees(...args),
  getEmployeeBasic: (...args: unknown[]) => mockGetEmployeeBasic(...args),
}));

vi.mock("@features/branches", () => ({
  BranchStatus: { ACTIVE: "active" },
  useBranches: () => ({
    data: { data: [] },
    isLoading: false,
  }),
}));

vi.mock("@features/notifications/infrastructure/notificationsApi", () => ({
  notificationsApi: {
    getUnreadCount: vi.fn().mockResolvedValue(0),
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    isLoading: false,
    isAuthenticated: true,
    role: "accountant",
  }),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => ({
    user: { id: "user-accountant-1", fullName: "Contador General", role: "accountant" },
    isAuthenticated: true,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
    useMediaQuery: (query: string) => query !== "(max-width: 1023px)",
  };
});

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

// Data router required: CompensationSchemeBuilderPage usa useUnsavedChangesGuard → useBlocker.
// Las <Routes> descendientes siguen resolviendo bajo la ruta comodín.
function renderWithRoutes(initialEntry: string, ui: ReactNode) {
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
        ),
      },
    ],
    { initialEntries: [initialEntry] },
  );
  return render(<RouterProvider router={router} />);
}

const mockCorridor = {
  id: "cor-1",
  name: "México → MTY",
  originRefType: "city_label" as const,
  originRefValue: "Ciudad de México",
  destinationRefType: "city_label" as const,
  destinationRefValue: "Monterrey",
  fixedAmount: 1500,
  notes: null,
  isActive: true,
};

const mockTemplate = {
  id: "tpl-1",
  name: "Operador foráneo",
  description: "Plantilla piloto ADR-0089",
  isActive: true,
  status: "active" as const,
  version: 1,
  familyId: "tpl-1",
  supersedesTemplateId: null,
  lockedForEdit: false,
  rules: [
    {
      routeType: "long_haul" as const,
      commissionType: "rate_per_km" as const,
      rateValue: 3,
      minimumGuaranteedAmount: 0,
      notes: null,
      sortOrder: 0,
    },
  ],
  fixedAllowances: [
    {
      allowanceType: "meals" as const,
      label: "Comidas",
      amount: 500,
      period: "weekly" as const,
      isMandatory: true,
    },
  ],
  deductions: [] as Array<{
    deductionType: "savings_fund";
    label: string;
    amount: number;
    period: "weekly";
    isMandatory: boolean;
  }>,
  corridorIds: ["cor-1"],
  corridors: [mockCorridor],
  activeAssignmentsCount: 1,
};

const mockCreatedTemplate = {
  id: "tpl-new",
  name: "Esquema nuevo smoke",
  description: "Alta desde hub",
  isActive: false,
  status: "draft" as const,
  version: 1,
  familyId: "tpl-new",
  supersedesTemplateId: null,
  lockedForEdit: false,
  rules: [] as typeof mockTemplate.rules,
  fixedAllowances: [] as typeof mockTemplate.fixedAllowances,
  deductions: [] as typeof mockTemplate.deductions,
  corridorIds: [] as string[],
  corridors: [] as typeof mockTemplate.corridors,
  activeAssignmentsCount: 0,
};

/** Rutas canónicas bajo /finance/operator-payments/* (F2) + redirects legacy. */
const TARIFFS_PATH = "/finance/operator-payments/tariffs";

const compensationRoutes = (
  <>
    <Route path={TARIFFS_PATH} element={<OperatorPaymentsTariffsPage />} />
    <Route path={`${TARIFFS_PATH}/:id`} element={<CompensationTemplateDetailRedirect />} />
    <Route path={`${TARIFFS_PATH}/:id/build`} element={<CompensationSchemeBuilderPage />} />
    <Route path="/finance/operator-payments/new" element={<SettlementCreatePage />} />
    <Route path="/finance/compensation/*" element={<CompensationLegacyRedirect />} />
    <Route path="/finance/settlements/*" element={<FinanceSettlementsLegacyRedirect />} />
    <Route path="/finance/agreements" element={<AgreementsLegacyRedirect />} />
  </>
);


/**
 * F8 (ADR-0085, CA-9): el nombre abre la ficha; el panel de operadores del listado se abre
 * con «Ver operadores» del menú de la fila.
 */
async function openOperatorsFromRow(user: ReturnType<typeof userEvent.setup>, nameButton: HTMLElement) {
  const row =
    nameButton.closest("tr") ??
    nameButton.closest('[data-testid="template-family-version-card"]') ??
    nameButton.closest('[data-testid="template-catalog-card"]');
  if (!row) throw new Error("fila de la tarifa no encontrada");
  await user.click(within(row as HTMLElement).getByRole("button", { name: compensationCopy.templateActions.openMenuSr }));
  await user.click(await screen.findByRole("menuitem", { name: "Ver operadores" }));
  await screen.findByRole("heading", { name: /^Operadores —/ });
}

describe("Smoke ADR-0089: Compensation templates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListTemplates.mockResolvedValue({
      data: [mockTemplate],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });
    mockGetTemplate.mockImplementation(async (id: string) =>
      id === "tpl-new" ? mockCreatedTemplate : mockTemplate,
    );
    mockCreateTemplate.mockResolvedValue(mockCreatedTemplate);
    mockUpdateTemplate.mockResolvedValue(mockCreatedTemplate);
    mockListTemplateVersions.mockResolvedValue([]);
    mockListCorridors.mockResolvedValue({
      data: [mockCorridor],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });
    mockListAssignments.mockResolvedValue({
      data: [
        {
          id: "assign-1",
          employeeId: "emp-1",
          employeeFullName: "Roberto González",
          templateId: "tpl-1",
          templateName: "Operador foráneo",
          effectiveFrom: "2026-08-01",
          effectiveTo: null,
          isActive: true,
        },
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });
    mockBatchAssignments.mockResolvedValue({
      createdCount: 3,
      skippedCount: 0,
      conflicts: [],
    });
    mockListAgreements.mockResolvedValue([]);
    mockFetchEmployees.mockResolvedValue({
      data: [
        {
          id: "emp-1",
          employeeNumber: "101",
          firstName: "Roberto",
          lastName: "González",
          position: "Conductor",
          isActive: true,
        },
      ],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
    mockGetEmployeeBasic.mockResolvedValue({
      id: "emp-1",
      employeeNumber: "101",
      firstName: "Roberto",
      lastName: "González",
      fullName: "Roberto González",
    });
    mockPreviewSettlement.mockResolvedValue({
      employeeId: "emp-1",
      employeeName: "Roberto González",
      periodStart: "2026-08-01",
      periodEnd: "2026-08-15",
      agreement: {
        calculationType: "rate_per_km",
        ratePerKm: 3,
        rules: mockTemplate.rules,
      },
      template: {
        id: "tpl-1",
        name: "Operador foráneo",
        assignmentId: "assign-1",
      },
      fixedAllowances: [
        { id: "allow-1", label: "Comidas", amount: 500, suspended: false },
      ],
      eligibleTrips: [
        {
          tripId: "trip-1",
          tripCode: "VIA-200",
          routeType: "long_haul",
          scheduledDeparture: "2026-08-02T08:00:00Z",
          completedAt: "2026-08-03T18:00:00Z",
          originCity: "Ciudad de México",
          destinationCity: "Monterrey",
          distanceKm: 950,
          freightRevenue: 28000,
          calculatedCommission: 1500,
          approvedReimbursableExpenses: 0,
          corridorMatch: {
            corridorId: "cor-1",
            name: "México → MTY",
            fixedAmount: 1500,
            replacesKmCommission: true,
          },
        },
      ],
      openAdvances: [],
      summary: {
        totalCommissions: 1500,
        totalBaseSalary: 3500,
        totalFixedAllowances: 500,
        totalReimbursements: 0,
        suggestedAdvanceDeduction: 0,
        grossAmount: 5500,
        netAmount: 5500,
      },
    });
  });

  it("1. Lista plantillas en el hub de compensación", async () => {
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });

    const tabs = screen.getByTestId("tariff-list-tabs");
    // RouteTabsNav: links with aria-current, not role=tab.
    expect(within(tabs).getByRole("link", { name: /^Tarifas/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("1b. Lista plantillas muestra paginación cuando hay más de una página", async () => {
    const manyTemplates = Array.from({ length: 20 }, (_, index) => ({
      ...mockTemplate,
      id: `tpl-${index + 1}`,
      name: `Esquema ${index + 1}`,
    }));
    mockListTemplates.mockResolvedValue({
      data: manyTemplates,
      pagination: { total: 25, page: 1, limit: 20, totalPages: 2 },
    });

    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText("Esquema 1")).toBeInTheDocument();
    });

    expect(screen.getByText("Página 1 de 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Siguiente" })).not.toBeDisabled();
  });

  it("1c. Crea esquema de compensación desde el hub y abre el Builder", async () => {
    const user = userEvent.setup();
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole("button", { name: /Nueva tarifa/i }));

    expect(
      screen.getByRole("heading", { name: compensationCopy.presets.title }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: new RegExp(compensationCopy.presets.blankName, "i") }),
    );

    const nameInput = await screen.findByLabelText(compensationCopy.presets.nameLabel);
    await user.type(nameInput, "Esquema nuevo smoke");
    await user.click(screen.getByRole("button", { name: compensationCopy.presets.create }));

    await waitFor(() => {
      expect(mockCreateTemplate).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Esquema nuevo smoke",
      }),
    );
    expect(mockCreateTemplate.mock.calls[0]?.[0]).not.toHaveProperty("isActive");

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Esquema nuevo smoke" }),
      ).toBeInTheDocument();
    });

    // ADR-0091 D5.1: identidad vive fuera del nav; secciones operativas en tabs.
    expect(
      screen.queryByRole("tab", { name: /Identidad/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("tab", { name: new RegExp(compensationCopy.builder.sections.trips, "i") }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByLabelText("Nombre")).toBeInTheDocument();
    expect(screen.getAllByText("Borrador").length).toBeGreaterThan(0);
  });

  it("1d. Abre Builder desde «Editar configuración» y muestra resumen en prosa", async () => {
    const user = userEvent.setup();
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });

    await user.click(
      screen.getByRole("button", { name: compensationCopy.templateActions.openMenuSr }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Editar configuración" }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Operador foráneo" }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/Foráneo — Paga \$3\.00 por km recorrido/i)).toBeInTheDocument();
    // Puente a la vista previa vive en el inspector «Así le pagas» (botón).
    expect(
      screen.getByRole("button", { name: compensationCopy.builder.weekTryOperator }),
    ).toBeInTheDocument();
  });

  it("2. Lista corredores foráneos con tarifa fija", async () => {
    const user = userEvent.setup();
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    const routesTab = within(await screen.findByTestId("tariff-list-tabs")).getByRole("link", {
      name: /Rutas con tarifa fija/i,
    });
    expect(routesTab).toHaveAttribute("href", expect.stringContaining("routes"));
    await user.click(routesTab);

    await waitFor(() => {
      expect(screen.getByText("México → MTY")).toBeInTheDocument();
    });

    expect(screen.getByText("Ciudad de México → Monterrey")).toBeInTheDocument();
    expect(screen.getByText("$1,500.00")).toBeInTheDocument();

    const tabsOnRoutes = screen.getByTestId("tariff-list-tabs");
    const routesActive = within(tabsOnRoutes).getByRole("link", {
      name: /Rutas con tarifa fija/i,
    });
    const tariffsInactive = within(tabsOnRoutes).getByRole("link", {
      name: /^Tarifas/i,
    });
    expect(routesActive).toHaveAttribute("aria-current", "page");
    expect(tariffsInactive).not.toHaveAttribute("aria-current");
    expect(routesActive).toHaveTextContent("1");

    await user.click(tariffsInactive);

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });

    const tabsOnTariffs = screen.getByTestId("tariff-list-tabs");
    expect(
      within(tabsOnTariffs).getByRole("link", { name: /^Tarifas/i }),
    ).toHaveAttribute("aria-current", "page");
    const routesStillBadged = within(tabsOnTariffs).getByRole("link", {
      name: /Rutas con tarifa fija/i,
    });
    expect(routesStillBadged).not.toHaveAttribute("aria-current");
    expect(routesStillBadged).toHaveTextContent("1");
  });

  it("2b. Con ?tab=routes el tab Rutas es aria-current y Tarifas no", async () => {
    renderWithRoutes(
      `${TARIFFS_PATH}?tab=routes`,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText("México → MTY")).toBeInTheDocument();
    });

    const tabs = screen.getByTestId("tariff-list-tabs");
    expect(
      within(tabs).getByRole("link", { name: /Rutas con tarifa fija/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(tabs).getByRole("link", { name: /^Tarifas/i }),
    ).not.toHaveAttribute("aria-current");
  });

  it("3. Redirige /finance/agreements a Tarifas", async () => {
    renderWithRoutes(
      "/finance/agreements?employeeId=emp-1",
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });
  });

  it("4. Redirect legacy /finance/compensation/templates/:id abre Sheet de operadores", async () => {
    renderWithRoutes(
      "/finance/compensation/templates/tpl-1",
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Operadores — Operador foráneo/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole("table", { name: /Operadores asignados a la tarifa de pago/i }),
    ).toBeInTheDocument();
  });

  it("4b. Editar desde catálogo abre Builder con reglas y prestaciones", async () => {
    const user = userEvent.setup();
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Operador foráneo").length).toBeGreaterThan(0);
    });

    expect(
      screen.getByRole("columnheader", {
        name: compensationCopy.templates.columns.operators,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Uso" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^Operadores$/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("template-operators-count-trigger")).toHaveTextContent(/^1$/);
    const summary = screen.getByTestId("template-summary");
    expect(within(summary).getByText("Foráneo $3.00/km")).toBeInTheDocument();
    expect(summary).toHaveTextContent("1 ruta fija $1,500.00 · +1 pago fijo");
    expect(screen.queryByTestId("template-status-line")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: compensationCopy.templateActions.openMenuSr }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Editar configuración" }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Operador foráneo" }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/Foráneo — Paga \$3\.00 por km recorrido/i)).toBeInTheDocument();
    expect(screen.getByText(/Cada periodo suma \$500\.00 fijos/i)).toBeInTheDocument();
  });

  it("5. Sheet de operadores enlaza a Operadores canónicos (sin BatchSheet)", async () => {
    const user = userEvent.setup();
    renderWithRoutes(
      TARIFFS_PATH,
      <Routes>{compensationRoutes}</Routes>,
    );

    const rowName = await screen.findByRole("button", {
      name: "Abrir la tarifa Operador foráneo v1",
    });

    await openOperatorsFromRow(user, rowName);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Operadores — Operador foráneo/i }),
      ).toBeInTheDocument();
    });

    const assignLink = screen.getByRole("link", { name: /Asignar operadores/i });
    expect(assignLink).toHaveAttribute(
      "href",
      expect.stringContaining("/finance/operator-payments/operators"),
    );
  });

  it("6. Preview liquidación: plantilla, corredor E1 y prestaciones", async () => {
    renderWithRoutes(
      "/finance/operator-payments/new?employeeId=emp-1&periodStart=2026-08-01&periodEnd=2026-08-15",
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText("VIA-200")).toBeInTheDocument();
    });

    expect(
      screen.getByText(settlementsCopy.createPage.sections.agreementActiveLabel + ":"),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Operador foráneo — /)).toBeInTheDocument();
    // El nombre y monto del corredor viven en el title del badge; el texto visible es solo la etiqueta.
    const corridorBadge = screen.getByTitle(/^México → MTY — \$1,500\.00/);
    expect(corridorBadge).toHaveTextContent(
      settlementsCopy.createPage.trips.corridorBadgeLabel,
    );
    expect(screen.getByText(/Prestaciones fijas/i)).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThanOrEqual(1);
  });

  it("7. E3: prestación suspendida no suma en el balance strip", async () => {
    mockPreviewSettlement.mockResolvedValue({
      employeeId: "emp-1",
      employeeName: "Roberto González",
      periodStart: "2026-08-01",
      periodEnd: "2026-08-15",
      agreement: { calculationType: "rate_per_km", ratePerKm: 3, rules: [] },
      template: {
        id: "tpl-1",
        name: "Operador foráneo",
        assignmentId: "assign-1",
      },
      fixedAllowances: [
        { id: "allow-1", label: "Comidas", amount: 500, suspended: true },
      ],
      eligibleTrips: [],
      openAdvances: [],
      summary: {
        totalCommissions: 0,
        totalBaseSalary: 3500,
        totalFixedAllowances: 0,
        totalReimbursements: 0,
        suggestedAdvanceDeduction: 0,
        grossAmount: 3500,
        netAmount: 3500,
      },
    });

    renderWithRoutes(
      "/finance/operator-payments/new?employeeId=emp-1&periodStart=2026-08-01&periodEnd=2026-08-15",
      <Routes>{compensationRoutes}</Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Tarifa de pago aplicada/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/Prestaciones fijas/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("$3,500.00").length).toBeGreaterThanOrEqual(1);
  });

  describe("W5: versiones reemplazadas", () => {
    const supersededTemplate = {
      ...mockTemplate,
      id: "tpl-v2",
      isActive: false,
      status: "inactive" as const,
      version: 2,
      familyId: "tpl-1",
      lockedForEdit: true,
      lockedReason: "superseded" as const,
      inactiveReason: "superseded" as const,
      supersededByTemplateId: "tpl-v3-borrada",
      inactivatedAt: "2026-10-01T15:00:00Z",
      activeAssignmentsCount: 2,
    };

    it("8. Catálogo → ··· «Ver configuración» → aviso con versión activa → «Abrir versión 1»", async () => {
      const user = userEvent.setup();
      mockListTemplates.mockResolvedValue({
        data: [supersededTemplate],
        pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
      });
      mockGetTemplate.mockImplementation(async (id: string) =>
        id === "tpl-v2" ? supersededTemplate : mockTemplate,
      );
      mockListTemplateVersions.mockResolvedValue([mockTemplate, supersededTemplate]);

      renderWithRoutes(
        TARIFFS_PATH,
        <Routes>{compensationRoutes}</Routes>,
      );

      expect(await screen.findByText(compensationCopy.templates.status.superseded)).toBeInTheDocument();
      expect(screen.getByTestId("template-status-line")).toHaveTextContent(
        "Paga a 2 operadores hasta que los reasignes",
      );

      await user.click(
        screen.getByRole("button", { name: compensationCopy.templateActions.openMenuSr }),
      );
      await user.click(screen.getByRole("menuitem", { name: "Ver configuración" }));

      const banner = await screen.findByTestId("builder-superseded-banner");
      expect(await within(banner).findByText("La versión activa hoy es la 1.")).toBeInTheDocument();
      expect(mockListTemplateVersions).toHaveBeenCalledWith("tpl-v2");
      expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();

      await user.click(within(banner).getByRole("link", { name: "Abrir versión 1" }));

      expect(await screen.findByRole("button", { name: "Guardar" })).toBeInTheDocument();
      expect(screen.queryByTestId("builder-superseded-banner")).not.toBeInTheDocument();
      expect(mockGetTemplate).toHaveBeenLastCalledWith("tpl-1");
    });

    it("9. 409 TEMPLATE_CONFIG_LOCKED superseded: la pantalla se bloquea sin recargar y el mensaje sigue visible", async () => {
      const user = userEvent.setup();
      const editableV1 = { ...mockTemplate, corridorIds: [] as string[], corridors: [] };
      const lockedV1 = {
        ...supersededTemplate,
        ...editableV1,
        isActive: false,
        status: "inactive" as const,
        lockedForEdit: true,
      };
      mockGetTemplate.mockResolvedValue(editableV1);
      mockUpdateTemplate.mockImplementation(async () => {
        mockGetTemplate.mockResolvedValue(lockedV1);
        throw new ApiError("Versión reemplazada", 409, "TEMPLATE_CONFIG_LOCKED", {
          reason: "superseded",
        });
      });

      renderWithRoutes(
        `${TARIFFS_PATH}/tpl-1/build`,
        <Routes>{compensationRoutes}</Routes>,
      );

      const nameInput = await screen.findByLabelText("Nombre");
      await user.clear(nameInput);
      await user.type(nameInput, "Cambio en carrera");
      await user.click(screen.getByRole("button", { name: "Guardar" }));
      await waitFor(() => expect(mockUpdateTemplate).toHaveBeenCalledTimes(1));

      const message =
        "Esta versión ya fue reemplazada y tus cambios no se guardaron. Crea una nueva versión y vuelve a capturarlos.";
      expect(await screen.findByTestId("builder-superseded-banner")).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
      expect(
        await screen.findByText("Ninguna versión de esta tarifa está activa hoy."),
      ).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
    });
  });

  describe("api#63: operadores en ficha de tarifa (sin BatchSheet R-07)", () => {
    const FERNANDO = "11111111-1111-4111-8111-111111111111";
    const ANA = "22222222-2222-4222-8222-222222222222";
    const LUIS = "33333333-3333-4333-8333-333333333333";
    const MARTA = "44444444-4444-4444-8444-444444444444";
    const FERNANDO_V1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const TEMPLATE_NAME = "Operador Foráneo Estándar";
    const NAMES: Record<string, string> = {
      [FERNANDO]: "Fernando Castillo",
      [ANA]: "Ana López",
      [LUIS]: "Luis Pérez",
      [MARTA]: "Marta Ríos",
    };

    const v1 = {
      ...mockTemplate,
      id: "tpl-v1",
      name: TEMPLATE_NAME,
      version: 1,
      familyId: "tpl-v1",
      isActive: false,
      status: "inactive" as const,
      lockedForEdit: true,
      lockedReason: "superseded" as const,
      inactiveReason: "superseded" as const,
      supersededByTemplateId: "tpl-v2",
      activeAssignmentsCount: 1,
    };
    const v2 = {
      ...mockTemplate,
      id: "tpl-v2",
      name: TEMPLATE_NAME,
      version: 2,
      familyId: "tpl-v1",
      supersedesTemplateId: "tpl-v1",
      activeAssignmentsCount: 0,
    };

    let assignments: TemplateAssignment[];

    function assignmentOf(
      id: string,
      employeeId: string,
      templateId: string,
      effectiveFrom: string,
      effectiveTo: string | null = null,
    ): TemplateAssignment {
      return {
        id,
        employeeId,
        employeeFullName: NAMES[employeeId],
        templateId,
        templateName: TEMPLATE_NAME,
        effectiveFrom,
        effectiveTo,
        isActive: true,
      };
    }

    function catalogRow(versionLabel: string): HTMLElement {
      const row = screen
        .getAllByRole("row")
        .find((candidate) => within(candidate).queryByText(versionLabel));
      expect(row).toBeDefined();
      return row!;
    }

    function operatorsTable() {
      return screen.getByRole("table", { name: /Operadores asignados a la tarifa de pago/i });
    }

    beforeEach(() => {
      assignments = [];
      mockListTemplates.mockResolvedValue({
        data: [v2, v1],
        pagination: { total: 2, page: 1, limit: 100, totalPages: 1 },
      });
      mockGetTemplate.mockImplementation(async (id: string) => (id === "tpl-v1" ? v1 : v2));
      mockListAssignments.mockImplementation(async (params?: { templateId?: string }) => {
        const data = assignments.filter(
          (row) => !params?.templateId || row.templateId === params.templateId,
        );
        return { data, pagination: { total: data.length, page: 1, limit: 100, totalPages: 1 } };
      });
      mockGetAssignment.mockImplementation(async (id: string) => {
        const found = assignments.find((row) => row.id === id);
        if (!found) throw new ApiError("No encontrada", 404, "NOT_FOUND");
        return found;
      });
    });

    describe("con «hoy» fijo en CDMX (08 oct 2026)", () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-08T18:00:00Z"));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("12. «2 · +1 programada» en el listado y «Terminada» en el sheet (criterios 8, 10, 11)", async () => {
        const user = userEvent.setup();
        const v2WithCounts = { ...v2, activeAssignmentsCount: 2, scheduledAssignmentsCount: 1 };
        const v1WithoutCurrent = { ...v1, activeAssignmentsCount: 0 };
        mockListTemplates.mockResolvedValue({
          data: [v2WithCounts, v1WithoutCurrent],
          pagination: { total: 2, page: 1, limit: 100, totalPages: 1 },
        });
        mockGetTemplate.mockImplementation(async (id: string) =>
          id === "tpl-v1" ? v1WithoutCurrent : v2WithCounts,
        );
        assignments = [
          assignmentOf(FERNANDO_V1, FERNANDO, "tpl-v1", "2026-09-01", "2026-10-06"),
          assignmentOf("asg-ana", ANA, "tpl-v2", "2026-10-07"),
          assignmentOf("asg-luis", LUIS, "tpl-v2", "2026-08-01"),
          assignmentOf("asg-marta", MARTA, "tpl-v2", "2026-11-01"),
        ];

        renderWithRoutes(TARIFFS_PATH, <Routes>{compensationRoutes}</Routes>);

        await screen.findAllByText(TEMPLATE_NAME);
        const v2Row = catalogRow(compensationCopy.templates.versionLabel(2));
        const count = within(v2Row).getByTestId("template-operators-count-trigger");
        expect(count).toHaveTextContent(/^2 · \+1 programada$/);
        expect(count).toHaveAttribute("tabindex", "0");
        act(() => count.focus());
        expect(
          await screen.findByRole("tooltip", {
            name: "2 operadores cobran con esta versión hoy. 1 más empieza después.",
          }),
        ).toBeInTheDocument();

        await openOperatorsFromRow(user, within(v2Row).getByRole("button", { name: /^Abrir la tarifa / }));
        expect(
          await screen.findByRole("heading", { name: `Operadores — ${TEMPLATE_NAME} versión 2` }),
        ).toBeInTheDocument();
        await within(operatorsTable()).findByText("Marta Ríos");
        expect(within(operatorsTable()).getAllByText("En uso")).toHaveLength(2);
        expect(within(operatorsTable()).getAllByText("Programada")).toHaveLength(1);

        await user.click(screen.getByRole("button", { name: "Cerrar" }));
        await waitFor(() =>
          expect(screen.queryByRole("heading", { name: /^Operadores —/ })).not.toBeInTheDocument(),
        );
        await openOperatorsFromRow(
          user,
          within(catalogRow(compensationCopy.templates.versionLabel(1))).getByRole("button", {
            name: /^Abrir la tarifa /,
          }),
        );
        const fernandoRow = (await within(operatorsTable()).findByText("Fernando Castillo")).closest(
          "tr",
        )!;
        expect(within(fernandoRow).getByText("Terminada")).toBeInTheDocument();
        expect(within(fernandoRow).queryByText("En uso")).not.toBeInTheDocument();
      });
    });
  });


  describe("F2b: una fila por familia", () => {
    const familyV1 = {
      ...mockTemplate,
      id: "tpl-1",
      familyId: "tpl-1",
      isActive: false,
      status: "inactive" as const,
      version: 1,
      lockedForEdit: true,
      lockedReason: "superseded" as const,
      inactiveReason: "superseded" as const,
      activeAssignmentsCount: 2,
    };
    const familyV2 = {
      ...mockTemplate,
      id: "tpl-2",
      familyId: "tpl-1",
      version: 2,
      activeAssignmentsCount: 1,
    };

    it("13. «Vigentes» agrupado → aviso de reemplazadas despliega la familia → panel de v1 → el foco vuelve a su sub-fila", async () => {
      const user = userEvent.setup();
      mockListTemplates.mockResolvedValue({
        data: [
          {
            ...familyV2,
            family: {
              versionsCount: 2,
              activeVersion: { id: "tpl-2", version: 2 },
              draftVersion: null,
              supersededActiveAssignmentsCount: 2,
              supersededScheduledAssignmentsCount: 0,
            },
          },
        ],
        pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
      mockListTemplateVersions.mockResolvedValue([familyV1, familyV2]);
      mockGetTemplate.mockImplementation(async (id: string) =>
        id === "tpl-1" ? familyV1 : familyV2,
      );

      renderWithRoutes(
        TARIFFS_PATH,
        <Routes>{compensationRoutes}</Routes>,
      );

      const warning = await screen.findByTestId("template-family-superseded-operators");
      expect(warning).toHaveTextContent("2 operadores siguen con una versión reemplazada");
      const listParams = mockListTemplates.mock.calls[0]?.[0] as Record<string, unknown>;
      // TB5-P3-1: «Vigentes» = scope current en lista plana (sin group_by=family).
      expect(listParams).toMatchObject({ scope: "current" });
      expect(listParams).not.toHaveProperty("groupBy");
      expect(listParams).not.toHaveProperty("isActive");
      expect(listParams).not.toHaveProperty("status");

      await user.click(warning);

      const subRowName = await screen.findByRole("button", {
        name: "Abrir la tarifa Operador foráneo v1",
      });
      expect(mockListTemplateVersions).toHaveBeenCalledWith("tpl-2");
      expect(screen.queryByRole("heading", { name: /^Operadores —/ })).not.toBeInTheDocument();

      await openOperatorsFromRow(user, subRowName);
      expect(
        await screen.findByRole("heading", { name: "Operadores — Operador foráneo versión 1" }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Cerrar" }));
      await waitFor(() =>
        expect(screen.queryByRole("heading", { name: /^Operadores —/ })).not.toBeInTheDocument(),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Abrir la tarifa Operador foráneo v1" }),
        ).toHaveFocus(),
      );
    });
  });
});
