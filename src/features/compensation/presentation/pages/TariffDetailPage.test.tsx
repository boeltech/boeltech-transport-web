import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  buildOperatorPaySchedule,
  formatOperatorNextPay,
} from "@features/settlements/presentation/utils/operatorPaySchedule";
import { makeCompensationTemplate } from "../utils/makeCompensationTemplate";
import { TariffDetailPage } from "./TariffDetailPage";

const {
  mockUseCompensationTemplate,
  mockUseTemplateAssignments,
  mockUseTemplateVersions,
  mockUseTemplateActivity,
  mockUseOperatorPaymentReadiness,
  settlementsApi,
  permissions,
} = vi.hoisted(() => ({
  mockUseCompensationTemplate: vi.fn(),
  mockUseTemplateAssignments: vi.fn(),
  mockUseTemplateVersions: vi.fn(),
  mockUseTemplateActivity: vi.fn(),
  mockUseOperatorPaymentReadiness: vi.fn(),
  settlementsApi: { getSettings: vi.fn(), listPayRuns: vi.fn(), getPayRun: vi.fn() },
  permissions: { canRead: true },
}));

vi.mock("@features/settlements/infrastructure/settlementsApi", () => ({ settlementsApi }));

vi.mock("../../application/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../application/hooks")>();
  return {
    ...actual,
    useCompensationTemplate: (...args: unknown[]) => mockUseCompensationTemplate(...args),
    useTemplateAssignments: (...args: unknown[]) => mockUseTemplateAssignments(...args),
    useTemplateVersions: (...args: unknown[]) => mockUseTemplateVersions(...args),
    useTemplateActivity: (...args: unknown[]) => mockUseTemplateActivity(...args),
    useActivateCompensationTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeactivateCompensationTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateCompensationTemplateVersion: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteCompensationTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useTemplateDeactivationImpact: () => ({
      data: { active: [], scheduled: [] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
  };
});

vi.mock("@features/settlements/application", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/settlements/application")>();
  return {
    ...actual,
    useOperatorPaymentReadiness: (...args: unknown[]) =>
      mockUseOperatorPaymentReadiness(...args),
  };
});

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: (_module: string, action: string) => action !== "read" || permissions.canRead,
    role: "admin" }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@shared/hooks")>();
  return { ...mod, useToast: () => ({ toast: vi.fn() }) };
});

vi.mock("../components/tariff-change/ChangeTariffSheet", () => ({
  ChangeTariffSheet: ({
    mode,
    initialTemplateId,
    operators,
  }: {
    mode?: string;
    initialTemplateId?: string;
    operators: { employeeId: string }[];
  }) => (
    <div data-testid="change-tariff-sheet">
      {mode}:{initialTemplateId}:{operators.map((o) => o.employeeId).join(",")}
    </div>
  ),
}));

