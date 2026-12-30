import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CompensationSchemeBuilderPage } from "./CompensationSchemeBuilderPage";
import type { CompensationTemplate } from "../../domain/entities";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNSAVED_CHANGES_COPY } from "@shared/hooks/useUnsavedChangesGuard";
import { compensationCopy } from "../copy/compensationCopy";
import {
  allowance,
  corridor,
  deduction,
  LODGING,
  MERIDA_CANCUN,
  rule,
  VERSION_2,
  VERSION_3,
} from "../utils/tariffVersionFixtures";

const {
  mockUseCompensationTemplate,
  mockMutateAsync,
  mockHasPermission,
  mockUseCorridorTariffs,
  mockUseBranches,
  mockUseTemplateVersions,
  mockPreview,
  mockRole,
} = vi.hoisted(() => ({
  mockPreview: vi.fn(),
  mockRole: vi.fn(() => "admin"),
  mockUseTemplateVersions: vi.fn(),
  mockUseCompensationTemplate: vi.fn(),
  mockMutateAsync: vi.fn(),
  mockHasPermission: vi.fn(() => true),
  mockUseCorridorTariffs: vi.fn(),
  mockUseBranches: vi.fn(),
}));

// La escalera y la hoja de rutas importan el hook por su ruta directa.
vi.mock("../../application/hooks/useCorridors", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../application/hooks/useCorridors")>();
  return {
    ...actual,
    useCorridorTariffs: (...args: unknown[]) => mockUseCorridorTariffs(...args),
  };
});

vi.mock("../../application/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../application/hooks")>();
  return {
    ...actual,
    useCompensationTemplate: (...args: unknown[]) =>
      mockUseCompensationTemplate(...args),
    useUpdateCompensationTemplate: () => ({
      mutateAsync: mockMutateAsync,
      isPending: false,
    }),
    useActivateCompensationTemplate: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useCreateCompensationTemplateVersion: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    usePreviewCompensationTemplateVersion: () => ({
      mutate: mockPreview,
      reset: vi.fn(),
      data: undefined,
      isPending: false,
      isError: false,
      error: null,
    }),
    useTemplateVersions: (...args: unknown[]) => mockUseTemplateVersions(...args),
    useTemplateActivity: () => ({
      data: { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
      isLoading: false,
    }),
    useCorridorTariffs: (...args: unknown[]) => mockUseCorridorTariffs(...args),
    useTemplateAssignments: () => ({
      data: {
        data: [
          {
            id: "assign-1",
            employeeId: "emp-1",
            employeeFullName: "Roberto González",
            templateId: "tpl-1",
            isActive: true,
            effectiveFrom: "2026-08-01",
            effectiveTo: null,
          },
        ],
      },
      isLoading: false,
    }),
  };
});

vi.mock("@features/branches", () => ({
  BranchStatus: { ACTIVE: "active" },
  useBranches: (...args: unknown[]) => mockUseBranches(...args),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (...args: unknown[]) => mockHasPermission(...args),
    role: mockRole(),
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...mod,
    useToast: () => ({ toast: vi.fn() }),
  };
});

const template: CompensationTemplate = {
  id: "tpl-1",
  name: "Operador foráneo",
  description: "Esquema demo",
  isActive: true,
  status: "active",
  version: 1,
  familyId: "tpl-1",
  supersedesTemplateId: null,
  lockedForEdit: false,
  rules: [
    {
      routeType: "long_haul",
      commissionType: "rate_per_km",
      rateValue: 3,
      minimumGuaranteedAmount: 400,
    },
  ],
  fixedAllowances: [
    {
      allowanceType: "meals",
      label: "Comidas",
      amount: 500,
      period: "weekly",
      isMandatory: true,
    },
  ],
  deductions: [],
  corridorIds: [],
  corridors: [],
  activeAssignmentsCount: 0,
};

// Data router required: CompensationSchemeBuilderPage uses useUnsavedChangesGuard → useBlocker.
function renderPage(initialPath = "/finance/operator-payments/tariffs/tpl-1/build") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      {
        path: "/finance/operator-payments/tariffs/:id/build",
        element: (
          <QueryClientProvider client={client}>
            <CompensationSchemeBuilderPage />
          </QueryClientProvider>
        ),
      },
      {
        path: "/finance/operator-payments/tariffs",
        element: <div>Lista de esquemas</div>,
      },
      {
        path: "/finance/operator-payments/tariffs/:id",
        element: <div>Ficha de tarifa</div>,
      },
      {
        path: "/finance/operator-payments/new",
        element: <div>Armar pago</div>,
      },
    ],
    { initialEntries: [initialPath] },
  );

  return render(<RouterProvider router={router} />);
}

