import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TemplateAssignment } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";
import { makeCompensationTemplate } from "../utils/makeCompensationTemplate";
import { CompensationTemplateListPage } from "./CompensationTemplateListPage";

const copy = compensationCopy.templates;

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => undefined;
Element.prototype.releasePointerCapture ??= () => undefined;
Element.prototype.scrollIntoView ??= () => undefined;

const mockNavigate = vi.fn();
const mockBatchMutate = vi.fn();
const mockRefetchTemplates = vi.fn();

const {
  mockUseCompensationTemplates,
  mockUseCompensationTemplate,
  mockUsePreview,
  mockUseTemplateAssignments,
  mockUseTemplateVersions,
} = vi.hoisted(() => ({
  mockUseCompensationTemplates: vi.fn(),
  mockUseCompensationTemplate: vi.fn(),
  mockUsePreview: vi.fn(),
  mockUseTemplateAssignments: vi.fn(),
  mockUseTemplateVersions: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../application/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../application/hooks")>();
  return {
    ...actual,
    useCompensationTemplates: (...args: unknown[]) => mockUseCompensationTemplates(...args),
    useCompensationTemplate: (...args: unknown[]) => mockUseCompensationTemplate(...args),
    useTariffListTabCounts: () => ({ tariffsCount: 1, routesCount: 1 }),
    useCreateCompensationTemplate: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useBatchCreateTemplateAssignments: () => ({
      mutateAsync: mockBatchMutate,
      isPending: false,
    }),
    useBatchAssignmentPreview: (...args: unknown[]) => mockUsePreview(...args),
    useDeleteCompensationTemplate: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useTemplateAssignments: (...args: unknown[]) => mockUseTemplateAssignments(...args),
    useTemplateAssignment: () => ({ data: undefined, isError: false }),
    useTemplateVersions: (...args: unknown[]) => mockUseTemplateVersions(...args),
  };
});

vi.mock("@features/employees", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/employees")>();
  return {
    ...actual,
    useEmployee: () => ({
      data: {
        data: {
          fullName: "Juan Pérez",
        },
      },
    }),
  };
});

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    role: "admin",
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...mod,
    useToast: () => ({ toast: vi.fn() }),
    useMediaQuery: (query: string) => query !== "(max-width: 1023px)",
  };
});

vi.mock("@features/branches", () => ({
  BranchStatus: { ACTIVE: "active" },
  useBranches: () => ({ data: { data: [] } }),
}));