const template = makeCompensationTemplate({
  id: "tpl-active",
  name: "Foráneo estándar",
  status: "active",
  version: 2,
  activeAssignmentsCount: 2,
  settlementsCount: 10,
  paymentPeriod: "weekly",
  rules: [
    {
      routeType: "long_haul",
      commissionType: "rate_per_km",
      rateValue: 3,
      minimumGuaranteedAmount: 0,
    },
  ],
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TariffDetailPage templateId="tpl-active" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TariffDetailPage (TEC-B F5)", () => {
  const run = {
    payDate: "2026-12-15",
    groups: {
      attention: [],
      ready: [{ employeeId: "e1", nextPayDate: "2026-12-31", lines: [] }],
      excluded: [{ employeeId: "e2", nextPayDate: null, lines: [] }],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    permissions.canRead = true;
    settlementsApi.getSettings.mockResolvedValue({ paySchedule: null });
    settlementsApi.listPayRuns.mockResolvedValue([{ salaryPeriod: "biweekly" }]);
    settlementsApi.getPayRun.mockResolvedValue(run);
    mockUseCompensationTemplate.mockReturnValue({
      data: template,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseTemplateAssignments.mockReturnValue({
      data: {
        data: [
          {
            id: "a1",
            employeeId: "e1",
            employeeFullName: "Juan Pérez",
            templateId: "tpl-active",
            effectiveFrom: "2026-08-31",
            effectiveTo: null,
            isActive: true,
          },
          {
            id: "a2",
            employeeId: "e2",
            employeeFullName: "Ana Méndez",
            templateId: "tpl-active",
            effectiveFrom: "2026-08-31",
            effectiveTo: "2027-01-03",
            isActive: true,
            nextChange: {
              assignmentId: "a3",
              templateName: "Local estándar",
              templateVersion: 3,
              effectiveFrom: "2026-01-04",
            },
          },
          {
            id: "a4",
            employeeId: "e1",
            employeeFullName: "Luis Programado",
            templateId: "tpl-active",
            effectiveFrom: "2099-01-01",
            effectiveTo: null,
            isActive: true,
          },
        ],
      },
      isLoading: false,
      refetch: vi.fn(),
    });
    mockUseTemplateVersions.mockReturnValue({
      data: [
        template,
        makeCompensationTemplate({
          id: "tpl-old",
          name: "Foráneo estándar",
          status: "inactive",
          version: 1,
          inactiveReason: "superseded",
          activeAssignmentsCount: 0,
        }),
      ],
      isLoading: false,
    });
    mockUseTemplateActivity.mockReturnValue({
      data: {
        data: [
          {
            id: "ev1",
            templateId: "tpl-active",
            familyId: "fam",
            action: "activated",
            payload: { version: 2 },
            createdAt: "2026-08-15T12:00:00.000Z",
            actorFirstName: "Sofía",
            actorLastName: "Ruiz",
          },
        ],
        pagination: { page: 1, limit: 8, total: 1, totalPages: 1 },
      },
      isLoading: false,
    });
    mockUseOperatorPaymentReadiness.mockReturnValue({
      data: { data: [{ employeeId: "e-new", fullName: "Nuevo Op" }] },
      isLoading: false,
    });
  });

  it("primario «Asignar a operadores» abre Sheet assign con initialTemplateId", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText(/Versión 2 · la usan 2 operadores · se usó en 10 pagos/i)).toBeInTheDocument();
    expect(screen.getByTestId("tariff-pays-rhythm")).toHaveTextContent("Cobra semanal");
    expect(screen.getByTestId("tariff-view-full-config")).toHaveTextContent(
      "Ver configuración completa",
    );
    expect(screen.getByTestId("tariff-activity-view-all")).toBeInTheDocument();
    expect(screen.getByText(/Sofía Ruiz activó la v2/i)).toBeInTheDocument();
    expect(screen.queryByTestId("tariff-operators-timeline")).not.toBeInTheDocument();
    expect(screen.getByTestId("tariff-operators-segment")).toBeInTheDocument();
    expect(screen.getByTestId("tariff-activity")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Próximo cambio" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Próximo pago" })).toBeInTheDocument();
    expect(screen.getByText("Local estándar v3")).toBeInTheDocument();

    await user.click(screen.getByTestId("tariff-detail-assign-canonical"));
    expect(screen.getByTestId("change-tariff-sheet")).toHaveTextContent(
      "assign:tpl-active:e-new",
    );
  });

  const nextPayOf = (name: string) =>
    within(screen.getByText(name).closest("tr")!).getAllByRole("cell")[3]!;

  it("ST-16: «Próximo pago» es el mismo de Operadores; programada o sin pago, «—»", async () => {
    renderPage();
    const schedule = buildOperatorPaySchedule([
      run as unknown as Parameters<typeof buildOperatorPaySchedule>[0][number],
    ]);

    expect(await screen.findByText("Jue 31 dic")).toBe(
      within(nextPayOf("Juan Pérez")).getByText(formatOperatorNextPay(schedule.get("e1")).text),
    );
    expect(nextPayOf("Ana Méndez")).toHaveTextContent(/^—$/);
    expect(nextPayOf("Luis Programado")).toHaveTextContent(/^—$/);
  });

  it("ST-16: sin permiso de ver pagos no los pide y dice «—»", () => {
    permissions.canRead = false;
    renderPage();
    expect(nextPayOf("Juan Pérez")).toHaveTextContent(/^—$/);
    expect(settlementsApi.getSettings).not.toHaveBeenCalled();
  });

  it("no navega a Operadores desde el primario de asignar", () => {
    renderPage();
    const assign = screen.getByTestId("tariff-detail-assign-canonical");
    expect(assign.tagName).toBe("BUTTON");
    expect(assign).not.toHaveAttribute("href");
  });
});