describe("CompensationSchemeBuilderPage", () => {
  beforeEach(() => {
    mockHasPermission.mockReturnValue(true);
    mockMutateAsync.mockReset();
    mockMutateAsync.mockResolvedValue({ data: template });
    mockUseCompensationTemplate.mockReturnValue({
      data: template,
      isLoading: false,
      isError: false,
    });
    mockUseCorridorTariffs.mockReturnValue({ data: { data: [] } });
    mockUseBranches.mockReturnValue({ data: { data: [] } });
    mockUseTemplateVersions.mockReturnValue({ data: [], isLoading: false, isError: false });
  });

  it("monta el Builder con plantilla y secciones operativas (sin Identidad)", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "Operador foráneo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Define cuánto se paga a los operadores/i),
    ).toBeInTheDocument();

    const formulaNav = screen.getByTestId("builder-formula-nav");
    expect(
      within(formulaNav).queryByRole("button", { name: /Identidad/i }),
    ).not.toBeInTheDocument();
    expect(
      within(formulaNav).getByRole("button", { name: /Por cada viaje/i }),
    ).toBeInTheDocument();
    expect(
      within(formulaNav).getByRole("button", { name: /Fijos por pago/i }),
    ).toBeInTheDocument();
    expect(
      within(formulaNav).getByRole("button", { name: /Descuentos/i }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Nombre")).toHaveValue("Operador foráneo");
    expect(screen.getAllByText("Activa").length).toBeGreaterThan(0);
    expect(screen.getByText("v1")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tarifa activa")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Esquema demo")).toBeInTheDocument();

    const inspector = screen.getByTestId("builder-inspector-desktop");
    expect(within(inspector).queryByText(/Resumen en vivo/i)).not.toBeInTheDocument();
    expect(within(inspector).queryByText(/Completitud/i)).not.toBeInTheDocument();
    expect(within(inspector).getByText(/Así le pagas/i)).toBeInTheDocument();
    expect(within(inspector).getByText(/Semana de ejemplo/i)).toBeInTheDocument();
    expect(
      within(inspector).queryByRole("link", { name: /Vista previa/i }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /Probar con un operador real/i }),
    ).toBeInTheDocument();
  });

  it("arranca en Por cada viaje", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 2, name: "Por cada viaje" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Cada viaje se paga una sola vez\. Tlamx revisa en este orden/i,
      ),
    ).toBeInTheDocument();
  });

  it("navega entre secciones sin orden lineal", async () => {
    const user = userEvent.setup();
    renderPage();

    const formulaNav = screen.getByTestId("builder-formula-nav");
    await user.click(
      within(formulaNav).getByRole("button", { name: /Fijos por pago/i }),
    );

    expect(
      screen.getByText(/Montos fijos que se suman al pago del operador/i),
    ).toBeInTheDocument();

    await user.click(
      within(formulaNav).getByRole("button", { name: /Descuentos/i }),
    );

    expect(
      screen.getByText(/Montos que se descuentan del pago del operador/i),
    ).toBeInTheDocument();

    await user.click(
      within(formulaNav).getByRole("button", { name: /Por cada viaje/i }),
    );

    expect(
      screen.getByText(/¿Es una ruta con tarifa fija\?/i),
    ).toBeInTheDocument();
  });

  it("marca Por cada viaje como vacío en la fórmula cuando falta pago y rutas", () => {
    mockUseCompensationTemplate.mockReturnValue({
      data: {
        ...template,
        rules: [],
        corridorIds: [],
        corridors: [],
        fixedAllowances: [],
      },
      isLoading: false,
      isError: false,
    });

    renderPage();

    const formulaNav = screen.getByTestId("builder-formula-nav");
    expect(
      within(formulaNav).getByRole("button", {
        name: /Por cada viaje:.*\(vacío\)/i,
      }),
    ).toBeInTheDocument();
  });

  it("guarda vía mutación al confirmar footer", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.clear(screen.getByLabelText("Nombre"));
    await user.type(screen.getByLabelText("Nombre"), "Esquema actualizado");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(mockMutateAsync).toHaveBeenCalled();
    expect(mockMutateAsync.mock.calls[0]?.[0]).toMatchObject({
      id: "tpl-1",
      name: "Esquema actualizado",
      deductions: [],
      fixedAllowances: expect.arrayContaining([
        expect.objectContaining({ allowanceType: "meals", label: "Comidas" }),
      ]),
    });
  });

  it("QA-100: con el mínimo sin leer no cierra la regla ni cambia de sección", async () => {
    const user = userEvent.setup();
    renderPage();
    const card = screen.getByTestId("rule-card-long_haul");
    const minimum = () => within(card).queryAllByRole("textbox")[1];
    const allowancesTerm = within(screen.getByTestId("builder-formula-nav")).getByRole(
      "button",
      { name: /Fijos por pago/i },
    );

    await user.click(within(card).getByRole("button", { name: "Editar" }));
    await user.clear(minimum()!);
    await user.type(minimum()!, "1.500,25");
    await user.click(within(card).getByRole("button", { name: "Listo" }));

    expect(minimum()).toHaveValue("1.500,25");
    expect(minimum()).toHaveFocus();
    expect(within(card).getByText(/No entendemos esta cantidad/)).toBeInTheDocument();

    await user.click(allowancesTerm);
    expect(minimum()).toHaveValue("1.500,25");
    expect(card).toBeInTheDocument();

    await user.clear(minimum()!);
    await user.type(minimum()!, "1500.25");
    await user.click(within(card).getByRole("button", { name: "Listo" }));
    expect(minimum()).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(mockMutateAsync.mock.calls[0]?.[0].rules[0]).toMatchObject({
      minimumGuaranteedAmount: 1500.25,
    });
  });

  it("QA-100: con un fijo sin leer no cambia de sección", async () => {
    const user = userEvent.setup();
    renderPage();
    const nav = within(screen.getByTestId("builder-formula-nav"));
    await user.click(nav.getByRole("button", { name: /Fijos por pago/i }));
    const amount = document.getElementById("allowance-amount-0") as HTMLInputElement;
    await user.clear(amount);
    await user.type(amount, "1.500,25");

    await user.click(nav.getByRole("button", { name: /Descuentos/i }));
    expect(amount).toBeInTheDocument();
    expect(amount).toHaveFocus();

    await user.clear(amount);
    await user.type(amount, "350");
    await user.click(nav.getByRole("button", { name: /Descuentos/i }));
    expect(amount).not.toBeInTheDocument();
  });

  it("descarta sin confirmar cuando no hay cambios → ficha (F6)", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Descartar" }));

    expect(await screen.findByText("Ficha de tarifa")).toBeInTheDocument();
  });

  it("H-15: con cambios, Descartar abre UnsavedChangesDialog; Seguir editando permanece y Salir va a ficha", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Nombre"), " v2");
    await user.click(screen.getByRole("button", { name: "Descartar" }));

    const dialog = await screen.findByRole("alertdialog", {
      name: UNSAVED_CHANGES_COPY.title,
    });
    expect(dialog).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", {
        name: UNSAVED_CHANGES_COPY.keepEditingLabel,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText("Nombre")).toHaveValue("Operador foráneo v2");
    expect(screen.queryByText("Ficha de tarifa")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Descartar" }));
    await user.click(
      within(
        await screen.findByRole("alertdialog", {
          name: UNSAVED_CHANGES_COPY.title,
        }),
      ).getByRole("button", { name: UNSAVED_CHANGES_COPY.confirmLabel }),
    );

    expect(await screen.findByText("Ficha de tarifa")).toBeInTheDocument();
  });

  it("H-15: footer con un solo primary — Guardar sólido y Activar outline deshabilitado en borrador incompleto", () => {
    mockUseCompensationTemplate.mockReturnValue({
      data: {
        ...template,
        isActive: false,
        status: "draft",
        rules: [],
        corridorIds: [],
        corridors: [],
      },
      isLoading: false,
      isError: false,
    });

    renderPage();

    const activate = screen.getByRole("button", {
      name: compensationCopy.templateActions.activate,
    });
    expect(activate).toBeDisabled();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("muestra not found cuando falla la carga", () => {
    mockUseCompensationTemplate.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    });

    renderPage();

    expect(screen.getByText("Tarifa no encontrada")).toBeInTheDocument();
  });

  it("F6: borrador v3 muestra subtítulo de reemplazo con operadores de la activa", () => {
    mockUseCompensationTemplate.mockReturnValue({
      data: {
        ...template,
        id: "tpl-v3",
        status: "draft",
        isActive: false,
        version: 3,
        activeAssignmentsCount: 0,
      },
      isLoading: false,
      isError: false,
    });
    mockUseTemplateVersions.mockReturnValue({
      data: [
        { ...template, id: "tpl-v2", version: 2, activeAssignmentsCount: 18 },
        {
          ...template,
          id: "tpl-v3",
          status: "draft",
          isActive: false,
          version: 3,
          activeAssignmentsCount: 0,
        },
      ],
      isLoading: false,
      isError: false,
    });

    renderPage("/finance/operator-payments/tariffs/tpl-v3/build");

    expect(
      screen.getByText("Reemplazará a la v2 (18 en uso). Nadie se cambia solo."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("builder-week-compare")).toBeInTheDocument();
  });

  it("F6: Probar abre Sheet (no navega a armar pago)", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole("button", { name: /Probar con un operador real/i }),
    );

    expect(screen.getByTestId("builder-try-operator-sheet")).toBeInTheDocument();
    expect(screen.queryByText("Armar pago")).not.toBeInTheDocument();
  });

  it("F6: Activar usa el diálogo de ficha con Pasarlos", async () => {
    const user = userEvent.setup();
    mockUseCompensationTemplate.mockReturnValue({
      data: {
        ...template,
        id: "tpl-v3",
        status: "draft",
        isActive: false,
        version: 3,
        rules: template.rules,
        corridorIds: ["cor-1"],
      },
      isLoading: false,
      isError: false,
    });
    mockUseTemplateVersions.mockReturnValue({
      data: [
        { ...template, id: "tpl-v2", version: 2, activeAssignmentsCount: 2 },
        {
          ...template,
          id: "tpl-v3",
          status: "draft",
          isActive: false,
          version: 3,
        },
      ],
      isLoading: false,
      isError: false,
    });

    renderPage("/finance/operator-payments/tariffs/tpl-v3/build");

    const activate = screen.getByRole("button", {
      name: compensationCopy.templateActions.activate,
    });
    expect(activate).toBeEnabled();
    await user.click(activate);

    expect(screen.getByTestId("tariff-activate-dialog")).toBeInTheDocument();
    expect(screen.getByText(/Pasarlos a la v3/i)).toBeInTheDocument();
    expect(screen.getByText(/Solo activar/i)).toBeInTheDocument();
  });
});