vi.mock("../../application/hooks/useCorridors", () => ({
  useCorridorTariffs: () => ({ data: { data: [] } }),
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-search" data-search={location.search} />;
}

function currentParams(): Record<string, string> {
  const search = screen.getByTestId("location-search").getAttribute("data-search") ?? "";
  return Object.fromEntries(new URLSearchParams(search));
}

function renderPage(initialPath = "/finance/operator-payments/tariffs") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/finance/operator-payments/tariffs" element={<CompensationTemplateListPage />} />
          <Route
            path="/finance/operator-payments/operators"
            element={<div data-testid="operators-canonical">Operadores</div>}
          />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function statusSelect() {
  return screen.getByRole("combobox", { name: copy.filters.statusGroupAria });
}

async function pickStatus(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(statusSelect());
  await user.click(await screen.findByRole("option", { name }));
}

/** Última consulta del listado (la de `page_size=1` es el conteo de D23). */
function listQuery(): Record<string, unknown> | undefined {
  const calls = mockUseCompensationTemplates.mock.calls.filter(
    ([params]) => (params as { pageSize?: number } | undefined)?.pageSize !== 1,
  );
  return calls.at(-1)?.[0] as Record<string, unknown> | undefined;
}

function assignmentsPage(rows: TemplateAssignment[]) {
  return { data: { data: rows }, isLoading: false, isSuccess: true, isError: false, refetch: vi.fn() };
}

describe("CompensationTemplateListPage", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockBatchMutate.mockReset();
    mockBatchMutate.mockResolvedValue({
      createdCount: 1,
      skippedCount: 0,
      conflicts: [],
      created: [],
    });
    mockRefetchTemplates.mockReset();
    mockUseCompensationTemplate.mockReset();
    mockUseCompensationTemplate.mockReturnValue({ data: undefined });
    mockUsePreview.mockReset();
    mockUsePreview.mockReturnValue({ data: undefined, isError: false });
    mockUseTemplateAssignments.mockReset();
    mockUseTemplateAssignments.mockReturnValue(assignmentsPage([]));
    mockUseTemplateVersions.mockReset();
    mockUseTemplateVersions.mockReturnValue({
      data: undefined,
      isError: false,
      isFetching: true,
      refetch: vi.fn(),
    });
    mockUseCompensationTemplates.mockReset();
    mockUseCompensationTemplates.mockReturnValue({
      data: {
        data: [
          {
            id: "tpl-1",
            name: "Operador foráneo",
            description: null,
            isActive: true,
            status: "active",
            version: 1,
            familyId: "tpl-1",
            lockedForEdit: false,
            rules: [],
            fixedAllowances: [],
            deductions: [],
            corridorIds: [],
            corridors: [],
            activeAssignmentsCount: 2,
          },
          {
            id: "tpl-2",
            name: "Esquema local",
            description: null,
            isActive: true,
            status: "active",
            version: 1,
            familyId: "tpl-2",
            lockedForEdit: false,
            rules: [
              {
                routeType: "local",
                commissionType: "none",
                rateValue: 0,
                minimumGuaranteedAmount: 0,
              },
            ],
            fixedAllowances: [],
            deductions: [],
            corridorIds: [],
            corridors: [],
            activeAssignmentsCount: 0,
          },
        ],
        pagination: { page: 1, limit: 20, total: 25, totalPages: 2 },
      },
      isLoading: false,
      isFetching: false,
      refetch: mockRefetchTemplates,
    });
  });

  it("muestra catálogo con Estado, Cómo paga, La usan y Pagos, sin columna Uso", () => {
    renderPage();

    expect(screen.getByText("Página 1 de 2")).toBeInTheDocument();
    expect(screen.getByText("Operador foráneo")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Uso" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Estado" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Cómo paga" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "La usan" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Pagos" })).toBeInTheDocument();
    expect(screen.getAllByTestId("template-operators-count-trigger")[0]).toHaveTextContent(/^2$/);
    expect(screen.getByText("Falta definir el pago")).toBeInTheDocument();
    expect(screen.getByText("Local sin pago por viaje")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Completar pago/i }),
    ).toHaveAttribute("href", "/finance/operator-payments/tariffs/tpl-1/build");
    expect(screen.queryByRole("link", { name: /^Editar$/i })).not.toBeInTheDocument();
  });

  it("clic en la fila abre la ficha de esa versión (F8 CA-9)", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /^Abrir la tarifa Esquema local/ }));

    expect(mockNavigate).toHaveBeenCalledWith("/finance/operator-payments/tariffs/tpl-2");
  });

  it("D12/CA21: ?status=inactive muestra chip legacy y filtra inactive sin motivo", async () => {
    const user = userEvent.setup();
    renderPage("/finance/operator-payments/tariffs?status=inactive");

    expect(listQuery()).toEqual(
      expect.objectContaining({ status: "inactive" }),
    );
    expect(listQuery()).not.toHaveProperty("inactiveReason");
    expect(listQuery()).not.toHaveProperty("scope");
    expect(listQuery()).not.toHaveProperty("groupBy");
    expect(screen.getByText("Estado: Reemplazadas o desactivadas")).toBeInTheDocument();
    expect(currentParams()).toEqual({ status: "inactive" });

    await pickStatus(user, "En uso");
    expect(currentParams()).toEqual({ page: "1" });
  });

  it.each([
    ["active", copy.filters.active],
    ["superseded", copy.filters.superseded],
    ["inactive", copy.filters.inactive],
  ])("?status=%s de un enlace viejo es una opción solo mientras está activo", async (status, label) => {
    const user = userEvent.setup();
    renderPage(`/finance/operator-payments/tariffs?status=${status}`);

    expect(statusSelect()).toHaveTextContent(label);
    await user.click(statusSelect());
    expect(screen.getAllByRole("option")).toHaveLength(6);
    await user.click(screen.getByRole("option", { name: "Todas" }));

    await user.click(statusSelect());
    expect(screen.queryByRole("option", { name: label })).not.toBeInTheDocument();
  });

  describe("F5: filtro de estado Tar-Lista", () => {
    it("CA19: sin ?status → «En uso», sin chip, plano y sin is_active", () => {
      renderPage();

      expect(listQuery()).toEqual({
        search: undefined,
        scope: "current",
        page: 1,
        pageSize: 20,
      });
      expect(statusSelect()).toHaveTextContent("En uso");
      expect(screen.queryByText(/^Estado: /)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
      expect(screen.getByTestId("tariff-list-en-uso-hint")).toHaveTextContent(
        /tiene operadores hoy/i,
      );
    });

    it("opciones en orden artboard, sin conteos", async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(statusSelect());
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        "En uso",
        "Borradores",
        "Sin operadores",
        "Desactivadas",
        "Todas",
      ]);
    });

    it.each([
      ["deactivated", "Desactivadas", { status: "inactive", inactiveReason: "manual" }],
      ["draft", "Borradores", { status: "draft" }],
      ["without_operators", "Sin operadores", { scope: "without_operators" }],
    ])("CA20: ?status=%s → opción elegida con chip", (status, label, query) => {
      renderPage(`/finance/operator-payments/tariffs?status=${status}`);

      expect(listQuery()).toEqual(expect.objectContaining(query));
      expect(listQuery()).not.toHaveProperty("groupBy");
      expect(statusSelect()).toHaveTextContent(label);
      expect(screen.getByText(`Estado: ${label}`)).toBeInTheDocument();
    });

    it("«Todas» queda en la URL con chip, sin status/scope/groupBy; «Limpiar filtros» vuelve a «En uso»", async () => {
      const user = userEvent.setup();
      renderPage();

      await pickStatus(user, "Todas");

      expect(currentParams()).toEqual({ status: "all", page: "1" });
      expect(listQuery()).toEqual({
        search: undefined,
        page: 1,
        pageSize: 20,
      });
      expect(screen.getByText("Estado: Todas")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));

      expect(currentParams()).toEqual({});
      expect(statusSelect()).toHaveTextContent("En uso");
      expect(listQuery()).toEqual(expect.objectContaining({ scope: "current" }));
    });

    it("un ?status desconocido equivale a «En uso» sin chip", () => {
      renderPage("/finance/operator-payments/tariffs?status=bogus");

      expect(listQuery()).toEqual(expect.objectContaining({ scope: "current" }));
      expect(screen.queryByText(/^Estado: /)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
    });
  });

  describe("F2b: «En uso» vacío (PRD D23)", () => {
    function emptyCurrentList(anyTotal: number) {
      mockUseCompensationTemplates.mockImplementation((params?: { pageSize?: number }) =>
        params?.pageSize === 1
          ? {
              data: {
                data: [],
                pagination: { page: 1, limit: 1, total: anyTotal, totalPages: anyTotal },
              },
              isLoading: false,
            }
          : {
              data: { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
              isLoading: false,
              isFetching: false,
              refetch: mockRefetchTemplates,
            },
      );
    }

    it("CA26: con tarifas en otros estados → vacío «En uso» y «Ver todas»", async () => {
      const user = userEvent.setup();
      emptyCurrentList(3);
      renderPage();

      expect(mockUseCompensationTemplates).toHaveBeenCalledWith(
        { page: 1, pageSize: 1 },
        { enabled: true },
      );
      expect(screen.getByText(copy.currentEmpty.title)).toBeInTheDocument();
      expect(screen.getByText(copy.currentEmpty.description)).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: copy.create }).length,
      ).toBeGreaterThanOrEqual(1);

      await user.click(screen.getByRole("button", { name: copy.currentEmpty.viewAll }));

      expect(currentParams()).toEqual({ status: "all", page: "1" });
    });

    it("CA26: tenant sin tarifas → vacío actual", () => {
      emptyCurrentList(0);
      renderPage();

      expect(screen.getByText(copy.emptyTitle)).toBeInTheDocument();
      expect(screen.queryByText(copy.currentEmpty.title)).not.toBeInTheDocument();
    });

    it.each([
      ["borradores", "?status=draft"],
      ["una búsqueda", "?search=zzz"],
      ["una búsqueda en todas", "?status=all&search=zzz"],
    ])("ST-19: %s sin resultados lo dice y «Ver todas» las muestra", async (_case, query) => {
      const user = userEvent.setup();
      emptyCurrentList(9);
      renderPage(`/finance/operator-payments/tariffs${query}`);

      expect(screen.getByText("No hay tarifas con estos filtros")).toBeInTheDocument();
      expect(screen.queryByText(copy.emptyTitle)).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Ver todas" }));

      await waitFor(() => expect(currentParams()).toEqual({ status: "all", page: "1" }));
    });

    it("ST-19: sin ninguna tarifa, el filtro no cambia el vacío inicial", () => {
      emptyCurrentList(0);
      renderPage("/finance/operator-payments/tariffs?status=draft");

      expect(screen.getByText(copy.emptyTitle)).toBeInTheDocument();
      expect(screen.queryByText("No hay tarifas con estos filtros")).not.toBeInTheDocument();
    });

    it("en «Todas» sin búsqueda no consulta el total: la lista ya lo dice", () => {
      emptyCurrentList(0);
      renderPage("/finance/operator-payments/tariffs?status=all");

      expect(mockUseCompensationTemplates).toHaveBeenCalledWith(
        { page: 1, pageSize: 1 },
        { enabled: false },
      );
      expect(screen.getByText(copy.emptyTitle)).toBeInTheDocument();
    });
  });

  describe("F2b: enlace a una versión que no es fila (PRD D21)", () => {
    const v1 = makeCompensationTemplate({
      id: "tpl-v1",
      familyId: "fam-1",
      name: "Operador foráneo",
      status: "inactive",
      inactiveReason: "superseded",
      version: 1,
      activeAssignmentsCount: 2,
    });
    const v2 = makeCompensationTemplate({
      id: "tpl-v2",
      familyId: "fam-1",
      name: "Operador foráneo",
      status: "active",
      version: 2,
    });
    const v2Row = {
      ...v2,
      family: {
        versionsCount: 2,
        activeVersion: { id: "tpl-v2", version: 2 },
        draftVersion: null,
        supersededActiveAssignmentsCount: 2,
        supersededScheduledAssignmentsCount: 0,
      },
    };

    beforeEach(() => {
      mockUseCompensationTemplates.mockReturnValue({
        data: { data: [v2Row], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } },
        isLoading: false,
        isFetching: false,
        refetch: mockRefetchTemplates,
      });
      mockUseTemplateVersions.mockReturnValue({
        data: [v1, v2],
        isError: false,
        isFetching: false,
        refetch: vi.fn(),
      });
      mockUseCompensationTemplate.mockImplementation((id?: string) => ({
        data: id === "tpl-v1" ? v1 : undefined,
      }));
    });

    it("CA24: la familia abre por familyId y al cerrar el panel el foco vuelve a la sub-fila", async () => {
      const user = userEvent.setup();
      renderPage("/finance/operator-payments/tariffs?operators=tpl-v1");

      expect(
        await screen.findByRole("heading", { name: "Operadores — Operador foráneo versión 1" }),
      ).toBeInTheDocument();
      const toggle = screen.getByTestId("template-family-toggle");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      const subRowName = screen.getByRole("button", {
        name: "Abrir la tarifa Operador foráneo v1",
      });

      await user.keyboard("{Escape}");

      await waitFor(() => expect(currentParams()).toEqual({}));
      await waitFor(() => expect(subRowName).toHaveFocus());
      expect(toggle).toHaveAttribute("aria-expanded", "true");
    });

    it("cerrar el panel de una fila devuelve el foco a su nombre", async () => {
      const user = userEvent.setup();
      renderPage("/finance/operator-payments/tariffs?operators=tpl-v2");

      expect(
        await screen.findByRole("heading", { name: /Operadores — Operador foráneo/ }),
      ).toBeInTheDocument();
      expect(screen.getByTestId("template-family-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );

      await user.keyboard("{Escape}");

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Abrir la tarifa Operador foráneo v2" }),
        ).toHaveFocus(),
      );
    });

    it("si la familia no está en la página, el panel abre como hoy sin desplegar nada", async () => {
      mockUseCompensationTemplate.mockImplementation((id?: string) => ({
        data: id === "tpl-v1" ? { ...v1, familyId: "fam-other" } : undefined,
      }));
      renderPage("/finance/operator-payments/tariffs?operators=tpl-v1");

      expect(
        await screen.findByRole("heading", { name: "Operadores — Operador foráneo versión 1" }),
      ).toBeInTheDocument();
      expect(screen.getByTestId("template-family-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });

    it("D15: cambiar de filtro cierra las familias abiertas", async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByTestId("template-family-toggle"));
      expect(screen.getByTestId("template-family-toggle")).toHaveAttribute(
        "aria-expanded",
        "true",
      );

      await pickStatus(user, "Borradores");

      expect(screen.getByTestId("template-family-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });
  });

  describe("F3 hub list (D4/D6/D7)", () => {
    it("mantiene el Select de estado en toolbar sin ListingFilterPanel vacío", () => {
      renderPage();

      expect(statusSelect()).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Filtros/ }),
      ).not.toBeInTheDocument();
    });

    it("error de carga usa DetailAlertCard con Reintentar en action", () => {
      mockUseCompensationTemplates.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        refetch: mockRefetchTemplates,
      });

      renderPage();

      expect(screen.getByText(copy.loadErrorTitle)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: copy.retry }),
      ).toBeInTheDocument();
      expect(screen.queryByText(copy.emptyTitle)).not.toBeInTheDocument();
    });

    it("banner assign: CTAs en DetailAlertCard.action", () => {
      renderPage("/finance/operator-payments/tariffs?employeeId=emp-1");

      expect(
        screen.getByRole("button", {
          name: compensationCopy.hub.employeeAssignBanner.dismissAction,
        }),
      ).toBeInTheDocument();
    });
  });

  it("D21: asignar desde banner employeeId navega a Operadores (Sheet canónico)", async () => {
    const user = userEvent.setup();
    renderPage("/finance/operator-payments/tariffs?employeeId=emp-1");

    expect(
      screen.getByText(/Este operador aún no tiene tarifa de pago/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Juan Pérez no tiene una tarifa de pago en uso/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: compensationCopy.hub.employeeAssignBanner.dismissAction,
      }),
    ).toBeInTheDocument();

    expect(screen.getAllByRole("button", { name: /Asignar a esta tarifa/i })).toHaveLength(
      1,
    );

    await user.click(screen.getByRole("button", { name: /Asignar a esta tarifa/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/finance/operator-payments/operators?employee=emp-1",
    );
  });

  it("abre Sheet de operadores con deep link ?operators= (lectura; Asignar → Operadores)", async () => {
    renderPage("/finance/operator-payments/tariffs?operators=tpl-1");

    expect(
      await screen.findByRole("heading", { name: /Operadores — Operador foráneo/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /Asignar operadores/i }),
    ).toHaveAttribute("href", "/finance/operator-payments/operators");
  });

  it("Completar pago apunta al editor de esquema", () => {
    renderPage();

    expect(screen.getByRole("link", { name: /Completar pago/i })).toHaveAttribute(
      "href",
      "/finance/operator-payments/tariffs/tpl-1/build",
    );
  });

  it("D21: ?operators=&assign= redirige a Operadores canónicos", async () => {
    renderPage("/finance/operator-payments/tariffs?operators=tpl-2&assign=emp-9");

    expect(await screen.findByTestId("operators-canonical")).toBeInTheDocument();
    expect(currentParams()).toEqual({ employee: "emp-9" });
  });

  describe("Sheet de operadores en versiones no activas (W5)", () => {
    function listWithInactiveVersion(extra: Record<string, unknown>) {
      mockUseCompensationTemplates.mockReturnValue({
        data: {
          data: [
            {
              id: "tpl-old",
              name: "Operador foráneo",
              description: null,
              isActive: false,
              status: "inactive",
              version: 2,
              familyId: "tpl-1",
              lockedForEdit: true,
              rules: [],
              fixedAllowances: [],
              deductions: [],
              corridorIds: [],
              corridors: [],
              activeAssignmentsCount: 2,
              ...extra,
            },
          ],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
        isLoading: false,
        isFetching: false,
        refetch: mockRefetchTemplates,
      });
    }

    it.each([
      [
        "reemplazada",
        { inactiveReason: "superseded", lockedReason: "superseded" },
        "Esta versión ya fue reemplazada, pero hay operadores que todavía cobran o cobrarán con ella. Para que cobren con la versión activa, asígnalos desde esa versión indicando desde qué fecha.",
      ],
      [
        "desactivada",
        { inactiveReason: "manual" },
        "Esta versión está desactivada y no calcula pagos, ni siquiera de los operadores asignados aquí. Asígnalos a otra versión para que puedan cobrar.",
      ],
    ])(
      "criterio 11: %s — título con versión, aviso y «Asignar operadores» disponible",
      async (_label, extra, notice) => {
        listWithInactiveVersion(extra);
        renderPage("/finance/operator-payments/tariffs?operators=tpl-old");

        expect(
          await screen.findByRole("heading", {
            name: "Operadores — Operador foráneo versión 2",
          }),
        ).toBeInTheDocument();
        expect(screen.getByTestId("operators-sheet-version-notice")).toHaveTextContent(notice);
        expect(
          await screen.findByRole("link", { name: /Asignar operadores/i }),
        ).toHaveAttribute("href", "/finance/operator-payments/operators");
      },
    );

    it("inactiva sin motivo (API anterior) no muestra aviso", async () => {
      listWithInactiveVersion({});
      renderPage("/finance/operator-payments/tariffs?operators=tpl-old");

      expect(
        await screen.findByRole("heading", {
          name: "Operadores — Operador foráneo versión 2",
        }),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("operators-sheet-version-notice")).not.toBeInTheDocument();
    });

    it("D5: reemplazada sin En uso ni programadas y con filas → aviso de historial", async () => {
      listWithInactiveVersion({
        inactiveReason: "superseded",
        lockedReason: "superseded",
        activeAssignmentsCount: 0,
        scheduledAssignmentsCount: 0,
      });
      mockUseTemplateAssignments.mockReturnValue(
        assignmentsPage([
          {
            id: "asg-old",
            employeeId: "emp-old",
            employeeFullName: "Juan Pérez",
            templateId: "tpl-old",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
            isActive: false,
            isUsedInSettlement: true,
          },
        ]),
      );
      renderPage("/finance/operator-payments/tariffs?operators=tpl-old");

      expect(
        await screen.findByRole("heading", {
          name: "Operadores — Operador foráneo versión 2",
        }),
      ).toBeInTheDocument();
      expect(screen.getByTestId("operators-sheet-version-notice")).toHaveTextContent(
        "Esta versión ya fue reemplazada y ningún operador cobra con ella. Las asignaciones de abajo se conservan como historial.",
      );
    });
  });

  describe("W5: foco de asignación (lectura; lote BatchSheet retirado D19/D21)", () => {
    const FERNANDO = "11111111-1111-4111-8111-111111111111";
    const BLOCKING_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const PAYABLES = `employeeId=${FERNANDO}&periodStart=2026-09-01&periodEnd=2026-09-15`;

    const blockingAssignment: TemplateAssignment = {
      id: BLOCKING_ID,
      employeeId: FERNANDO,
      employeeFullName: "Fernando Ruiz",
      templateId: "tpl-1",
      templateName: "Operador foráneo",
      effectiveFrom: "2026-08-01",
      effectiveTo: null,
      isActive: true,
      assignedBy: null,
      reason: null,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };

    function focusNotice() {
      return screen.getByTestId("operators-sheet-focus-notice");
    }

    beforeEach(() => {
      mockUseTemplateAssignments.mockImplementation((params?: { templateId?: string }) =>
        assignmentsPage(
          params?.templateId === blockingAssignment.templateId ? [blockingAssignment] : [],
        ),
      );
    });

    it("D21: deep-link con assign ya no abre lote en Tarifas; redirige a Operadores", async () => {
      renderPage(
        `/finance/operator-payments/tariffs?operators=tpl-2&assign=${FERNANDO}&assignFrom=2026-09-01&${PAYABLES}`,
      );
      expect(await screen.findByTestId("operators-canonical")).toBeInTheDocument();
      expect(currentParams()).toEqual({ employee: FERNANDO });
    });

    it("criterio 17: focus+return sin assign abre sheet de lectura; «Listo» quita foco", async () => {
      const user = userEvent.setup();
      renderPage(
        `/finance/operator-payments/tariffs?operators=tpl-1&focus=${BLOCKING_ID}&returnTo=tpl-2&returnAssign=${FERNANDO}&returnFrom=2026-09-01&${PAYABLES}`,
      );

      expect(
        await screen.findByRole("heading", { name: /Operadores — Operador foráneo/i }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: /Asignación masiva/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: /Desactivar/i })).not.toBeInTheDocument();

      await user.click(within(focusNotice()).getByRole("button", { name: "Listo" }));

      expect(currentParams()).toEqual({
        operators: "tpl-1",
        employeeId: FERNANDO,
        periodStart: "2026-09-01",
        periodEnd: "2026-09-15",
      });
      expect(screen.queryByTestId("operators-sheet-focus-notice")).not.toBeInTheDocument();
    });
  });
});
