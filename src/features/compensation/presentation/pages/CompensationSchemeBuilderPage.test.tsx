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

const {
  mockUseCompensationTemplate,
  mockMutateAsync,
  mockHasPermission,
  mockUseCorridorTariffs,
  mockUseBranches,
  mockUseTemplateVersions,
} = vi.hoisted(() => ({
  mockUseTemplateVersions: vi.fn(),
  mockUseCompensationTemplate: vi.fn(),
  mockMutateAsync: vi.fn(),
  mockHasPermission: vi.fn(() => true),
  mockUseCorridorTariffs: vi.fn(),
  mockUseBranches: vi.fn(),
}));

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
      mutate: vi.fn(),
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
    role: "admin",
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