describe("CompensationSchemeBuilderPage — versiones reemplazadas y desactivadas (W5)", () => {
  const builderCopy = compensationCopy.builder;
  const superseded: CompensationTemplate = {
    ...template,
    id: "tpl-v2",
    isActive: false,
    status: "inactive",
    version: 2,
    lockedForEdit: true,
    lockedReason: "superseded",
    inactiveReason: "superseded",
    supersededByTemplateId: "tpl-v3-borrada",
    inactivatedAt: "2026-10-01T15:00:00Z",
    activeAssignmentsCount: 3,
  };
  const activeV1: CompensationTemplate = {
    ...template,
    id: "tpl-v1",
    version: 1,
  };

  function templatesById(byId: Record<string, CompensationTemplate>) {
    mockUseCompensationTemplate.mockImplementation((id: string) => ({
      data: byId[id],
      isLoading: false,
      isError: !byId[id],
    }));
  }

  beforeEach(() => {
    mockHasPermission.mockReturnValue(true);
    mockMutateAsync.mockReset();
    mockUseCorridorTariffs.mockReturnValue({ data: { data: [] } });
    mockUseBranches.mockReturnValue({ data: { data: [] } });
    mockUseTemplateVersions.mockReturnValue({
      data: [activeV1, superseded],
      isLoading: false,
      isError: false,
    });
    templatesById({ "tpl-v2": superseded, "tpl-v1": activeV1 });
  });

  it("criterio 5: v2 reemplazada con v1 activa — aviso, «La versión activa hoy es la 1.» y «Abrir versión 1» abre v1", async () => {
    const user = userEvent.setup();
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    const banner = screen.getByTestId("builder-superseded-banner");
    expect(within(banner).getByText(builderCopy.supersededBanner.title)).toBeInTheDocument();
    expect(
      within(banner).getByText(
        "Sigue calculando el pago de 3 operadores asignados a esta versión hasta que los reasignes, pero su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión.",
      ),
    ).toBeInTheDocument();
    expect(within(banner).getByText("La versión activa hoy es la 1.")).toBeInTheDocument();
    expect(banner).not.toHaveTextContent(/nueva versión activa|la nueva/i);
    expect(
      within(banner).getByRole("button", { name: builderCopy.lockedBannerAction }),
    ).toBeInTheDocument();
    expect(screen.queryByText(builderCopy.lockedBannerTitle)).not.toBeInTheDocument();
    expect(screen.getAllByText("Reemplazada").length).toBeGreaterThan(0);
    expect(mockUseTemplateVersions).toHaveBeenCalledWith("tpl-v2", true); // family versions always on F6

    const openV1 = within(banner).getByRole("link", { name: "Abrir versión 1" });
    expect(openV1).toHaveAttribute("href", "/finance/operator-payments/tariffs/tpl-v1/build");
    await user.click(openV1);

    expect(mockUseCompensationTemplate).toHaveBeenLastCalledWith("tpl-v1");
    expect(screen.queryByTestId("builder-superseded-banner")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeInTheDocument();
  });

  it("M sale de la versión activa hoy, no de supersededByTemplateId, y puede tener otro nombre", () => {
    mockUseTemplateVersions.mockReturnValue({
      data: [{ ...activeV1, name: "Operador foráneo 2026" }, superseded],
      isLoading: false,
      isError: false,
    });
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    const banner = screen.getByTestId("builder-superseded-banner");
    expect(
      within(banner).getByText("La versión activa hoy es Operador foráneo 2026 versión 1."),
    ).toBeInTheDocument();
    expect(within(banner).getByRole("link", { name: "Abrir versión 1" })).toHaveAttribute(
      "href",
      "/finance/operator-payments/tariffs/tpl-v1/build",
    );
  });

  it.each([
    [1, "Sigue calculando el pago de 1 operador asignado a esta versión hasta que lo reasignes, pero su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión."],
    [0, "Hoy no tiene operadores asignados y su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión."],
  ])("aviso de reemplazada con %i operadores", (count, expected) => {
    templatesById({ "tpl-v2": { ...superseded, activeAssignmentsCount: count } });
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    expect(
      within(screen.getByTestId("builder-superseded-banner")).getByText(expected),
    ).toBeInTheDocument();
  });

  it("criterio 6: sin versión activa — «Ninguna versión…» y «Crear nueva versión» (+ volver a ficha F6)", () => {
    mockUseTemplateVersions.mockReturnValue({
      data: [superseded],
      isLoading: false,
      isError: false,
    });
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    const banner = screen.getByTestId("builder-superseded-banner");
    expect(
      within(banner).getByText("Ninguna versión de esta tarifa está activa hoy."),
    ).toBeInTheDocument();
    expect(
      within(banner).queryByRole("link", { name: /Abrir versión/i }),
    ).not.toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: builderCopy.lockedBannerAction }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("link", { name: builderCopy.backToFicha }),
    ).toBeInTheDocument();
  });

  it("cargando versiones: sin frase de versión activa y «Crear nueva versión»", () => {
    mockUseTemplateVersions.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    const banner = screen.getByTestId("builder-superseded-banner");
    expect(within(banner).queryByText(/versión activa hoy|Ninguna versión/)).not.toBeInTheDocument();
    expect(
      within(banner).queryByRole("link", { name: /Abrir versión/i }),
    ).not.toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: builderCopy.lockedBannerAction }),
    ).toBeInTheDocument();
  });

  it.each([
    ["locked_reason ausente (API anterior)", {}],
    ["used_in_settlements", { lockedReason: "used_in_settlements" as const }],
  ])("criterio 7 / F6: bloqueada con %s muestra aviso Bld-Bloqueada", (_label, extra) => {
    templatesById({
      "tpl-1": { ...template, lockedForEdit: true, settlementsCount: 23, ...extra },
    });
    renderPage();

    const banner = screen.getByTestId("builder-locked-used-banner");
    expect(
      within(banner).getByText("La v1 ya se usó en 23 pagos: no se edita"),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: builderCopy.lockedBannerAction }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("link", { name: builderCopy.backToFicha }),
    ).toHaveAttribute("href", "/finance/operator-payments/tariffs/tpl-1");
    expect(screen.queryByTestId("builder-superseded-banner")).not.toBeInTheDocument();
    expect(mockUseTemplateVersions).toHaveBeenCalledWith("tpl-1", true);
  });

  it("F6: bloqueada con borrador ofrece «Editar el borrador vN»", () => {
    templatesById({
      "tpl-1": {
        ...template,
        lockedForEdit: true,
        lockedReason: "used_in_settlements",
        settlementsCount: 23,
      },
    });
    mockUseTemplateVersions.mockReturnValue({
      data: [
        template,
        {
          ...template,
          id: "tpl-draft",
          status: "draft",
          isActive: false,
          version: 2,
          lockedForEdit: false,
        },
      ],
      isLoading: false,
      isError: false,
    });
    renderPage();

    const banner = screen.getByTestId("builder-locked-used-banner");
    expect(
      within(banner).getByRole("link", { name: "Editar el borrador v2" }),
    ).toHaveAttribute("href", "/finance/operator-payments/tariffs/tpl-draft/build");
  });

  describe("bloqueada: se consulta, no se edita", () => {
    const used: CompensationTemplate = {
      ...template,
      version: 2,
      lockedForEdit: true,
      lockedReason: "used_in_settlements",
      settlementsCount: 12,
      activeAssignmentsCount: 2,
      deductions: [deduction("other_deduction", "INFONAVIT", 250)],
    };
    const draft: CompensationTemplate = {
      ...template,
      id: "tpl-draft",
      status: "draft",
      isActive: false,
      version: 3,
    };
    const open = (over: Partial<CompensationTemplate> = {}, versions = [used, draft]) => {
      templatesById({ "tpl-1": { ...used, ...over } });
      mockUseTemplateVersions.mockReturnValue({ data: versions, isLoading: false, isError: false });
      return renderPage();
    };

    it("CA6: una sola acción, en el aviso, y sin pie", () => {
      const { unmount } = open();
      expect(screen.getAllByText("Editar el borrador v3")).toHaveLength(1);
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(screen.queryByText(builderCopy.lockedBannerAction)).not.toBeInTheDocument();
      unmount();

      open({}, [used]);
      expect(screen.getAllByText(builderCopy.lockedBannerAction)).toHaveLength(1);
      expect(
        screen.getByText("Para no cambiar pagos ya hechos, los cambios van en una versión nueva."),
      ).toBeInTheDocument();
    });

    it("reemplazada con activa y borrador: «Abrir versión» manda", () => {
      templatesById({ "tpl-v2": superseded });
      mockUseTemplateVersions.mockReturnValue({
        data: [activeV1, superseded, draft],
        isLoading: false,
        isError: false,
      });
      renderPage("/finance/operator-payments/tariffs/tpl-v2/build");
      expect(screen.getByRole("link", { name: "Abrir versión 1" })).toHaveClass("bg-primary");
      expect(screen.getByRole("link", { name: "Editar el borrador v3" })).not.toHaveClass("bg-primary");
    });

    it.each([
      [2, 12, "Versión 2 · la usan 2 operadores · se usó en 12 pagos"],
      [0, 1, "Versión 2 · nadie la usa hoy · se usó en 1 pago"],
      [1, 0, "Versión 2 · la usa 1 operador"],
      [0, undefined, "Versión 2 · nadie la usa hoy"],
    ])("CA7: subtítulo con %s operadores y %s pagos", (operators, payments, expected) => {
      open({ activeAssignmentsCount: operators, settlementsCount: payments });
      expect(screen.getByText(expected)).toBeInTheDocument();
    });

    it("sin dato de pagos no inventa «1 pago»", () => {
      open({ settlementsCount: undefined });
      expect(screen.getByText("La v2 ya se usó en pagos: no se edita")).toBeInTheDocument();
    });

    it("CA7: las tres secciones van a contraste pleno, sin campos ni invitación a editar", async () => {
      const user = userEvent.setup();
      const { container } = open();
      const nav = within(screen.getByTestId("builder-formula-nav"));
      const canvas = (id: string) => within(screen.getByTestId(id));
      const expectReadOnly = (id: string) => {
        expect(container.querySelector(".opacity-60")).toBeNull();
        expect(canvas(id).queryByRole("button")).not.toBeInTheDocument();
        expect(canvas(id).queryByRole("combobox")).not.toBeInTheDocument();
        expect(canvas(id).queryByRole("textbox")).not.toBeInTheDocument();
      };

      expectReadOnly("builder-trip-ladder");
      expect(canvas("builder-trip-ladder").getByText("Pago completo a cada uno")).toHaveClass("text-sm");
      expect(screen.getByText("Esta versión no tiene rutas con tarifa fija.")).toBeInTheDocument();
      expect(screen.getByText("Viajes de muestra")).toBeInTheDocument();

      await user.click(nav.getByRole("button", { name: /Fijos por pago/ }));
      expectReadOnly("builder-fixed-allowances");
      expect(canvas("builder-fixed-allowances").getByRole("listitem")).toHaveTextContent(
        "ComidasSemanal$500.00",
      );

      await user.click(nav.getByRole("button", { name: /Descuentos/ }));
      expectReadOnly("builder-deductions");
      expect(canvas("builder-deductions").getByRole("listitem")).toHaveTextContent("INFONAVIT");
    });

    it("rutas que no se pueden mostrar: lo dice, y mientras carga calla", () => {
      const unresolved = /rutas con tarifa fija de esta versión no se pueden mostrar/;
      const { unmount } = open({ corridorIds: ["c-x"] });
      expect(screen.getByText(unresolved)).toBeInTheDocument();
      unmount();

      mockUseCorridorTariffs.mockReturnValue({ data: undefined, isLoading: true });
      open({ corridorIds: ["c-x"] });
      expect(screen.queryByText(unresolved)).not.toBeInTheDocument();
      expect(screen.queryByText(/no tiene rutas con tarifa fija/)).not.toBeInTheDocument();
    });
  });

  it("criterio 8: 409 superseded — mensaje persistente y la pantalla pasa a bloqueada sin recargar", async () => {
    const user = userEvent.setup();
    const editable: CompensationTemplate = { ...template, id: "tpl-v2", version: 2 };
    templatesById({ "tpl-v2": editable });
    mockUseTemplateVersions.mockReturnValue({ data: [], isLoading: false, isError: false });
    mockMutateAsync.mockImplementation(async () => {
      templatesById({ "tpl-v2": superseded });
      throw new ApiError("Versión reemplazada", 409, "TEMPLATE_CONFIG_LOCKED", {
        reason: "superseded",
      });
    });
    renderPage("/finance/operator-payments/tariffs/tpl-v2/build");

    await user.clear(screen.getByLabelText("Nombre"));
    await user.type(screen.getByLabelText("Nombre"), "Cambio en carrera");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    const message =
      "Esta versión ya fue reemplazada y tus cambios no se guardaron. Crea una nueva versión y vuelve a capturarlos.";
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByTestId("builder-superseded-banner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("409 sin details.reason conserva el mensaje actual", async () => {
    const user = userEvent.setup();
    templatesById({ "tpl-1": template });
    mockMutateAsync.mockRejectedValue(
      new ApiError("Bloqueada", 409, "TEMPLATE_CONFIG_LOCKED"),
    );
    renderPage();

    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(
      await screen.findByText(
        "Esta tarifa ya fue utilizada en pagos. Crea una nueva versión para editarla.",
      ),
    ).toBeInTheDocument();
  });

  it("criterio 9: desactivada con 2 operadores — aviso y «Ver operadores»", () => {
    templatesById({
      "tpl-1": {
        ...template,
        isActive: false,
        status: "inactive",
        inactiveReason: "manual",
        activeAssignmentsCount: 2,
      },
    });
    renderPage();

    const banner = screen.getByTestId("builder-deactivated-operators-banner");
    expect(
      within(banner).getByText("Versión desactivada con operadores asignados"),
    ).toBeInTheDocument();
    expect(
      within(banner).getByText(
        "2 operadores siguen asignados a esta versión y no pueden cobrar con ella. Reasígnalos a otra versión para que puedan cobrar.",
      ),
    ).toBeInTheDocument();
    expect(within(banner).getByRole("link", { name: "Ver operadores" })).toHaveAttribute(
      "href",
      "/finance/operator-payments/tariffs?operators=tpl-1",
    );
    expect(screen.getAllByText("Desactivada").length).toBeGreaterThan(0);
  });

  it("desactivada con 1 operador usa singular", () => {
    templatesById({
      "tpl-1": {
        ...template,
        isActive: false,
        status: "inactive",
        inactiveReason: null,
        activeAssignmentsCount: 1,
      },
    });
    renderPage();

    expect(
      screen.getByText(
        "1 operador sigue asignado a esta versión y no puede cobrar con ella. Reasígnalo a otra versión para que pueda cobrar.",
      ),
    ).toBeInTheDocument();
  });

  it.each([
    ["desactivada con 0 operadores", { inactiveReason: "manual" as const, activeAssignmentsCount: 0 }],
    ["inactiva sin motivo (API anterior)", { activeAssignmentsCount: 2 }],
  ])("criterio 9: %s no muestra aviso", (_label, extra) => {
    templatesById({
      "tpl-1": { ...template, isActive: false, status: "inactive", ...extra },
    });
    renderPage();

    expect(screen.queryByTestId("builder-deactivated-operators-banner")).not.toBeInTheDocument();
  });
});

describe("CompensationSchemeBuilderPage — comparación contra la versión en uso (F6)", () => {
  type Overrides = Partial<CompensationTemplate>;

  function serve(draft: CompensationTemplate, active: CompensationTemplate | null = VERSION_2) {
    mockUseCompensationTemplate.mockReturnValue({ data: draft, isLoading: false, isError: false });
    mockUseTemplateVersions.mockReturnValue({
      data: active ? [active, draft] : [draft],
      isLoading: false,
      isError: false,
    });
  }

  function open(
    draft: Overrides = {},
    active: Overrides = {},
    catalog: CompensationTemplate["corridors"] = [MERIDA_CANCUN],
  ) {
    mockUseCorridorTariffs.mockReturnValue({ data: { data: catalog } });
    serve({ ...VERSION_3, ...draft }, { ...VERSION_2, ...active });
    return renderPage("/finance/operator-payments/tariffs/tpl-v3/build");
  }

  const money = (text: string) => Number(text.replace(/[^\d.−-]/g, "").replace("−", "-")) || 0;

  /** [concepto, v2, v3] de cada fila con importes. */
  function weekRows() {
    return within(screen.getByTestId("builder-week-compare"))
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell"))
      .filter((cells) => cells.length === 3)
      .map((cells) => cells.map((cell) => cell.textContent ?? "") as [string, string, string]);
  }
  const amountsOf = (label: string) =>
    weekRows()
      .find(([concept]) => concept.startsWith(label))
      ?.slice(1);
  const total = () => screen.getByTestId("week-example-total").textContent;
  const changes = () =>
    within(screen.getByTestId("builder-changes-against"))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
  const term = (name: RegExp) =>
    within(screen.getByTestId("builder-formula-nav")).getByRole("button", { name });
  const tryButton = () => screen.getByRole("button", { name: "Probar con un operador real" });

  beforeEach(() => {
    mockHasPermission.mockReturnValue(true);
    mockRole.mockReturnValue("admin");
    mockPreview.mockReset();
    mockMutateAsync.mockReset();
    mockUseBranches.mockReturnValue({ data: { data: [] } });
  });

  it("Ejemplo 1: cada versión paga con lo suyo", () => {
    open();
    expect(amountsOf("Mérida → Cancún")).toEqual(["$2,760.00", "$1,800.00"]);
    expect(amountsOf("Hospedaje")).toEqual(["$400.00", "$400.00"]);
    expect(amountsOf("Alimentos")).toEqual(["$500.00", "—"]);
    expect(amountsOf("INFONAVIT")).toEqual(["−$250.00", "—"]);
    const compare = screen.getByTestId("builder-week-compare").parentElement!;
    expect(compare.querySelector(".line-through")).toBeNull();
    expect(screen.getByText("$7,610.00")).toHaveClass("text-muted-foreground");
    expect(within(compare).getByText("$2,944.00")).toHaveClass("font-medium");
    expect(within(compare).getAllByText("$300.00")[0]).not.toHaveClass("text-muted-foreground");
    expect(total()).toBe("$6,660.00");
    expect(changes()).toEqual([
      "Foráneo: $3.00 → $3.20 por km.",
      "Ruta agregada: Mérida → Cancún, $1,800.00.",
      "Alimentos: ya no se paga (era $500.00).",
      "INFONAVIT: ya no se descuenta (era $250.00).",
    ]);
  });

  it("Ejemplo 1: las filas de cada columna suman su total", () => {
    open();
    const sum = (column: 1 | 2) => weekRows().reduce((acc, row) => acc + money(row[column]), 0);
    expect(sum(1)).toBeCloseTo(7_610, 2);
    expect(sum(2)).toBeCloseTo(6_660, 2);
  });

  it("Ejemplo 2: una ruta distinta en cada versión", () => {
    const a = corridor("a", "Mérida", "Cancún", 1_800);
    const b = corridor("b", "Mérida", "Campeche", 2_500);
    open({ corridorIds: ["b"], corridors: [b] }, { corridorIds: ["a"], corridors: [a] }, [a, b]);
    expect(amountsOf("Mérida → Cancún")).toEqual(["$1,800.00", "$2,944.00"]);
    expect(amountsOf("Mérida → Campeche")).toEqual(["$2,760.00", "$2,500.00"]);
    expect(screen.getByText("$9,410.00")).toBeInTheDocument();
    expect(total()).toBe("$10,304.00");
  });

  it("Ejemplo 3: misma ruta con otro importe", () => {
    const next = corridor("new", "Mérida", "Cancún", 2_000);
    open(
      { corridorIds: ["new"], corridors: [next] },
      { corridorIds: [MERIDA_CANCUN.id], corridors: [MERIDA_CANCUN] },
      [MERIDA_CANCUN, next],
    );
    expect(amountsOf("Mérida → Cancún")).toEqual(["$1,800.00", "$2,000.00"]);
    expect(changes()).toContain("Ruta Mérida → Cancún: $1,800.00 → $2,000.00.");
  });

  it("agregar y quitar una ruta sin guardar actualiza semana, fórmula, lista y marca", async () => {
    const user = userEvent.setup();
    open({ corridorIds: [], corridors: [] });
    expect(total()).toBe("$4,860.00");

    await user.click(screen.getByRole("button", { name: "Agregar ruta" }));
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Listo" }));

    expect(total()).toBe("$6,660.00");
    expect(term(/^Recibe el operador: \$6,660\.00/)).toHaveTextContent("−$950 contra la v2");
    expect(changes()).toContain("Ruta agregada: Mérida → Cancún, $1,800.00.");
    expect(term(/Por cada viaje/)).toHaveTextContent("2 cambios");

    await user.click(screen.getByRole("button", { name: "Quitar" }));
    expect(total()).toBe("$4,860.00");
    expect(term(/Por cada viaje/)).toHaveTextContent("1 cambio");
  });

  it("pide la lista de rutas siempre con los mismos parámetros (una sola llamada en caché)", () => {
    mockUseCorridorTariffs.mockClear();
    open();
    const params = mockUseCorridorTariffs.mock.calls.map(([arg]) => JSON.stringify(arg));
    expect(new Set(params)).toEqual(new Set([JSON.stringify({ isActive: true, pageSize: 100 })]));
  });

  it("dos «Bono»: muestra el que cambió", () => {
    const bonos = (first: number) => [
      allowance("other", "Bono", first),
      allowance("other", "Bono", 250),
    ];
    open({ ...VERSION_2, id: "tpl-v3", version: 3, status: "draft", fixedAllowances: bonos(100) }, {
      fixedAllowances: bonos(150),
    });
    expect(changes()).toEqual(["Bono: $150.00 → $100.00."]);
    expect(term(/Fijos por pago/)).toHaveTextContent("1 cambio");
  });

  it("versiones que pagan igual: sin tarjeta, marcas ni tachados", () => {
    open(
      {
        ...VERSION_2,
        id: "tpl-v3",
        version: 3,
        status: "draft",
        description: "Otra nota",
        midTripPayoutPolicy: "pay_full_to_each",
        rules: [...VERSION_2.rules, rule("transfer", "none", 0)],
        fixedAllowances: [LODGING, allowance("meals", "Alimentos ", 500)],
      },
      { midTripPayoutPolicy: undefined },
    );
    expect(screen.queryByTestId("builder-changes-against")).not.toBeInTheDocument();
    expect(screen.queryByText(/\d cambios?$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/contra la v2/)).not.toBeInTheDocument();
    expect(screen.getByTestId("builder-week-compare").parentElement?.innerHTML).not.toContain(
      "line-through",
    );
  });

  it("solo la política: su renglón y «1 cambio» en el término 1", () => {
    open({
      ...VERSION_2,
      id: "tpl-v3",
      version: 3,
      status: "draft",
      midTripPayoutPolicy: "equal_parts",
    });
    expect(changes()).toEqual([
      "Si cambia de operador a medio viaje: Pago completo a cada uno → Partes iguales.",
    ]);
    expect(term(/Por cada viaje/)).toHaveTextContent("1 cambio");
  });

  it("solo el nombre: su renglón, sin marca", () => {
    open({ ...VERSION_2, id: "tpl-v3", version: 3, status: "draft", name: "Foráneo norte" });
    expect(changes()).toEqual(["Nombre: «Foráneo estándar» → «Foráneo norte»."]);
    expect(screen.queryByText(/^\d cambios?$/)).not.toBeInTheDocument();
  });

  it("nunca muestra valores internos en la lista", () => {
    open();
    expect(changes().join(" ")).not.toMatch(/long_haul|local\b|transfer\b/);
  });

  it("descuentos mayores que el pago: $0.00 y la nota de la v3", () => {
    open({ deductions: [deduction("union_dues", "Cuota", 90_000)] });
    expect(total()).toBe("$0.00");
    expect(
      screen.getByText("Los descuentos de la v3 no caben completos: el pago queda en $0.00."),
    ).toBeInTheDocument();
  });

  it("una ruta con destino sucursal no genera viaje de ejemplo", () => {
    const branch = corridor("br", "Mérida", "suc-1", 1_800, { destinationRefType: "branch" });
    open({ corridorIds: ["br"], corridors: [branch] }, {}, [branch]);
    expect(amountsOf("Mérida")).toBeUndefined();
    expect(total()).toBe("$4,860.00");
  });

  it("regla quitada: la tarjeta vacía lleva la marca y la frase anterior", () => {
    open({ rules: [VERSION_3.rules[0]!] });
    const card = within(screen.getByTestId("rule-card-empty-local"));
    expect(card.getByText("Cambió contra la v2")).toHaveClass("bg-info-soft");
    expect(card.getByText("Paga un importe fijo de $300.00 por viaje.")).toHaveClass(
      "line-through",
    );
  });

  it("solo cambia el mínimo de un importe fijo: marca sin repetir la misma frase", () => {
    open({ rules: [VERSION_3.rules[0]!, rule("local", "fixed_per_trip", 300, 350)] });
    const card = within(screen.getByTestId("rule-card-local"));
    expect(card.getByText("Cambió contra la v2")).toBeInTheDocument();
    expect(screen.getByTestId("rule-card-local").querySelector(".line-through")).toBeNull();
  });

  it("la fórmula dice el ritmo de la tarifa", () => {
    open({ paymentPeriod: "biweekly" });
    expect(term(/Fijos por pago: \$400\.00 por quincena/)).toBeInTheDocument();
  });

  it.each([
    ["weekly", "Semana de ejemplo"],
    ["biweekly", "Quincena de ejemplo"],
    ["monthly", "Mes de ejemplo"],
  ] as const)("el ejemplo lleva el periodo de su ritmo: %s (ST-13)", (paymentPeriod, title) => {
    open({ paymentPeriod });
    expect(screen.getAllByRole("heading", { name: title }).length).toBeGreaterThan(0);
  });

  it("Probar espera a que se guarde y vuelve con la tarifa recargada", async () => {
    const user = userEvent.setup();
    const reason = "Guarda los cambios para probarlos: el cálculo usa la versión guardada.";
    open();
    expect(tryButton()).toBeEnabled();

    await user.type(screen.getByLabelText("Nombre"), " norte");
    expect(tryButton()).toBeDisabled();
    expect(tryButton()).toHaveAccessibleDescription(reason);
    await user.click(tryButton());
    expect(screen.queryByTestId("builder-try-operator-sheet")).not.toBeInTheDocument();
    expect(mockPreview).not.toHaveBeenCalled();

    const saved = { ...VERSION_3, name: "Foráneo estándar norte" };
    mockMutateAsync.mockImplementation(async () => {
      serve(saved);
      return { data: saved };
    });
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(tryButton()).toBeEnabled());
    expect(screen.queryByText(reason)).not.toBeInTheDocument();
    await user.click(tryButton());
    expect(mockPreview).toHaveBeenCalledTimes(1);
  });

  describe("razón de «Activar tarifa»", () => {
    const waits = "«Activar» espera a que guardes.";
    const incomplete = compensationCopy.builder.reviewNotActivatable;
    const role = "Un administrador o gerente activa la v3 desde la ficha.";
    const visibleReasons = () => [waits, incomplete, role].filter((text) => screen.queryByText(text));

    it("guardada y completa: ninguna", () => {
      open();
      expect(visibleReasons()).toEqual([]);
      expect(screen.getByRole("button", { name: "Activar tarifa" })).toBeEnabled();
    });

    it("incompleta y, al editar, sin guardar: una a la vez", async () => {
      open({ rules: [], corridorIds: [], corridors: [] });
      expect(visibleReasons()).toEqual([incomplete]);
      expect(
        screen.getByRole("button", { name: "Activar tarifa" }),
      ).toHaveAccessibleDescription(incomplete);

      await userEvent.type(screen.getByLabelText("Nombre"), "x");
      expect(visibleReasons()).toEqual([waits]);
    });

    it("contador con cambios sin guardar: manda la de permiso y no hay botón", async () => {
      mockRole.mockReturnValue("accountant");
      open();
      await userEvent.type(screen.getByLabelText("Nombre"), "x");
      expect(visibleReasons()).toEqual([role]);
      expect(screen.queryByRole("button", { name: "Activar tarifa" })).not.toBeInTheDocument();
    });

    it("una tarifa activa no muestra razón", () => {
      mockRole.mockReturnValue("accountant");
      open({ status: "active", isActive: true });
      expect(screen.queryByTestId("builder-activate-hint")).not.toBeInTheDocument();
    });
  });
});
